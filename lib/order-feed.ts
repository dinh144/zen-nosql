import { setTimeout } from "node:timers/promises";
import { MongoServerError, type ChangeStreamDocument, type ResumeToken } from "mongodb";
import { orders } from "./db.ts";
import type { Line, Order } from "./model.ts";

type FeedOrder = Pick<Order, "_id" | "state" | "lines">;
export type OrderUpdate = Pick<FeedOrder, "_id" | "state"> & {
  lines: Pick<Line, "sku" | "name" | "qty">[];
};
type FeedEvent = { type: "order"; data: OrderUpdate } | { type: "status"; data: { live: boolean } };
type Subscriber = { seller: string | null; send: (event: FeedEvent) => void };

const pipeline = [
  { $match: { operationType: { $in: ["insert", "update", "replace", "invalidate"] } } },
  { $project: { operationType: 1, "fullDocument._id": 1, "fullDocument.state": 1,
    "fullDocument.lines.seller": 1, "fullDocument.lines.sku": 1,
    "fullDocument.lines.name": 1, "fullDocument.lines.qty": 1 } },
];

class OrderFeed {
  private subscribers = new Set<Subscriber>();
  private active?: AbortController;
  private token?: ResumeToken;
  private live = false;

  subscribe(seller: string | null, send: Subscriber["send"]) {
    const subscriber = { seller, send };
    this.subscribers.add(subscriber);
    send({ type: "status", data: { live: this.live } });
    this.start();
    return () => {
      if (this.subscribers.delete(subscriber) && this.subscribers.size === 0) {
        this.live = false;
        this.active?.abort();
      }
    };
  }

  private start() {
    if (this.active || !this.subscribers.size) return;
    this.active = new AbortController();
    void this.watch(this.active.signal).finally(() => {
      this.active = undefined;
      this.start();
    });
  }

  private status(live: boolean) {
    if (this.live === live) return;
    this.live = live;
    for (const { send } of this.subscribers) send({ type: "status", data: { live } });
  }

  private publish({ _id, state, lines }: FeedOrder) {
    for (const { seller, send } of this.subscribers) {
      const items = seller === null ? lines : lines.filter(line => line.seller === seller);
      if (items.length) send({ type: "order", data: { _id, state,
        lines: items.map(({ sku, name, qty }) => ({ sku, name, qty })),
      } });
    }
  }

  private async watch(signal: AbortSignal) {
    let delay = 250;
    while (!signal.aborted) {
      try {
        const stream = orders.watch<FeedOrder, ChangeStreamDocument<FeedOrder>>(pipeline, {
          fullDocument: "updateLookup", maxAwaitTimeMS: 1000,
          ...(this.token ? { resumeAfter: this.token } : {}),
        });
        const cancelled = Promise.withResolvers<void>();
        const cancel = () => cancelled.resolve();
        signal.addEventListener("abort", cancel, { once: true });
        try {
          const read = async () => {
            while (!signal.aborted) {
              const change = await stream.tryNext();
              if (signal.aborted) break;
              if (change?.operationType === "invalidate") {
                this.token = undefined;
                break;
              }
              if (stream.closed) break;
              this.token = stream.resumeToken ?? this.token;
              delay = 250;
              this.status(true);
              if (change && "fullDocument" in change && change.fullDocument) this.publish(change.fullDocument);
            }
          };
          await Promise.race([read(), cancelled.promise]);
        } finally {
          signal.removeEventListener("abort", cancel);
          try {
            this.status(false);
          } finally {
            await stream.close().catch(() => {});
          }
        }
      } catch (error) {
        if (error instanceof MongoServerError && [260, 280, 286].includes(Number(error.code))) {
          this.token = undefined;
        }
      }
      if (!signal.aborted) {
        await setTimeout(delay, undefined, { signal }).catch(() => {});
        delay = Math.min(delay * 2, 5000);
      }
    }
  }
}

const shared = globalThis as typeof globalThis & { zenOrderFeed?: OrderFeed };
export const orderFeed = shared.zenOrderFeed ??= new OrderFeed();
