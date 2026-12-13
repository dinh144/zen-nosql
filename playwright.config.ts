import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: "e2e",
  use: { baseURL: "http://127.0.0.1:4417" },
  webServer: {
    command: "pnpm start -H 127.0.0.1 -p 4417",
    url: "http://127.0.0.1:4417",
  },
});
