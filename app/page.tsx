import { adminReport, sellerReport } from "../lib/reports";
import { stripeReady } from "../lib/stripe";
import { example } from "../lib/search";
import { scenes } from "../lib/db";
import { current } from "../lib/auth";
import Workspace from "./workspace";
export default async function Home() {
  const account = await current();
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
      latest={latest}
    />
  );
}
