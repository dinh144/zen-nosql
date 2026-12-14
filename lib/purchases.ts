import { carts, orders, sellers } from "./db.ts";
import type { Line } from "./model.ts";

export async function cartFor(buyer: string) {
  return carts.findOne({ _id: buyer }, { projection: { revision: 1, lines: 1, _id: 0 } });
}

export async function receiptFor(buyer: string, id: string) {
  if (!/^(?:O\d{1,12}|[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12})$/.test(id)) return null;
  return orders.findOne({ _id: id, buyer }, {
    projection: { _id: 1, state: 1, created: 1, lines: 1, total: 1 },
  });
}

export async function linesByShop(lines: Line[]) {
  const groups = Map.groupBy(lines, (line) => line.seller);
  const shops = await sellers.find({ _id: { $in: [...groups.keys()] } }).toArray();
  return [...groups].map(([id, items]) => ({
    name: shops.find((shop) => shop._id === id)?.name, items,
  }));
}
