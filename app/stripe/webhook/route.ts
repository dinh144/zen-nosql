import { createHmac, timingSafeEqual } from "node:crypto";
import { reconcileStripeEvent } from "../../../lib/stripe";

export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return Response.json({ enabled: false }, { status: 503 });
  const signature = request.headers.get("stripe-signature") ?? "";
  const fields = signature.split(",").map((field) => field.trim().split("=", 2));
  const timestamp = fields.find(([key]) => key === "t")?.[1] ?? "";
  const now = Math.floor(Date.now() / 1000);
  if (!/^\d{1,12}$/.test(timestamp) || Math.abs(now - Number(timestamp)) > 300)
    return new Response("Invalid signature", { status: 400 });
  const payload = await request.text();
  const expected = createHmac("sha256", secret).update(timestamp + "." + payload).digest();
  if (!fields.some(([key, value]) => key === "v1" && /^[a-f0-9]{64}$/i.test(value) &&
    timingSafeEqual(Buffer.from(value, "hex"), expected)))
    return new Response("Invalid signature", { status: 400 });
  try {
    const event = JSON.parse(payload);
    if (event?.livemode === false && typeof event.data?.object?.id === "string")
      await reconcileStripeEvent(event.type, event.data.object.id);
  } catch {
    return new Response("Could not reconcile event", { status: 503 });
  }
  return Response.json({ received: true });
}
