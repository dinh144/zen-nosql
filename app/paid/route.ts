import { current } from "../../lib/auth";
import { verifyPayment } from "../../lib/stripe";
import { redirect } from "next/navigation";
export async function GET(req: Request) {
  const user = await current("buyer");
  const order =
    user &&
    (await verifyPayment(
      user._id,
      new URL(req.url).searchParams.get("id") ?? "",
    ).catch(() => null));
  redirect(order?.state === "paid" ? "/?payment=" + encodeURIComponent(order._id) : "/?payment=unverified");
}
