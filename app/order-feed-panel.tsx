"use client";

import { useEffect, useId, useState } from "react";
import type { OrderUpdate } from "@/lib/order-feed";
import { stateNames } from "./order-states";

export default function OrderFeedPanel({ en }: { en: boolean }) {
  const heading = useId();
  const [live, setLive] = useState(false);
  const [updates, setUpdates] = useState<OrderUpdate[]>([]);

  useEffect(() => {
    const source = new EventSource("/api/orders/feed");
    source.addEventListener("status", (event: MessageEvent<string>) => {
      setLive(JSON.parse(event.data).live === true);
    });
    source.addEventListener("order", (event: MessageEvent<string>) => {
      const update: OrderUpdate = JSON.parse(event.data);
      setUpdates(rows => [update, ...rows.filter(row => row._id !== update._id)].slice(0, 5));
    });
    source.onerror = () => setLive(false);
    return () => source.close();
  }, []);

  return (
    <section aria-labelledby={heading} className="mb-4 min-w-0 rounded-xl border border-border bg-card p-4 text-card-foreground forced-colors:border-[CanvasText] forced-colors:bg-[Canvas] forced-colors:text-[CanvasText]">
      <h2 id={heading} className="font-semibold">{en ? "Live order updates" : "Cập nhật đơn hàng trực tiếp"}</h2>
      <p role="status" className="text-sm text-muted-foreground forced-colors:text-[CanvasText]">{live
        ? (en ? "Listening for order updates" : "Đang theo dõi đơn hàng")
        : (en ? "Waiting for live updates…" : "Đang chờ cập nhật trực tiếp…")}</p>
      <ul role="list" className="divide-y divide-border text-sm [overflow-wrap:anywhere]">
        {updates.map(update => (
          <li key={update._id} className="py-2 last:pb-0">
            <div className="flex flex-wrap items-center gap-2">
              <strong>#{update._id.slice(0, 8)}</strong>
              <span>{stateNames[update.state][en ? 1 : 0]}</span>
            </div>
            <p>{update.lines.map(line => `${line.qty} × ${line.name}`).join(" · ")}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
