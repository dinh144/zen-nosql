import { readFileSync } from "node:fs";
import { rm } from "node:fs/promises";
import { z } from "zod";
import { client, orders, scenes, users } from "../lib/db.ts";
import { settle } from "../lib/checkout.ts";
import { expiredStripeState } from "../lib/stripe.ts";

const buyer = "U21";
const list = z.array(z.uuidv4()).default([]);
const plans = z.strictObject({ orders: list, scenes: list, users: list });
const auditEmail = /^zen-w[a-z0-9._+-]+@example\.com$/;

async function cancel(id: string, apply: boolean) {
  const order = await orders.findOne({ _id: id, buyer });
  if (!order) return "not found for U21";
  if (order.state !== "held") return `unchanged: ${order.state}`;
  const safeCheckout = order.stripeSession === undefined
    ? order.stripeStarted === false
    : order.stripeTest === true && /^cs_test_\w+$/.test(order.stripeSession);
  if (!safeCheckout || order.stripeTest === false || order.stripeRecoveryAfter !== undefined) return "manual review";
  if (!apply) return order.stripeSession ? "would verify test checkout and cancel if unpaid" : "would cancel";
  if (await expiredStripeState(order) !== "expired") return "manual review";
  const result = await settle(buyer, id, "cancelled", new Date(), order);
  return !result || result.state === "held" ? "manual review" : result.state;
}

async function removeScene(id: string, apply: boolean) {
  const filter = { _id: id, buyer };
  if (!apply) return await scenes.findOne(filter, { projection: { _id: 1 } }) ? "would delete" : "not found for U21";
  if (!(await scenes.deleteOne(filter)).deletedCount) return "not found for U21";
  try {
    await rm(`.photos/${id}`, { force: true });
  } catch {
    return "scene deleted; photo needs manual review";
  }
  return "deleted";
}

export async function cleanup(input: unknown, args: string[]) {
  const apply = args.length === 1 && args[0] === "--apply";
  const plan = plans.parse(input);
  const ids = [...plan.orders, ...plan.scenes, ...plan.users];
  if ((!apply && args.length) || !ids.length || new Set(ids).size !== ids.length) throw Error("Invalid cleanup plan or arguments");
  const accounts = new Map<string, string>();
  if (plan.users.length) {
    for await (const account of users.find({ _id: { $in: plan.users } }, { projection: { email: 1, role: 1 } })) {
      if (account.role !== "buyer" || !auditEmail.test(account.email)) throw Error("Refusing non-audit account");
      accounts.set(account._id, account.email);
    }
  }
  const results = [];
  for (const id of plan.orders) results.push({ type: "order", id, result: await cancel(id, apply) });
  for (const id of plan.scenes) results.push({ type: "scene", id, result: await removeScene(id, apply) });
  for (const id of plan.users) {
    const email = accounts.get(id);
    const result = !email ? "not found" : !apply ? "would delete"
      : (await users.deleteOne({ _id: id, email, role: "buyer" })).deletedCount ? "deleted" : "manual review";
    results.push({ type: "user", id, result });
  }
  return results;
}

export async function runCleanup(args: string[]) {
  try {
    const rows = await cleanup(JSON.parse(readFileSync(0, "utf8")), args);
    console.log(args.length ? "Apply" : "Dry run: no writes or Stripe calls");
    console.table(rows);
    if (rows.some(row => row.result.includes("manual review"))) process.exitCode = 1;
  } catch {
    console.error("Cleanup stopped. Check the explicit UUID list, [--apply], database, photo volume and test checkout. Dry-run again before retrying.");
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}

if (import.meta.main) await runCleanup(process.argv.slice(2));
