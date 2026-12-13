import { AstryxDirection } from "./presentation";

export default async function Page({ searchParams }: { searchParams: Promise<{ theme?: string; view?: string }> }) {
  const { theme, view } = await searchParams;
  return <AstryxDirection dark={theme === "dark"} catalogue={view === "catalogue"} />;
}
