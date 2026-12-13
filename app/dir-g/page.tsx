import { current } from "../../lib/auth";
import { example } from "../../lib/search";
import { stripeReady } from "../../lib/stripe";
import DirGStudio from "./dir-g-studio";

export default async function DirGPage({ searchParams }: { searchParams: Promise<{ theme?: string }> }) {
  const [{ theme }, account, sample] = await Promise.all([searchParams, current(), example()]);
  return <DirGStudio dark={theme !== "light"} buyer={account?.role === "buyer"} sample={sample} ready={stripeReady} />;
}
