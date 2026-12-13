import { current } from "../../../lib/auth";
import { example } from "../../../lib/search";
import { qaEnabled } from "../../../lib/assistant/qa-contract";
import DirBCatalogue from "./dir-b-catalogue";

export default async function DirBCataloguePage({ searchParams }: { searchParams: Promise<{ theme?: string }> }) {
  const [{ theme }, buyer, sample] = await Promise.all([searchParams, current("buyer"), example()]);
  return <DirBCatalogue dark={theme === "dark"} live={!!buyer && qaEnabled()} sample={sample} />;
}
