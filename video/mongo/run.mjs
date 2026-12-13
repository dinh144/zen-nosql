import { spawnSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";
import { addSet, reserve, settle } from "../../lib/checkout.ts";
import { client, carts, inventory, orders, products } from "../../lib/db.ts";

const authority = process.env.MONGODB_URI?.split("://")[1]?.split("/")[0]?.split("@").at(-1);
if (!/^(localhost|127\.0\.0\.1):\d+$/.test(authority ?? "")) throw Error("Use the local demo MongoDB");
const work = resolve(process.env.VIDEO_WORK_DIR ?? "video/.work");
mkdirSync(work, { recursive: true });
function run(shot, env = process.env) {
  const args = ["--nodb", "--quiet", "--file", "video/mongo/" + shot + ".js"];
  let result = spawnSync("mongosh", args, { encoding: "utf8", env });
  if (result.error?.code === "ENOENT") {
    result = spawnSync("docker", ["run", "--rm", "--network", "host", "-e", "MONGODB_URI",
      "-e", "VIDEO_PROOF_SKU", "-v", process.cwd() + ":/source:ro", "-w", "/source",
      "--entrypoint", "mongosh", "mongodb/mongodb-community-server:9.0.9-ubi9", ...args],
    { encoding: "utf8", env });
  }
  if (result.status !== 0) throw Error("mongosh failed on " + shot);
  return result.stdout.trim();
}
try {
  for (const shot of ["product", "indexes", "fusion", "seller"]) {
    writeFileSync(resolve(work, "mongo-" + shot + ".txt"), run(shot));
  }
  const suffix = crypto.randomUUID();
  const sku = "DEMO-SKU-" + suffix.slice(0, 8);
  const buyer = "video-proof-" + suffix;
  const line = { sku, price: 100000 };
  let id;
  try {
    await products.insertOne({ _id: sku, name: "Món thử", category: "lamp",
      seller: "U1", description: "Chỉ dùng để quay demo", attributes: { finish: "cam", shade: "dome" },
      images: ["/item-0.webp"], variants: [line] });
    await inventory.insertOne({ _id: sku, available: 2, held: 0 });
    const read = () => run("inventory", { ...process.env, VIDEO_PROOF_SKU: sku });
    const before = read();
    const cart = await addSet(buyer, [line]);
    if (!cart) throw Error("Demo cart failed");
    id = cart.revision;
    await reserve(buyer, id);
    const held = read();
    await settle(buyer, id, "cancelled");
    const released = read();
    writeFileSync(resolve(work, "mongo-inventory.txt"), "Trước khi giữ\n" + before +
      "\n\nSau khi giữ một đơn vị\n" + held + "\n\nSau khi hủy\n" + released);
  } finally {
    if (id) {
      await settle(buyer, id, "cancelled");
      await orders.deleteOne({ _id: id, buyer });
    }
    await carts.deleteOne({ _id: buyer });
    await inventory.deleteOne({ _id: sku });
    await products.deleteOne({ _id: sku });
  }
} finally {
  await client.close();
}
