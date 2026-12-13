import { notFound } from "next/navigation";
import Studio from "../studio";

export function generateStaticParams() {
  return ["a", "b", "c"].map((direction) => ({ direction }));
}

export default async function Page({
  params,
}: {
  params: Promise<{ direction: string }>;
}) {
  const { direction } = await params;
  if (direction !== "a" && direction !== "b" && direction !== "c") notFound();
  return <Studio direction={direction} />;
}
