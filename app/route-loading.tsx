"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { ZenMark } from "./zen-mark";

function LoadingLabel() {
  const en = useSearchParams().get("lang") === "en";
  return <p lang={en ? "en" : "vi"}>{en ? "Loading…" : "Đang tải…"}</p>;
}

export default function Loading() {
  return (
    <div className="zen-fallback" role="status">
      <ZenMark state="loading" />
      <Suspense fallback={null}><LoadingLabel /></Suspense>
    </div>
  );
}
