import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/payments/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const url = new URL(request.url);
        const env = url.searchParams.get("env") ?? "sandbox";
        const secret =
          env === "live"
            ? process.env.PAYMENTS_LIVE_WEBHOOK_SECRET
            : process.env.PAYMENTS_SANDBOX_WEBHOOK_SECRET;

        if (!secret) {
          console.error("[payments-webhook] missing webhook secret for env", env);
          return new Response("misconfigured", { status: 500 });
        }

        const payload = await request.text();
        const sig = request.headers.get("stripe-signature");
        const { verifyStripeSignature } = await import("@/lib/payment-signature.server");
        if (!verifyStripeSignature(payload, sig, secret)) {
          return new Response("invalid signature", { status: 401 });
        }

        let event: { type: string; data: { object: Record<string, unknown> } };
        try {
          event = JSON.parse(payload);
        } catch {
          return new Response("invalid json", { status: 400 });
        }

        const obj = event.data?.object ?? {};
        const metadata = (obj.metadata as Record<string, string> | undefined) ?? {};
        const bookingId = metadata.booking_id;
        const purpose = metadata.purpose;

        try {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          if (event.type === "checkout.session.completed" || event.type === "transaction.completed") {
            const paymentStatus = (obj.payment_status as string) ?? "paid";
            if (bookingId && paymentStatus === "paid") {
              if (purpose === "remaining") {
                await supabaseAdmin.rpc("mark_remaining_paid", {
                  _booking_id: bookingId,
                  _method: "online",
                });
              }
            }
          } else if (
            event.type === "checkout.session.expired" ||
            event.type === "payment_intent.payment_failed" ||
            event.type === "transaction.payment_failed"
          ) {
            if (bookingId) {
              await supabaseAdmin
                .from("bookings")
                .update({ payment_status: "failed" })
                .eq("id", bookingId);
            }
          }
        } catch (err) {
          console.error("[payments-webhook] handler error", err);
          return new Response("handler error", { status: 500 });
        }

        return new Response("ok", { status: 200 });
      },
    },
  },
});
