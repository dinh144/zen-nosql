import { scenes } from "../lib/db";
import { current } from "../lib/auth";
import Workspace from "./workspace";
export default async function Home() {
  const account = await current();
  const latest = account
    ? await scenes.findOne({ buyer: account._id }, { sort: { created: -1 } })
    : null;
  return <Workspace account={account} latest={latest} />;
}
