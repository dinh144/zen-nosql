import { cookies } from "next/headers";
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
  const prefs = (await cookies()).get("zen-return")?.value;
  const query = new URLSearchParams({
    lang: prefs?.startsWith("en-") ? "en" : "vi",
    theme: prefs?.endsWith("-dark") ? "dark" : "light",
  });
  if (order?.state === "paid") redirect("/orders/" + encodeURIComponent(order._id) + "?" + query);
  redirect("/?payment=unverified&" + query);
}
