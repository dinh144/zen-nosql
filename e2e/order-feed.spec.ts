import { AxeBuilder } from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { createHash, randomUUID } from "node:crypto";
import { client, orders, users } from "../lib/db.ts";
import type { Line } from "../lib/model.ts";

test.afterAll(() => client.close());

test("mounted live feeds limit seller updates to that shop and reject buyers", async ({ browser, baseURL }) => {
  const sessions = (["seller", "admin", "buyer"] as const).map(role => {
    const id = randomUUID();
    const token = randomUUID();
    return { token, account: { _id: id, email: id + "@example.test", role,
      session: createHash("sha256").update(token).digest("hex"), expires: new Date(Date.now() + 300_000),
    } };
  });
  const [seller, admin, buyer] = sessions;
  const shopId = seller.account._id;
  const buyerId = buyer.account._id;
  const own: Line = { seller: shopId, sku: "Lamp-01", name: "Local lamp", qty: 1, price: 1000, category: "lamp", image: "/item-0.webp" };
  const foreign: Line = { ...own, seller: randomUUID(), sku: "Lamp-02", name: "Foreign lamp" };
  const unrelated = randomUUID();
  const mixed = randomUUID();
  const contexts = await Promise.all(sessions.map(async ({ token }) => {
    const context = await browser.newContext();
    await context.addCookies([{ name: "zen", value: token, url: baseURL! }]);
    return context;
  }));
  try {
    await users.insertMany(sessions.map(({ account }) => account));
    const [shopPage, adminPage] = await Promise.all(contexts.slice(0, 2).map(context => context.newPage()));
    await Promise.all([
      shopPage.goto(baseURL + "/seller/orders?lang=en&theme=dark"),
      adminPage.goto(baseURL + "/admin?lang=en&theme=dark"),
    ]);
    const shopFeed = shopPage.getByRole("region", { name: "Live order updates" });
    const adminFeed = adminPage.getByRole("region", { name: "Live order updates" });
    for (const feed of [shopFeed, adminFeed]) {
      await expect(feed.getByRole("status")).toHaveText("Listening for order updates");
    }
    const endpoint = baseURL + "/api/orders/feed";
    expect((await contexts[2].request.get(endpoint)).status()).toBe(401);

    const attributes = { buyer: buyerId, state: "held" as const, created: new Date() };
    await orders.insertOne({ ...attributes, _id: unrelated, lines: [foreign], total: 1000 });
    await orders.insertOne({ ...attributes, _id: mixed, lines: [own, foreign], total: 2000 });
    await expect(shopFeed.getByRole("listitem")).toHaveCount(1);
    await expect(shopFeed).toContainText("Local lamp");
    await expect(shopFeed).not.toContainText("Foreign lamp");
    await expect(adminFeed.getByRole("listitem")).toHaveCount(2);
    const adminMixed = adminFeed.getByRole("listitem").filter({ hasText: "#" + mixed.slice(0, 8) });
    await expect(adminMixed).toContainText("Local lamp");
    await expect(adminMixed).toContainText("Foreign lamp");

    await orders.updateOne({ _id: mixed }, { $set: { state: "paid" } });
    for (const feed of [shopFeed, adminFeed]) {
      await expect(feed.getByRole("listitem").filter({ hasText: "#" + mixed.slice(0, 8) })).toContainText("Paid");
      await expect(feed).not.toContainText(buyerId);
    }
    await expect(shopFeed.getByRole("listitem")).toHaveCount(1);
    for (const [page, feed] of [[shopPage, shopFeed], [adminPage, adminFeed]] as const) {
      const heading = await feed.getAttribute("aria-labelledby");
      const selector = `section[aria-labelledby="${heading}"]`;
      const scan = () => new AxeBuilder({ page }).include(selector).analyze();
      expect((await scan()).violations.map(v => v.id)).toEqual([]);
      await page.emulateMedia({ forcedColors: "active", colorScheme: "light" });
      const { violations } = await scan();
      expect(violations.map(v => [v.id, v.nodes.map(node => node.target)])).toEqual([]);
    }
  } finally {
    await Promise.all(contexts.map(context => context.close()));
    await orders.deleteMany({ _id: { $in: [unrelated, mixed] } });
    await users.deleteMany({ _id: { $in: sessions.map(({ account }) => account._id) } });
  }
});
