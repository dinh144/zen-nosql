import { redirect, notFound } from "next/navigation";
import { roleHome } from "./navigation";
import { stripeReady } from "../lib/stripe";
import { example } from "../lib/search";
import { ownedScene } from "../lib/scene-library";
import { orders } from "../lib/db";
import { current } from "../lib/auth";
import { qaEnabled } from "../lib/assistant/qa-contract";
import Workspace from "./workspace";
export default async function Home({ searchParams }: { searchParams: Promise<{ scene?: string; payment?: string | string[]; theme?: string; lang?: string }> }) {
  const account = await current();
  const { payment, theme, lang, scene } = await searchParams;
  const paid = account?.role === "buyer" && typeof payment === "string" &&
    /^[a-f0-9-]{36}$/.test(payment) &&
    await orders.findOne({ _id: payment, buyer: account._id, state: "paid" }, { projection: { _id: 1 } });
  if (account && account.role !== "buyer") redirect(roleHome(account.role, { lang, theme }));
  const latest = account && scene ? await ownedScene(account._id, scene) : null;
  if (scene !== undefined && !latest) notFound();
  return (
    <Workspace
      key={latest?._id ?? "sample"}
      report={null}
      ready={stripeReady}
      sample={await example()}
      account={account}
      inlineEdits={process.env.ZEN_INLINE_EDITS === "1"}
      textEdits={process.env.ZEN_TEXT_EDITS === "1"}
      catalogueQa={qaEnabled()}
      latest={latest}
      initialDark={theme === "dark"}
      initialLang={lang === "en" ? 1 : 0}
      payment={paid ? "paid" : payment === "unverified" ? "unverified" : null}
    />
  );
}
