import { current } from "../../../lib/auth";
import { example } from "../../../lib/search";
import { qaEnabled } from "../../../lib/assistant/qa-contract";
import DirGCatalogue from "./dir-g-catalogue";

export default async function DirGCataloguePage({ searchParams }: { searchParams: Promise<{ theme?: string }> }) {
  const [{ theme }, buyer, sample] = await Promise.all([searchParams, current("buyer"), example()]);
  return <DirGCatalogue dark={theme !== "light"} live={!!buyer && qaEnabled()} sample={sample} />;
}
