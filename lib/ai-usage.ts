import { usage } from "./db.ts";
import type { AiOperation } from "./model.ts";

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

export async function recordAiUsage(buyer: string, operation: AiOperation, model: string, input: number, output: number) {
  await usage.insertOne({
    _id: crypto.randomUUID(),
    buyer,
    operation,
    model,
    input,
    output,
    costUSD: (input * (model === "gemini-embedding-001" ? 0.15 : 0.1) + output * 0.5) / 1e6,
    created: new Date(),
  });
}
