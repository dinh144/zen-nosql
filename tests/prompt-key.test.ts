import { expect, test } from "vitest";
import { submitsPrompt } from "../components/ai-elements/prompt-key.ts";

const enter = { key: "Enter", shiftKey: false, keyCode: 13, isComposing: false };

test("plain Enter submits a Studio request", () => {
  expect(submitsPrompt(enter, false)).toBe(true);
});

test("Shift+Enter inserts a newline", () => {
  expect(submitsPrompt({ ...enter, shiftKey: true }, false)).toBe(false);
});

test("IME confirmation never submits, including WebKit's trailing keyCode 229", () => {
  expect(submitsPrompt(enter, true)).toBe(false);
  expect(submitsPrompt({ ...enter, isComposing: true }, false)).toBe(false);
  expect(submitsPrompt({ ...enter, keyCode: 229 }, false)).toBe(false);
});
