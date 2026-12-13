import { ZenMark } from "./zen-mark";

export default function Loading() {
  return (
    <main className="zen-fallback" role="status">
      <ZenMark state="loading" />
      <p>Đang tải…</p>
    </main>
  );
}
