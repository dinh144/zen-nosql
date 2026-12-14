import { recordAiUsage } from "./ai-usage.ts";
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
  plannerBuyer?: string,
) {
  const response = await fetch(endpoint, {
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
  });
  if (!response.ok) throw Error("Vertex HTTP " + response.status);
  const { values: v, statistics } = (await response.json()).predictions[0].embeddings;
  if (plannerBuyer && Number.isSafeInteger(statistics?.token_count) && statistics.token_count >= 0)
    await recordAiUsage(plannerBuyer, "set-edit", "gemini-embedding-001", statistics.token_count, 0);
  if (v.length !== 256 || !v.every(Number.isFinite))
    throw Error("Invalid embedding");
  return v;
}
