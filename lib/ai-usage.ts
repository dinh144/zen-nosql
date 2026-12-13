import { usage } from "./db.ts";
import type { AiOperation } from "./model.ts";

const hourlyLimit: Record<AiOperation, number> = {
  photo: 12,
  "set-edit": 12,
  catalogue: 12,
};

export async function aiUsageAllowed(buyer: string, operation: AiOperation) {
  const count = await usage.countDocuments({
    buyer,
    created: { $gt: new Date(Date.now() - 3600000) },
    ...(operation === "photo"
      ? { $or: [{ operation }, { operation: { $exists: false } }] }
      : { operation }),
  }, { limit: hourlyLimit[operation] });
  return count < hourlyLimit[operation];
}

export async function recordAiUsage(buyer: string, operation: AiOperation, model: string, input: number, output: number) {
  await usage.insertOne({
    _id: crypto.randomUUID(),
    buyer,
    operation,
    model,
    input,
    output,
    costUSD: (input * 0.1 + output * 0.5) / 1e6,
    created: new Date(),
  });
}
