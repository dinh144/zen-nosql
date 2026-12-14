import { afterEach, expect, test, vi } from "vitest";
import { groundedAnswer, insufficient, parseQuestion, qaEnabled, type Citation } from "../lib/assistant/qa-contract";

const evidence: Citation[] = [{
  _id: "P42", name: "Đèn mẫu", category: "lamp", seller: "S1",
  attributes: { finish: "Cam", shade: "dome" },
  variants: [{ sku: "G42", price: 299000, available: 3 }],
}];

const answerFor = (selection: unknown, records = evidence) =>
  groundedAnswer(selection, records, "lamp", "Cho tôi xem giá và mã SKU của đèn bàn.");

afterEach(() => vi.unstubAllEnvs());

test("English and Vietnamese mouse questions require the same variant evidence", () => {
  const mouse: Citation = { ...evidence[0], category: "mouse", attributes: { finish: "Than graphite", grip: "claw" } };
  const ask = (question: string) => groundedAnswer({ indices: [0] }, [mouse], "mouse", question).citations;
  expect(ask("Cho tôi xem giá và mã SKU của chuột trong kết quả tìm kiếm.")).toEqual([mouse]);
  expect(ask("Show the prices and SKUs of mice in these results.")).toEqual([mouse]);
  expect(ask("Which mice are in stock?")).toEqual([mouse]);
  expect(ask("Which mice in these results support 300 kg?")).toEqual([]);
  expect(ask("Show prices and SKUs of mice under 200000 VND")).toEqual([]);
  expect(ask("Show mice SKU G43 in these results")).toEqual([]);
  mouse.variants = [{ ...mouse.variants[0], available: 0 }];
  expect(ask("Which mice are in stock?")).toEqual([]);
});

test("a desk depth cannot substantiate a width claim", () => {
  const desk: Citation = { ...evidence[0], category: "desk", attributes: { finish: "oak", depth: "80 cm" } };
  const ask = (question: string) => groundedAnswer({ indices: [0] }, [desk], "desk", question);
  expect(ask("Desk width 80 cm").answer).toBe(insufficient);
  expect(ask("Desk 80 cm wide").answer).toBe(insufficient);
  expect(ask("Bàn chiều rộng 80 cm").answer).toBe(insufficient);
  expect(ask("Desk depth 80 cm").citations).toEqual([desk]);
  expect(ask("Desk depth 60 cm").answer).toBe(insufficient);
});

test("monitor shelf plurals and wide refer to width only", () => {
  const shelf: Citation = { ...evidence[0], category: "stand", attributes: { finish: "oak", width: "60 cm" } };
  const ask = (question: string) => groundedAnswer({ indices: [0] }, [shelf], "stand", question);
  expect(ask("Which monitor shelves are 60 cm wide?").citations).toEqual([shelf]);
  expect(ask("How wide is the monitor shelf?").citations).toEqual([shelf]);
  expect(ask("Which monitor shelves are 80 cm wide?").citations).toEqual([]);
  expect(ask("Monitor shelf depth 60 cm").citations).toEqual([]);
});

test("the citation link names a variant satisfying every constraint", () => {
  const sold = { sku: "G54", price: 340000, available: 0 };
  const stocked = { sku: "G54-L", price: 390000, available: 2 };
  const item = { ...evidence[0], variants: [sold, stocked] };
  const ask = (q: string) => groundedAnswer({ indices: [0] }, [item], "lamp", q);
  expect(ask("SKU G54-L").citations[0].variants).toEqual([stocked]);
  expect(ask("Lamp in stock").citations[0].variants).toEqual([stocked]);
  expect(ask("SKU G54 in stock").answer).toBe(insufficient);
  expect(ask("Lamp in stock under 360000 VND").answer).toBe(insufficient);
  expect(item.variants).toEqual([sold, stocked]);
});

test("conjoined ceilings apply the strictest price to each variant in either language", () => {
  const cheap = { sku: "G42-L", price: 85000, available: 1 };
  const lamp = { ...evidence[0], variants: [...evidence[0].variants, cheap] };
  const ask = (question: string) => groundedAnswer({ indices: [0] }, [lamp], "lamp", question);
  for (const question of [
    "Lamp under 1000000 VND and under 100000 VND",
    "Lamp under 100000 VND and under 1000000 VND",
    "Đèn bàn dưới 1000000 đồng và dưới 100000 đồng",
    "Đèn bàn dưới 100000 đồng và dưới 1000000 đồng",
  ]) expect(ask(question).citations[0]?.variants).toEqual([cheap]);
  for (const question of [
    "Lamp under 1000000 VND and under 85000 VND",
    "Lamp under 1000000 VND or under 100000 VND",
    "Lamp under 1000000 VND, under 100000 VND",
    "Đèn bàn dưới 1000000 đồng hay dưới 100000 đồng",
  ]) expect(ask(question).citations).toEqual([]);
});

test("only trusted records supply answer prices, SKUs, stock and sellers", () => {
  const reply = answerFor({ indices: [0] });
  expect(reply.citations).toEqual(evidence);
  expect(JSON.stringify(reply)).toContain('"sku":"G42","price":299000');
  for (const forged of [
    { indices: [1] },
    { indices: ["G999"] },
    { indices: [0], price: 990000, sku: "G999" },
    { indices: [0], answer: "SKU G999 giá 990000 đồng" },
  ]) {
    const answer = answerFor(forged);
    expect(answer).toEqual({ answer: insufficient, citations: [] });
    expect(JSON.stringify(answer)).not.toMatch(/G999|990000/);
  }
});

test("abstains when evidence is missing or no records are selected", () => {
  expect(answerFor({ indices: [0] }, []).answer).toBe(insufficient);
  expect(answerFor({ indices: [] }).answer).toBe(insufficient);
});

test("flag defaults off and the question contract rejects arbitrary tool fields", () => {
  vi.stubEnv("ZEN_CATALOGUE_QA", undefined);
  expect(qaEnabled()).toBe(false);
  vi.stubEnv("ZEN_CATALOGUE_QA", "1");
  expect(qaEnabled()).toBe(true);
  expect(parseQuestion({ category: "lamp", question: "  Giá bao nhiêu? " })).toEqual({
    category: "lamp", question: "Giá bao nhiêu?",
  });
  expect(parseQuestion({ category: "lamp", question: "Điều này?", pipeline: [] })).toBeNull();
  expect(parseQuestion({ category: "orders", question: "Đơn hàng?" })).toBeNull();
});

test("rejects a selected record that cannot answer the question", () => {
  const answer = (question: string) => groundedAnswer({ indices: [0] }, evidence, "lamp", question);
  expect(answer("Đèn bàn màu cam dưới 300000 đồng còn hàng?").citations).toEqual(evidence);
  expect(answer("Đèn bàn màu xanh?").answer).toBe(insufficient);
  expect(answer("Đèn bàn chịu tải 300 kg không?").answer).toBe(insufficient);
  expect(answer("Đèn bàn dưới 200000 đồng?").answer).toBe(insufficient);
  expect(answerFor({ indices: [0] }, [{ ...evidence[0], category: "mat" }]).answer).toBe(insufficient);
});
