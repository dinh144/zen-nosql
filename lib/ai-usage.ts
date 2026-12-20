import { usage } from "./db.ts";
import type { UsageOperation } from "./model.ts";

const rates = {
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-haiku-5-5": { input: 0.1, output: 0.5 },
  "gemini-embedding-001": { input: 0.15, output: 0 },
  "gemini-embedding-2": { input: 0.20, output: 0, image: 0.45 },
};

function isTokenCount(value: number | undefined): value is number {
  return value !== undefined && Number.isSafeInteger(value) && value >= 0;
}

export function costUSD(model: string, input: number, output: number, imageTokens = 0) {
  if (!Object.hasOwn(rates, model)) return 0;
  const rate = rates[model as keyof typeof rates];
  const imageCost = "image" in rate ? imageTokens * (rate.image - rate.input) : 0;
  return (input * rate.input + output * rate.output + imageCost) / 1e6;
}

export async function recordIntentHit(buyer: string, model: string) {
  await usage.insertOne({
    _id: crypto.randomUUID(), buyer, model, operation: "set-edit", cacheHit: true,
    input: 0, output: 0, costUSD: 0, created: new Date(),
  });
}

export async function recordAiUsage(buyer: string, operation: UsageOperation, model: string,
  input: number | undefined, output: number | undefined, imageTokens = 0) {
  const measured = isTokenCount(input) && isTokenCount(output) && isTokenCount(imageTokens) && imageTokens <= input;
  await usage.insertOne({
    _id: crypto.randomUUID(),
    buyer,
    operation,
    model,
    ...(measured ? { input, output } : { input: 0, output: 0, unmetered: true }),
    costUSD: measured ? costUSD(model, input, output, imageTokens) : 0,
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
