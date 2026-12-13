async function save(studio: URL, blob: Blob) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(blob.type) || blob.size > 5_000_000)
    throw new Error("Chọn ảnh JPEG, PNG hoặc WebP dưới 5 MB.");
  const bytes = Array.from(new Uint8Array(await blob.arrayBuffer()));
  const tab = await browser.tabs.create({ url: studio.origin, active: true });
  if (tab.id === undefined) throw new Error("Không mở được zen.");
  // A new tab may not have hydrated its upload control yet.
  for (let tries = 0; tries < 45; tries++) {
    const [outcome] = await browser.scripting.executeScript({
      target: { tabId: tab.id },
      func: (buffer, mime, expectedOrigin) => {
        if (location.origin !== expectedOrigin) return false;
        const next = document.querySelector<HTMLInputElement>("input[data-zen-photo-ready='true']");
        if (!next) return false;
        const transfer = new DataTransfer();
        transfer.items.add(new File([new Uint8Array(buffer)], "zen-photo", { type: mime }));
        next.files = transfer.files;
        next.dispatchEvent(new Event("change", { bubbles: true }));
        return true;
      },
      args: [bytes, blob.type, studio.origin],
    }).catch(() => []);
    if (outcome?.result) return;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error("Không tìm thấy công cụ tải ảnh của zen.");
}


type SaveMessage = {
  type: "zen-save";
  studio: string;
  source: string;
  clearSelection: boolean;
};

async function receive({ studio, source, clearSelection }: SaveMessage) {
  try {
    const image = new URL(source);
    const origin = new URL(studio);
    if (!["https:", "http:", "data:"].includes(image.protocol) ||
      !["https:", "http:"].includes(origin.protocol))
      throw new Error("Không hỗ trợ địa chỉ ảnh này.");
    const response = await fetch(image, { credentials: "omit", signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error("Không tải được ảnh đã chọn.");
    const length = Number(response.headers.get("content-length"));
    if (length > 5_000_000) throw new Error("Chọn ảnh dưới 5 MB.");
    await save(origin, await response.blob());
    if (clearSelection) {
      await browser.storage.local.remove("selectedImage");
      await browser.action.setBadgeText({ text: "" });
    }
    return {};
  } catch (error) {
    return { error: error instanceof Error ? error.message : "Không thể gửi ảnh." };
  }
}

export default defineBackground(() => {
  browser.runtime.onMessage.addListener((message, sender) => {
    if (sender.id === browser.runtime.id && message?.type === "zen-save")
      return receive(message as SaveMessage);
  });
  browser.runtime.onInstalled.addListener(() => {
    void browser.contextMenus.create({
      id: "zen-save-image",
      title: "Save image to zen",
      contexts: ["image"],
    });
  });

  browser.contextMenus.onClicked.addListener(async (info) => {
    if (info.menuItemId !== "zen-save-image" || !info.srcUrl) return;
    await browser.storage.local.set({ selectedImage: info.srcUrl });
    await browser.action.setBadgeText({ text: "1" });
  });
});
