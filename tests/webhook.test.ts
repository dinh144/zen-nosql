import { createHmac } from "node:crypto";
import { expect, test, vi } from "vitest";

test("signed checkout events request a retry when Stripe lookup is disabled", async () => {
  const secret = crypto.randomUUID();
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", secret);
  vi.stubEnv("STRIPE_SECRET_KEY", "");
  try {
    const { POST } = await import("../app/stripe/webhook/route");
    for (const [type, expected] of [
      ["checkout.session.completed", 503],
      ["checkout.session.expired", 503],
      ["customer.created", 200],
    ] as const) {
      const body = JSON.stringify({ type, livemode: false, data: { object: { id: "cs_test_fixture" } } });
      const time = Math.floor(Date.now() / 1000);
      const signature = createHmac("sha256", secret).update(time + "." + body).digest("hex");
      const response = await POST(new Request("http://localhost/stripe/webhook", {
        method: "POST", body, headers: { "stripe-signature": "t=" + time + ",v1=" + signature },
      }));
      expect(response.status).toBe(expected);
    }
  } finally {
    vi.unstubAllEnvs();
  }
});
