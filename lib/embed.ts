import type { UsageOperation } from "./model.ts";
import { providerJson } from "./ai-usage.ts";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const endpoint =
  "https://us-central1-aiplatform.googleapis.com/v1/projects/gen-lang-client-0441987938/locations/us-central1/publishers/google/models/gemini-embedding-001:predict";
export async function adc() {
  const result = await promisify(execFile)(
    "gcloud",
    ["auth", "application-default", "print-access-token"],
    { timeout: 10000 },
  );
  return result.stdout.trim();
}
export async function embed(
  content: string,
  token: string,
  task_type: "RETRIEVAL_QUERY" | "RETRIEVAL_DOCUMENT",
  buyer: string,
  operation: UsageOperation,
) {
  const data = await providerJson(buyer, operation, "gemini-embedding-001", fetch(endpoint, {
    method: "POST",
    signal: AbortSignal.timeout(10000),
    headers: {
      Authorization: "Bearer " + token,
      "content-type": "application/json",
    },
    body: JSON.stringify({
      instances: [{ content, task_type }],
      parameters: { outputDimensionality: 256 },
    }),
  }));
  const v = data.predictions[0].embeddings.values;
  if (v.length !== 256 || !v.every(Number.isFinite))
    throw Error("Invalid embedding");
  return v;
}
