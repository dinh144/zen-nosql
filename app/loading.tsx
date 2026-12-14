import { ZenMark } from "./zen-mark";

export default function Loading() {
  return (
    <div className="zen-fallback" role="status">
      <ZenMark state="loading" />
      <p>Đang tải…</p>
    </div>
  );
}
