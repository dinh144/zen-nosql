import { afterEach, expect, test, vi } from "vitest";
import { catalogueAnswer } from "../lib/assistant/qa.ts";
const insertOne = vi.hoisted(() => vi.fn());

const shelf = {
  _id: "P1041", category: "stand", name: "Kệ", seller: "S1", images: ["/shelf.webp"],
  attributes: { width: "60 cm", finish: "Thép trắng White steel" },
  variants: [{ sku: "G1041", price: 600000 }],
};

vi.mock("../lib/catalogue.ts", () => ({ shopCards: async () => [{
  ...shelf, offer: { sku: "G7", price: 700000 }, variants: [{ sku: "G7", price: 700000 }],
  shop: "Shop", quantity: 2, availability: "in-stock",
}] }));
vi.mock("../lib/db.ts", () => ({
  usage: { insertOne },
  products: { aggregate: () => ({ toArray: async () => [shelf] }) },
  inventory: { find: () => ({ toArray: async () => [{ _id: "G1041", available: 2 }] }) },
  sellers: { find: () => ({ toArray: async () => [{ _id: "S1", name: "Shop" }] }) },
}));

vi.mock("../lib/ai-usage.ts", async (original) => ({
  ...await original<typeof import("../lib/ai-usage.ts")>(), aiUsageAllowed: async () => true,
}));
vi.mock("../lib/embed.ts", () => ({ adc: async () => "fixture", embed: async () => [1] }));
afterEach(() => vi.unstubAllGlobals());

test("the selector receives both shopper labels and enough room for a shelf specification selection", async () => {
  const provider = vi.fn(async (_url: string, request: RequestInit) => {
    const body = JSON.parse(String(request.body));
    const payload = JSON.parse(body.messages[0].content);
    expect(payload.evidence[0].attributes.width).toBe("60 cm");
    expect(payload.category).toEqual({ key: "stand", labels: ["Kệ màn hình", "Monitor shelf"] });
    // The recorded width-and-finish selection needed 225 output tokens.
    expect(body.max_tokens).toBe(640);
    return Response.json({ content: [{ type: "text", text: '{"indices":[0]}' }],
      usage: { input_tokens: 701, output_tokens: 225 } });
  });
  vi.stubGlobal("fetch", provider);
  for (const [question, locale] of [
    ["What is the width of the monitor shelf?", "en"],
    ["Show me the width and finish of the monitor shelf.", "en"],
    ["Kệ màn hình có chiều rộng bao nhiêu?", "vi"],
  ] as const) {
    const result = await catalogueAnswer("buyer", "stand", question, locale);
    expect(result?.citations).toMatchObject([{ attributes: shelf.attributes, variants: shelf.variants }]);
  }
  for (const question of ["Monitor shelf width 80 cm", "Monitor shelf load rating 300 kg"]) {
    expect((await catalogueAnswer("buyer", "stand", question, "en"))?.citations).toEqual([]);
  }
  expect(insertOne).toHaveBeenCalledTimes(5);
  for (let call = 1; call <= 5; call++) {
    expect(insertOne).toHaveBeenNthCalledWith(call, expect.objectContaining({ buyer: "buyer", operation: "catalogue", model: "claude-haiku-5-5", input: 701, output: 225 }));
  }
});

test("results questions use only the server grid even when search ranks another shelf", async () => {
  vi.stubGlobal("fetch", async () => Response.json({
    content: [{ type: "text", text: '{"indices":[0]}' }], usage: { input_tokens: 1, output_tokens: 1 },
  }));
  for (const question of ["Show prices and SKUs in these results.", "Giá và mã SKU trong các kết quả này?"]) {
    const answer = await catalogueAnswer("buyer", "stand", question, "en");
    expect(answer?.citations.flatMap(item => item.variants.map(v => v.sku))).toEqual(["G7"]);
  }
});
