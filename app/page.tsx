import { current } from "../lib/auth";
import Workspace from "./workspace";
export default async function Home() {
  return <Workspace account={await current()} />;
}
