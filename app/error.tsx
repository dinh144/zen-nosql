"use client";

import { useSearchParams } from "next/navigation";
import { ZenMark } from "./zen-mark";

export default function ErrorPage({ reset }: { reset: () => void }) {
  const en = useSearchParams().get("lang") === "en";
  return (
    <main className="zen-fallback" lang={en ? "en" : "vi"}>
      <ZenMark state="error" />
      <h1>{en ? "Couldn’t load zen" : "Không thể tải zen"}</h1>
      <button onClick={reset}>{en ? "Try again" : "Thử lại"}</button>
    </main>
  );
}
