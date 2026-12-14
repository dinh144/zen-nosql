export function submitsPrompt(event: Pick<KeyboardEvent, "key" | "shiftKey" | "keyCode" | "isComposing">, composing: boolean) {
  // WebKit may end composition before dispatching the confirming Enter.
  return event.key === "Enter" && !event.shiftKey && !composing && !event.isComposing && event.keyCode !== 229;
}
