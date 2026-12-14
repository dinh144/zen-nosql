"use client";

import { Suspense, type ComponentProps } from "react";
import Link, { useLinkStatus } from "next/link";
import { useSearchParams } from "next/navigation";
import { ZenMark } from "./zen-mark";

function LoadingLabel() {
  const en = useSearchParams().get("lang") === "en";
  return <span lang={en ? "en" : "vi"}>{en ? "Loading…" : "Đang tải…"}</span>;
}

// Keep the server-rendered forms outside streaming boundaries for native submits.
export function PendingLabel() {
  return <span role="status" className="fixed bottom-4 left-1/2 z-[100] -translate-x-1/2 rounded-full bg-card px-4 py-2 text-card-foreground shadow">
    <Suspense fallback={null}><LoadingLabel /></Suspense>
  </span>;
}

function LinkProgress() {
  const { pending } = useLinkStatus();
  return pending ? <PendingLabel /> : null;
}

export function BuyerLink({ children, ...props }: ComponentProps<typeof Link>) {
  return <Link {...props}>{children}<LinkProgress /></Link>;
}

export default function Loading() {
  return (
    <div className="zen-fallback" role="status">
      <ZenMark state="loading" />
      <Suspense fallback={null}><LoadingLabel /></Suspense>
    </div>
  );
}
