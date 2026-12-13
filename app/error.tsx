"use client";

import { ZenMark } from "./zen-mark";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="zen-fallback">
      <ZenMark state="error" />
      <h1>Không thể tải zen</h1>
      <button onClick={reset}>Thử lại</button>
    </main>
  );
}
