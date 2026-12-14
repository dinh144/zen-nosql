"use client";

import { Button } from "../components/ui/button";
import { useSearchParams } from "next/navigation";
import dynamic from "next/dynamic";

const ZenMark = dynamic(() => import("./zen-mark").then(module => module.ZenMark));

export default function ErrorPage({ reset }: { reset: () => void }) {
  const en = useSearchParams().get("lang") === "en";
  return (
    <main className="zen-fallback" lang={en ? "en" : "vi"}>
      <ZenMark state="error" />
      <h1>{en ? "Couldn’t load zen" : "Không thể tải zen"}</h1>
      <Button variant="zen" type="button" onClick={reset}>{en ? "Try again" : "Thử lại"}</Button>
    </main>
  );
}
