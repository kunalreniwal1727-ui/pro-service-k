import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const STRIPE_GATEWAY = "https://connector-gateway.lovable.dev/stripe/v1";

function getStripeAuth() {
  const lovKey = process.env.LOVABLE_API_KEY;
  const stripeKey = process.env.STRIPE_SANDBOX_API_KEY;
  if (!lovKey) throw new Error("LOVABLE_API_KEY not configured");
  if (!stripeKey) throw new Error("STRIPE_SANDBOX_API_KEY not configured");
  return {
    Authorization: `Bearer ${lovKey}`,
    "X-Connection-Api-Key": stripeKey,
  };
}

/** Encode object as application/x-www-form-urlencoded for Stripe REST API. */
function stripeForm(obj: Record<string, string | number>): string {
  return Object.entries(obj)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join("&");
}

async function stripeRequest(path: string, body: Record<string, string | number>) {
  const res = await fetch(`${STRIPE_GATEWAY}${path}`, {
    method: "POST",
    headers: {
      ...getStripeAuth(),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: stripeForm(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`Stripe error [${res.status}]: ${JSON.stringify(json)}`);
  return json as { id: string; url: string; payment_intent?: string };
}

/** Create checkout session for the TOKEN amount of an existing booking. */
export const createTokenCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      booking_id: z.string().uuid(),
      origin: z.string().url(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: booking, error } = await supabase
      .from("bookings")
      .select("id, customer_id, token_amount, payment_status, professional:professionals(name)")
      .eq("id", data.booking_id)
      .single();
    if (error || !booking) throw new Error("Booking not found");
    if (booking.customer_id !== userId) throw new Error("Not your booking");
    if (booking.payment_status === "token_paid" || booking.payment_status === "fully_paid") {
      throw new Error("Token already paid");
    }
    const amount = Math.round(Number(booking.token_amount) * 100);
    if (amount <= 0) throw new Error("Invalid token amount");

    const proName = (booking as { professional?: { name?: string } }).professional?.name ?? "Service";
    const session = await stripeRequest("/checkout/sessions", {
      mode: "payment",
      "payment_method_types[0]": "card",
      "line_items[0][quantity]": 1,
      "line_items[0][price_data][currency]": "inr",
      "line_items[0][price_data][unit_amount]": amount,
      "line_items[0][price_data][product_data][name]": `Booking token — ${proName}`,
      "metadata[booking_id]": booking.id,
      "metadata[purpose]": "token",
      success_url: `${data.origin}/dashboard?payment=success&type=token&bid=${booking.id}`,
      cancel_url: `${data.origin}/dashboard?payment=cancel&bid=${booking.id}`,
    });

    await supabaseAdmin
      .from("bookings")
      .update({ stripe_session_id: session.id, payment_status: "pending" })
      .eq("id", booking.id);

    return { url: session.url, session_id: session.id };
  });

/** Create checkout session for the REMAINING balance after service completion. */
export const createRemainingCheckout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      booking_id: z.string().uuid(),
      origin: z.string().url(),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: booking, error } = await supabase
      .from("bookings")
      .select("id, customer_id, status, remaining_amount, payment_status, professional:professionals(name)")
      .eq("id", data.booking_id)
      .single();
    if (error || !booking) throw new Error("Booking not found");
    if (booking.customer_id !== userId) throw new Error("Not your booking");
    if (booking.status !== "completed") throw new Error("Service not completed yet");
    if (booking.payment_status === "fully_paid") throw new Error("Already fully paid");

    const amount = Math.round(Number(booking.remaining_amount) * 100);
    if (amount <= 0) {
      // nothing to pay — just mark fully paid
      await supabaseAdmin.rpc("mark_remaining_paid", { _booking_id: booking.id, _method: "online" });
      return { url: `${data.origin}/dashboard?payment=success&type=remaining&bid=${booking.id}`, session_id: null };
    }

    const proName = (booking as { professional?: { name?: string } }).professional?.name ?? "Service";
    const session = await stripeRequest("/checkout/sessions", {
      mode: "payment",
      "payment_method_types[0]": "card",
      "line_items[0][quantity]": 1,
      "line_items[0][price_data][currency]": "inr",
      "line_items[0][price_data][unit_amount]": amount,
      "line_items[0][price_data][product_data][name]": `Final payment — ${proName}`,
      "metadata[booking_id]": booking.id,
      "metadata[purpose]": "remaining",
      success_url: `${data.origin}/dashboard?payment=success&type=remaining&bid=${booking.id}`,
      cancel_url: `${data.origin}/dashboard?payment=cancel&bid=${booking.id}`,
    });

    await supabaseAdmin
      .from("bookings")
      .update({ stripe_remaining_session_id: session.id, payment_status: "remaining_due" })
      .eq("id", booking.id);

    return { url: session.url, session_id: session.id };
  });

/** Customer marks remaining as paid in cash; pro must still confirm. */
export const markRemainingCash = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ booking_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: booking } = await supabase
      .from("bookings")
      .select("id, customer_id, status")
      .eq("id", data.booking_id)
      .single();
    if (!booking || booking.customer_id !== userId) throw new Error("Not authorized");
    if (booking.status !== "completed") throw new Error("Service not completed");
    await supabaseAdmin
      .from("bookings")
      .update({ payment_status: "remaining_due", remaining_method: "cash" })
      .eq("id", data.booking_id);
    return { ok: true };
  });

/** Professional confirms cash was received in person. */
export const confirmCashReceived = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ booking_id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: booking } = await supabase
      .from("bookings")
      .select("id, professional_id, professionals!inner(user_id)")
      .eq("id", data.booking_id)
      .single();
    type B = { professionals: { user_id: string } };
    if (!booking || (booking as unknown as B).professionals.user_id !== userId) {
      throw new Error("Not authorized");
    }
    await supabaseAdmin.rpc("mark_remaining_paid", { _booking_id: data.booking_id, _method: "cash" });
    await supabaseAdmin
      .from("bookings")
      .update({ pro_confirmed_payment: true })
      .eq("id", data.booking_id);
    return { ok: true };
  });

/** Verify a checkout session after the customer returns to the success URL.
 *  Acts as a fallback in case the webhook is delayed. */
export const verifyCheckoutSession = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({
      booking_id: z.string().uuid(),
      type: z.enum(["token", "remaining"]),
    }).parse(input),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: booking } = await supabase
      .from("bookings")
      .select("id, customer_id, stripe_session_id, stripe_remaining_session_id, payment_status")
      .eq("id", data.booking_id)
      .single();
    if (!booking || booking.customer_id !== userId) throw new Error("Not authorized");

    const sessionId = data.type === "token" ? booking.stripe_session_id : booking.stripe_remaining_session_id;
    if (!sessionId) return { paid: false };

    const res = await fetch(`${STRIPE_GATEWAY}/checkout/sessions/${sessionId}`, {
      headers: getStripeAuth(),
    });
    const session = await res.json();
    if (!res.ok) throw new Error(`Stripe verify failed: ${JSON.stringify(session)}`);

    const isPaid = session.payment_status === "paid";
    if (!isPaid) return { paid: false };

    if (data.type === "token") {
      await supabaseAdmin.rpc("mark_token_paid", {
        _booking_id: booking.id,
        _session_id: sessionId,
        _payment_intent: session.payment_intent ?? "",
      });
    } else {
      await supabaseAdmin.rpc("mark_remaining_paid", { _booking_id: booking.id, _method: "online" });
    }
    return { paid: true };
  });
