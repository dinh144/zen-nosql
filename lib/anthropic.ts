import Anthropic from "@anthropic-ai/sdk";
import { jsonSchemaOutputFormat } from "@anthropic-ai/sdk/helpers/json-schema";
import { recordAiUsage } from "./ai-usage.ts";
import type { UsageOperation } from "./model.ts";

export const sonnet = "claude-sonnet-5-5";

let client: Anthropic | undefined;
export function anthropic() {
  return client ??= new Anthropic({ maxRetries: 0, fetch: (...args) => globalThis.fetch(...args) });
}

export async function parseAnthropic(buyer: string, operation: UsageOperation,
  params: Omit<Anthropic.MessageCreateParamsNonStreaming, "output_config">,
  schema: Parameters<typeof jsonSchemaOutputFormat>[0], timeout: number): Promise<unknown> {
  let response: Anthropic.Message | undefined;
  try {
    const format = jsonSchemaOutputFormat(schema, { transform: false });
    const parse = (text: string): unknown => {
      try {
        return format.parse(text);
      } catch {
        return null;
      }
    };
    const parsed = await anthropic().messages.parse({
      ...params,
      output_config: { format: { ...format, parse } },
    }, { signal: AbortSignal.timeout(timeout) });
    response = parsed;
    return parsed.stop_reason === "end_turn" ? parsed.parsed_output : null;
  } finally {
    await recordAiUsage(buyer, operation, params.model, response?.usage?.input_tokens, response?.usage?.output_tokens);
  }
}
