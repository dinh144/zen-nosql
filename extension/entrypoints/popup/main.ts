const byId = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const address = byId<HTMLInputElement>("origin");
const status = byId<HTMLParagraphElement>("status");
const selected = byId<HTMLButtonElement>("selected");
const pageButton = byId<HTMLButtonElement>("page");
const cart = byId<HTMLButtonElement>("cart");
const { zenOrigin, selectedImage } = await browser.storage.local.get(["zenOrigin", "selectedImage"]);
if (typeof zenOrigin === "string") address.value = zenOrigin;
const source = typeof selectedImage === "string" ? selectedImage : null;
selected.disabled = !source;

function studioOrigin() {
  const url = new URL(address.value);
  const local = url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
  if ((!local && url.protocol !== "https:") || url.username || url.password ||
    !["", "/"].includes(url.pathname) || url.search || url.hash)
    throw new Error("Dùng địa chỉ HTTPS của zen hoặc localhost để thử nghiệm.");
  return url;
}

const permission = (url: URL) => url.protocol + "//" + url.hostname + "/*";

async function run(kind: "selected" | "page" | "cart") {
  try {
    const studio = studioOrigin();
    const image = kind === "selected" && source ? new URL(source) : null;
    if (image && !["https:", "http:", "data:"].includes(image.protocol))
      throw new Error("Ảnh này không thể đọc. Hãy lưu ảnh trang.");
    const origins = [permission(studio)];
    if (image && image.protocol !== "data:") origins.push(permission(image));
    if (!(await browser.permissions.request({ origins: [...new Set(origins)] })))
      throw new Error("Cần quyền truy cập để gửi ảnh hoặc bộ sản phẩm.");
    await browser.storage.local.set({ zenOrigin: studio.origin });
    status.textContent = "Đang mở zen…";
    if (kind === "cart") {
      const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
      if (tab.id === undefined || !tab.url || new URL(tab.url).origin !== studio.origin)
        throw new Error("Mở bộ sản phẩm trong zen trước khi thêm vào giỏ.");
      const [outcome] = await browser.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => {
          const button = document.querySelector<HTMLButtonElement>("button[data-zen-buy-set]");
          if (!button || button.disabled) return false;
          button.click();
          return true;
        },
      });
      if (!outcome?.result) throw new Error("Tăng ngân sách hoặc phối một bộ còn hàng trước.");
    } else {
      const url = image?.href ?? await browser.tabs.captureVisibleTab(undefined, { format: "jpeg", quality: 85 });
      const result = await browser.runtime.sendMessage({
        type: "zen-save", studio: studio.origin, source: url, clearSelection: !!image,
      }) as { error?: string };
      if (!result || result.error) throw new Error(result?.error ?? "Không thể gửi ảnh.");
      if (image) selected.disabled = true;
    }
    status.textContent = "Đã gửi tới zen.";
  } catch (error) {
    status.textContent = error instanceof Error ? error.message : "Không thể gửi. Hãy thử lại.";
  }
}

selected.addEventListener("click", () => void run("selected"));
pageButton.addEventListener("click", () => void run("page"));
cart.addEventListener("click", () => void run("cart"));
