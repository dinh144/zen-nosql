import { afterEach, expect, test, vi } from "vitest";
import { nativeQuestion } from "../app/catalogue/native-question";

vi.mock("../lib/auth", () => ({ current: async () => ({ _id: "buyer" }) }));
vi.mock("../lib/assistant/qa", () => ({
  catalogueAnswer: async () => ({ answer: "Found", hybrid: false, citations: [
    { seller: "Shop", variants: [{ sku: "G1", price: 300 }, { sku: "G2", price: 100 }] },
  ] }),
}));
afterEach(() => vi.unstubAllEnvs());

test.each([
  ["en", "What are the mouse prices?", true],
  ["vi", "Giá chuột là bao nhiêu?", true],
  ["en", "Which mice are in stock?", false],
] as const)("native %s question preserves price sorting intent for %s", async (lang, question, priceQuestion) => {
  vi.stubEnv("ZEN_CATALOGUE_QA", "1");
  const form = new FormData();
  form.set("question", question);
  form.set("category", "mouse");
  expect(await nativeQuestion(lang, null, form)).toMatchObject({ priceQuestion });
});
