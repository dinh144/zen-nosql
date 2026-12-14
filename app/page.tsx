import { adminReport, sellerReport } from "../lib/reports";
import { stripeReady } from "../lib/stripe";
import { example } from "../lib/search";
import { orders, scenes } from "../lib/db";
import { current } from "../lib/auth";
import { qaEnabled } from "../lib/assistant/qa-contract";
import Workspace from "./workspace";
export default async function Home({ searchParams }: { searchParams: Promise<{ payment?: string | string[]; theme?: string; lang?: string }> }) {
  const account = await current();
  const { payment, theme, lang } = await searchParams;
  const paid = account?.role === "buyer" && typeof payment === "string" &&
    /^[a-f0-9-]{36}$/.test(payment) &&
    await orders.findOne({ _id: payment, buyer: account._id, state: "paid" }, { projection: { _id: 1 } });
  const report =
    account?.role === "admin"
      ? await adminReport()
      : account?.role === "seller"
        ? await sellerReport(account._id)
        : null;
  const latest =
    account?.role === "buyer"
      ? await scenes.findOne({ buyer: account._id }, { sort: { created: -1 } })
      : null;
  return (
    <Workspace
      report={report}
      ready={stripeReady}
      sample={report ? [] : await example()}
      account={account}
      inlineEdits={process.env.ZEN_INLINE_EDITS === "1"}
      textEdits={process.env.ZEN_TEXT_EDITS === "1"}
      catalogueQa={qaEnabled()}
      latest={latest}
      initialDark={!report && theme === "dark"}
      initialLang={lang === "en" ? 1 : 0}
      payment={paid ? "paid" : payment === "unverified" ? "unverified" : null}
    />
  );
}
