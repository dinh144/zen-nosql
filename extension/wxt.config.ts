import { defineConfig } from "wxt";

export default defineConfig({
  manifestVersion: 3,
  manifest: {
    name: "zen Studio",
    description: "Save a page or product image to your zen workspace.",
    permissions: ["activeTab", "contextMenus", "scripting", "storage"],
    optional_host_permissions: ["https://*/*", "http://*/*"],
    icons: { 16: "icon-16.png", 32: "icon-32.png", 48: "icon-48.png", 128: "icon-128.png" },
    browser_specific_settings: {
      gecko: {
        id: "studio@zen.local",
        strict_min_version: "128.0",
        data_collection_permissions: { required: ["websiteContent"] },
      },
    },
  },
});
