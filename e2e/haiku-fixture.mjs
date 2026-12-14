const fetchLive = globalThis.fetch;
globalThis.fetch = async function (input, options) {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url !== "https://api.anthropic.com/v1/messages") return fetchLive(input, options);
  const { messages, output_config } = JSON.parse(options.body);
  if (!output_config?.format?.schema?.properties?.commands) {
    return new Response(null, { status: 503 });
  }
  const { request, slots } = JSON.parse(messages[0].content);
  if (request.includes("fixture timeout")) throw new DOMException("Fixture timeout", "TimeoutError");
  const commands = [];
  if (request.includes("cây cảnh")) {
    commands.push({ tool: "add_category", category: "plant" }, { tool: "set_budget", budget: 5000000 });
  } else if (request.includes("fixture style")) {
    const targets = { lamp: "Milk white", stand: "Oak", headphones: "Satin silver" };
    for (const [index, slot] of slots.entries()) {
      const finish = slot.finishes.findIndex(value => value.endsWith(targets[slot.category]));
      if (!slot.pinned && finish >= 0) commands.push({ tool: "finish", slot: index + 1, finish: finish + 1, required: true });
    }
  }
  return Response.json({ content: [{ type: "text", text: JSON.stringify({ commands }) }],
    usage: { input_tokens: 0, output_tokens: 0 } });
};
