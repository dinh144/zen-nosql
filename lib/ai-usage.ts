import { usage } from "./db.ts";
import type { AiOperation, UsageOperation } from "./model.ts";

const hourlyLimit: Record<AiOperation, number> = {
  photo: 12,
  correction: 12,
  "set-edit": 12,
  catalogue: 12,
};

// Admission uses a rolling window in one document per buyer and operation.
export async function aiUsageAllowed(buyer: string, operation: AiOperation) {
  const id = "quota:" + operation + ":" + buyer;
  const now = new Date();
  const ticket = crypto.randomUUID();
  const update = [
    { $set: {
      buyer: { $literal: buyer },
      operation,
      // Keep admission records outside time-based usage reports.
      created: new Date(0),
      model: "quota",
      input: 0,
      output: 0,
      costUSD: 0,
      admissions: { $filter: {
        input: { $ifNull: ["$admissions", []] },
        cond: { $gt: ["$$this.at", new Date(now.getTime() - 3600000)] },
      } },
    } },
    { $set: {
      admissions: { $cond: [
        { $lt: [{ $size: "$admissions" }, hourlyLimit[operation]] },
        { $concatArrays: ["$admissions", [{ ticket, at: now }]] },
        "$admissions",
      ] },
    } },
  ];
  const reserve = (upsert: boolean) => usage.findOneAndUpdate({ _id: id }, update, {
    upsert, returnDocument: "after", projection: { admissions: 1 },
  });
  const result = await reserve(true).catch((error) => {
    if (error?.code === 11000) return reserve(false);
    throw error;
  });
  return result?.admissions?.some((entry) => entry.ticket === ticket) ?? false;
}

export async function recordIntentHit(buyer: string, model: string) {
  await usage.insertOne({
    _id: crypto.randomUUID(), buyer, model, operation: "set-edit", cacheHit: true,
    input: 0, output: 0, costUSD: 0, created: new Date(),
  });
}

async function recordAiUsage(buyer: string, operation: UsageOperation, model: string, input: number, output: number) {
  const measured = Number.isSafeInteger(input) && input >= 0 && Number.isSafeInteger(output) && output >= 0;
  await usage.insertOne({
    _id: crypto.randomUUID(),
    buyer,
    operation,
    model,
    ...(measured ? { input, output } : { input: 0, output: 0, unmetered: true }),
    costUSD: measured ? (input * (model === "gemini-embedding-001" ? 0.15 : 0.1) + output * 0.5) / 1e6 : 0,
    created: new Date(),
  });
}

// Record one attempt even when a provider fails or omits its token counts.
export async function providerJson(buyer: string, operation: UsageOperation, model: string, request: Promise<Response>) {
  let data;
  try {
    const response = await request;
    if (!response.ok) throw Error(operation + " HTTP " + response.status);
    data = await response.json();
    return data;
  } finally {
    if (model === "gemini-embedding-001") {
      await recordAiUsage(buyer, operation, model, data?.predictions?.[0]?.embeddings?.statistics?.token_count, 0);
    } else {
      await recordAiUsage(buyer, operation, model, data?.usage?.input_tokens, data?.usage?.output_tokens);
    }
  }
}
