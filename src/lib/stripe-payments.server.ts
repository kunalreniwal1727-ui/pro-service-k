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

function stripeForm(obj: Record<string, string | number>): string {
  return Object.entries(obj)
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`)
    .join("&");
}

export async function createStripeCheckoutSession(body: Record<string, string | number>) {
  const res = await fetch(`${STRIPE_GATEWAY}/checkout/sessions`, {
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

export async function retrieveStripeCheckoutSession(sessionId: string) {
  const res = await fetch(`${STRIPE_GATEWAY}/checkout/sessions/${sessionId}`, {
    headers: getStripeAuth(),
  });
  const session = await res.json();
  if (!res.ok) throw new Error(`Stripe verify failed: ${JSON.stringify(session)}`);
  return session as { payment_status?: string; payment_intent?: string };
}