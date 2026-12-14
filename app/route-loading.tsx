"use client";

import { Suspense } from "react";
import { LoadingLabel } from "./buyer-link";
import { ZenMark } from "./zen-mark";

export default function Loading() {
  return (
    <div className="zen-fallback" role="status">
      <ZenMark state="loading" />
      <Suspense fallback={null}><LoadingLabel /></Suspense>
    </div>
  );
}
