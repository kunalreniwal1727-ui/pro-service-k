import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { createStripeCheckoutSession, retrieveStripeCheckoutSession } from "./stripe-payments.server";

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

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const amount = Math.round(Number(booking.remaining_amount) * 100);
    if (amount <= 0) {
      // nothing to pay — just mark fully paid
      await supabaseAdmin.rpc("mark_remaining_paid", { _booking_id: booking.id, _method: "online" });
      return { url: `${data.origin}/dashboard?payment=success&type=remaining&bid=${booking.id}`, session_id: null };
    }

    const proName = (booking as { professional?: { name?: string } }).professional?.name ?? "Service";
    const session = await createStripeCheckoutSession({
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
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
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
      .select("id, professional_id, status, remaining_method, professionals!inner(user_id)")
      .eq("id", data.booking_id)
      .single();
    type B = { professionals: { user_id: string } };
    if (!booking || (booking as unknown as B).professionals.user_id !== userId) {
      throw new Error("Not authorized");
    }
    if (booking.status !== "completed" || booking.remaining_method !== "cash") throw new Error("No completed cash payment to confirm");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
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
      type: z.literal("remaining"),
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

    const sessionId = booking.stripe_remaining_session_id;
    if (!sessionId) return { paid: false };

    const session = await retrieveStripeCheckoutSession(sessionId);

    const isPaid = session.payment_status === "paid";
    if (!isPaid) return { paid: false };

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.rpc("mark_remaining_paid", { _booking_id: booking.id, _method: "online" });
    return { paid: true };
  });
