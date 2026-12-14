import { cookies } from "next/headers";
import { current } from "../../lib/auth";
import { receiptFor } from "../../lib/purchases";
import { verifyPayment } from "../../lib/stripe";
import { redirect } from "next/navigation";
export async function GET(req: Request) {
  const user = await current("buyer");
  const params = new URL(req.url).searchParams;
  const prefs = (await cookies()).get("zen-return")?.value;
  const query = new URLSearchParams({
    lang: prefs?.startsWith("en-") ? "en" : "vi",
    theme: prefs?.endsWith("-dark") ? "dark" : "light",
  });
  const cancelled = params.get("cancel");
  if (user && cancelled) {
    const receipt = await receiptFor(user._id, cancelled);
    if (receipt) redirect("/orders/" + encodeURIComponent(receipt._id) + "?" + query);
    redirect("/orders?" + query);
  }
  const order = user && await verifyPayment(user._id, params.get("id") ?? "").catch(() => null);
  if (order?.state === "paid") redirect("/orders/" + encodeURIComponent(order._id) + "?" + query);
  redirect("/?payment=unverified&" + query);
}
