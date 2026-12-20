import type { UsageOperation } from "./model.ts";
import { costUSD, recordAiUsage } from "./ai-usage.ts";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
const model = "gemini-embedding-2";
const endpoint = `https://aiplatform.googleapis.com/v1/projects/gen-lang-client-0441987938/locations/global/publishers/google/models/${model}:embedContent`;
const dimensions = 768;

export class EmbeddingHttpError extends Error {
  readonly status: number;

  constructor(status: number, operation: UsageOperation) {
    super(operation + " HTTP " + status);
    this.status = status;
  }
}

type Part = { text: string } | { inlineData: { mimeType: "image/jpeg"; data: string } };
type EmbeddingResponse = {
  embedding?: { values?: number[] };
  usageMetadata?: {
    promptTokenCount?: number;
    promptTokensDetails?: { modality: string; tokenCount: number }[];
  };
};

function documentText(text: string) {
  return "title: none | text: " + text;
}

export function estimateImageEmbeddingUSD(texts: Iterable<string>) {
  let textBytes = 0;
  let imageTokens = 0;
  for (const text of texts) {
    textBytes += Buffer.byteLength(documentText(text));
    imageTokens += 258;
  }
  return costUSD(model, textBytes + imageTokens, 0, imageTokens);
}

export async function adc() {
  const result = await promisify(execFile)(
    "gcloud",
    ["auth", "application-default", "print-access-token"],
    { timeout: 10000 },
  );
  return result.stdout.trim();
}
async function embedParts(
  parts: Part[],
  token: string,
  buyer: string,
  operation: UsageOperation,
) {
  let input: number | undefined;
  let imageTokens = 0;
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      signal: AbortSignal.timeout(10000),
      headers: {
        Authorization: "Bearer " + token,
        "content-type": "application/json",
      },
      body: JSON.stringify({ content: { parts }, outputDimensionality: dimensions }),
    });
    if (!response.ok) throw new EmbeddingHttpError(response.status, operation);
    const data: EmbeddingResponse = await response.json();
    input = data?.usageMetadata?.promptTokenCount;
    if (parts.some(part => "inlineData" in part)) {
      const details = data?.usageMetadata?.promptTokensDetails;
      const images = Array.isArray(details) ? details.filter(detail => detail?.modality === "IMAGE") : [];
      if (images.length && images.every(detail => Number.isSafeInteger(detail.tokenCount) && detail.tokenCount > 0)) {
        imageTokens = images.reduce((total, detail) => total + detail.tokenCount, 0);
      }
      if (!imageTokens || input === undefined || imageTokens > input) input = undefined;
    }
    const vector = data?.embedding?.values;
    if (!Array.isArray(vector) || vector.length !== dimensions || !vector.every(Number.isFinite))
      throw Error("Invalid embedding");
    return vector;
  } finally {
    await recordAiUsage(buyer, operation, model, input, 0, imageTokens);
  }
}

export function embed(
  content: string,
  token: string,
  taskType: "RETRIEVAL_QUERY" | "RETRIEVAL_DOCUMENT",
  buyer: string,
  operation: UsageOperation,
) {
  const text = taskType === "RETRIEVAL_QUERY" ? "task: search result | query: " + content : documentText(content);
  return embedParts([{ text }], token, buyer, operation);
}

export function embedImage(jpeg: Buffer, token: string, buyer: string, operation: UsageOperation, text?: string) {
  const parts: Part[] = [{ inlineData: { mimeType: "image/jpeg", data: jpeg.toString("base64") } }];
  if (text) parts.push({ text: documentText(text) });
  return embedParts(parts, token, buyer, operation);
}
