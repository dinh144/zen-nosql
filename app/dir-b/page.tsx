import { current } from "../../lib/auth";
import { example } from "../../lib/search";
import { stripeReady } from "../../lib/stripe";
import DirBStudio from "./dir-b-studio";

export default async function DirBPage({ searchParams }: { searchParams: Promise<{ theme?: string }> }) {
  const [{ theme }, account, sample] = await Promise.all([searchParams, current(), example()]);
  return <DirBStudio dark={theme === "dark"} buyer={account?.role === "buyer"} sample={sample} ready={stripeReady} />;
}
