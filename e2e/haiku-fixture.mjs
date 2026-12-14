import childProcess from "node:child_process";
import { syncBuiltinESMExports } from "node:module";
import { promisify } from "node:util";
import { Collection } from "mongodb";

// This fixture exercises real keyword search and stock without depending on
// workstation ADC or live Vertex latency. Live photo and hybrid tests run
// without the fixture.
const execFile = childProcess.execFile;
const execFileAsync = promisify(execFile);
const fixtureExecFile = (...args) => execFile(...args);
fixtureExecFile[promisify.custom] = (file, args, ...options) => {
  if (file === "gcloud" && Array.isArray(args) && args.join(" ") === "auth application-default print-access-token") {
    return Promise.reject(new Error("Vertex credentials unavailable in the Haiku fixture"));
  }
  return execFileAsync(file, args, ...options);
};
childProcess.execFile = fixtureExecFile;
syncBuiltinESMExports();

const aggregate = Collection.prototype.aggregate;
Collection.prototype.aggregate = function (pipeline, options) {
  if (this.collectionName === "products" && JSON.stringify(pipeline).includes("fixture search outage"))
    return { toArray: async () => { throw new Error("Fixture search outage"); } };
  return aggregate.call(this, pipeline, options);
};

const fetchLive = globalThis.fetch;
globalThis.fetch = async function (input, options) {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  if (url !== "https://api.anthropic.com/v1/messages") return fetchLive(input, options);
  const { messages, output_config } = JSON.parse(options.body);
  if (output_config?.format?.schema?.properties?.slots) {
    return Response.json({
      content: [{ type: "text", text: JSON.stringify({
        slots: [{ category: "lamp", box: [0.1, 0.2, 0.3, 0.7], attributes: "orange", uncertain: false }],
      }) }],
      usage: { input_tokens: 0, output_tokens: 0 },
    });
  }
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
