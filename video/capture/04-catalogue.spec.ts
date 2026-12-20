import { test, expect } from "@playwright/test";
import { take } from "./session";
import { carts, inventory, products, sellers } from "../../lib/db.ts";

test("buyer reads a simulated stream and adds the cited variant", async () => {
  const buyer = "U21";
  const before = await carts.findOne({ _id: buyer });
  try {
    await carts.deleteOne({ _id: buyer });
    await take("04-catalogue", "buyer", async (page, click) => {
      const mice = await products.find({ category: "mouse" }).sort({ _id: 1 }).limit(10).toArray();
      const stock = await inventory.find({ _id: { $in: mice.flatMap(product => product.variants.map(variant => variant.sku)) },
        available: { $gt: 0 } }).toArray();
      const product = mice.find(item => item.variants.some(variant => stock.some(row => row._id === variant.sku)))!;
      const variant = product.variants.find(item => stock.some(row => row._id === item.sku))!;
      const available = stock.find(row => row._id === variant.sku)!.available;
      const seller = await sellers.findOne({ _id: product.seller });
      const citation = { _id: product._id, category: product.category, attributes: product.attributes, name: product.name,
        image: product.images[0], seller: seller!.name, variants: [{ ...variant, available }] };
      const frames = [
        ["step", { id: "1", tool: "search_products", pipeline: "keyword", state: "running" }],
        ["delta", { text: "Dưới đây là một mẫu chuột còn hàng. " }],
        ["step", { id: "1", tool: "search_products", pipeline: "keyword", state: "done" }],
        ["delta", { text: `Mã ${variant.sku} có giá ${new Intl.NumberFormat("vi-VN").format(variant.price)} ₫. ` }],
        ["products", { items: [citation] }],
        ["done", {}],
      ].map(([name, data]) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`);
      await page.context().addInitScript((events) => {
        const originalFetch = window.fetch;
        window.fetch = (input, options) => {
          if (input !== "/api/assistant/chat" || options?.method !== "POST") return originalFetch(input, options);
          const encoder = new TextEncoder();
          return Promise.resolve(new Response(new ReadableStream({
            async start(stream) {
              for (const event of events) {
                stream.enqueue(encoder.encode(event));
                await new Promise(resolve => setTimeout(resolve, 750));
              }
              stream.close();
            },
          }), { headers: { "Content-Type": "text/event-stream" } }));
        };
      }, frames);
      await page.reload();
      await click(page.getByRole("button", { name: "Hỏi zen", exact: true }));
      const dialog = page.getByRole("dialog");
      await dialog.getByLabel("Câu hỏi", { exact: true }).fill("Gợi ý một con chuột còn hàng, kèm giá và mã sản phẩm.");
      await page.waitForTimeout(1900);
      await click(dialog.getByRole("button", { name: "Gửi câu hỏi" }));
      await expect(dialog).toContainText("Dưới đây là một mẫu chuột còn hàng.");
      await expect(dialog).toContainText("search_products");
      await expect(dialog.getByRole("link", { name: variant.sku })).toHaveAttribute("href", new RegExp(`/products/${variant.sku}`));
      await page.waitForTimeout(5000);
      await click(dialog.getByRole("button", { name: "Thêm vào giỏ" }));
      await expect(dialog.getByRole("status")).toContainText("Đã thêm vào giỏ hàng.");
      await page.waitForTimeout(3500);
      await click(dialog.getByRole("button", { name: "Đóng" }));
      await click(page.getByRole("link", { name: "Giỏ hàng", exact: true }));
      await expect(page).toHaveURL(/\/cart/);
      await expect(page.locator("main")).toContainText(product.name);
      await expect(page.getByRole("spinbutton")).toHaveValue("1");
      const cart = await carts.findOne({ _id: buyer });
      expect(cart?.lines.map(line => line.sku)).toEqual([variant.sku]);
      await page.waitForTimeout(4800);
    }, { catalogue: true });
  } finally {
    if (before) await carts.replaceOne({ _id: buyer }, before, { upsert: true });
    else await carts.deleteOne({ _id: buyer });
  }
});
