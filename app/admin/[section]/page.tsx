import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronDown, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Pagination } from "@/components/ui/pagination";
import { allShops, listOrders, listProducts, listShops, listUsers, managePageSize, manageSections, orderStates } from "../../../lib/admin-manage";
import { labels } from "../../../lib/model";
import { formatCount, priceFormatter } from "../../catalogue/display";
import { preferences, requireRole } from "../../navigation";
import { pageTitle } from "../../page-title";
import { RoleShell } from "../../seller/role-shell";
import { Edit } from "../../seller/inventory/edit";
import { AddProduct, ManageProduct } from "../../seller/inventory/product-forms";
import { styleGroups } from "../../seller/inventory/style-groups";
import { Scene } from "../../theme";
import { ManageForm } from "./manage-form";
import "../../dir-g.css";
import "../../seller/shop.css";
import "../../seller/inventory/inventory.css";

type Props = { params: Promise<{ section: string }>; searchParams: Promise<{ lang?: string; theme?: string; q?: string; filter?: string; page?: string }> };
const titles = { users: ["Người dùng", "Users"], products: ["Sản phẩm", "Products"], orders: ["Đơn hàng", "Orders"], shops: ["Cửa hàng", "Shops"] } as const;
const roles = { buyer: ["Người mua", "Buyer"], seller: ["Người bán", "Seller"], admin: ["Quản trị", "Admin"] } as const;
const states = { held: ["Đang giữ hàng", "Held"], paid: ["Đã thanh toán", "Paid"], shipped: ["Đã giao", "Shipped"], cancelled: ["Đã hủy", "Cancelled"], expired: ["Hết hạn giữ", "Expired"] } as const;

export async function generateMetadata({ params, searchParams }: Props) {
  const { section } = await params;
  const title = titles[manageSections.find((name) => name === section) ?? "users"];
  return pageTitle(await searchParams, title[0], title[1]);
}

export default async function Manage({ params, searchParams }: Props) {
  const search = await searchParams;
  await requireRole("admin", search);
  const { section: name } = await params;
  const section = manageSections.find((value) => value === name);
  if (!section) notFound();
  const { lang, theme } = preferences(search);
  const en = lang === "en";
  const n = en ? 1 : 0;
  const t = (vi: string, english: string) => en ? english : vi;
  const money = priceFormatter(en);
  const query = { lang, theme };
  const q = typeof search.q === "string" ? search.q : "";
  const filter = typeof search.filter === "string" ? search.filter : "";
  const at = /^[1-9]\d{0,2}$/.test(String(search.page)) ? Number(search.page) - 1 : 0;
  const path = "/admin/" + section;
  const kept = { ...(q && { q }), ...(filter && { filter }) };
  const shops = section === "products" ? await allShops() : [];
  const shopNames = new Map(shops.map((shop) => [shop._id, shop.name]));
  const options: [string, string][] = section === "users" ? Object.entries(roles).map(([key, label]) => [key, label[n]])
    : section === "orders" ? orderStates.map((state) => [state, states[state][n]])
    : shops.map((shop) => [shop._id, shop.name]);
  const hints = { users: t("Email hoặc mã người dùng", "Email or user ID"), products: t("Mã hoặc tên sản phẩm", "SKU or product name"),
    orders: t("Mã đơn hoặc mã người mua", "Order or buyer ID"), shops: t("Tên cửa hàng", "Shop name") };

  let total = 0;
  let rows: { id: string; title: string; note: string; side: string; end: string; body: React.ReactNode }[];
  if (section === "users") {
    const data = await listUsers(q, at, filter);
    total = data.total;
    rows = data.rows.map((user) => ({
      id: user._id, title: user.email, note: user._id, side: roles[user.role][n],
      end: user.expires && user.expires > new Date() ? t("Đang đăng nhập", "Signed in") : "",
      body: user.role === "admin" ? <p className="shop-row">{t("Tài khoản quản trị không sửa hoặc xóa được ở đây.", "Admin accounts can’t be changed or deleted here.")}</p> : <>
        <ManageForm action="set-role" id={user._id} en={en} label={t("Lưu vai trò", "Save role")}>
          <label>{t("Vai trò", "Role")}<NativeSelect key={user.role} name="role" defaultValue={user.role}>
            {(["buyer", "seller"] as const).map((role) => <NativeSelectOption key={role} value={role}>{roles[role][n]}</NativeSelectOption>)}
          </NativeSelect></label>
        </ManageForm>
        <ManageForm action="end-session" id={user._id} en={en} label={t("Buộc đăng xuất", "Sign out everywhere")} />
        <ManageForm action="delete-user" id={user._id} en={en} label={t("Xóa người dùng", "Delete user")}
          confirm={t("Xóa hẳn tài khoản này", "Permanently delete this account")} />
      </>,
    }));
  } else if (section === "products") {
    const data = await listProducts(q, at, filter);
    total = data.total;
    rows = data.rows.map((product) => ({
      id: product._id, title: product.name, note: labels[product.category][n] + " · " + product.variants.map((v) => v.sku).join(", "),
      side: shopNames.get(product.seller) ?? product.seller, end: money(Math.min(...product.variants.map((v) => v.price))),
      body: <>
        {product.variants.map(({ sku, price }) => {
          const stock = data.stock.get(sku);
          return <div className="shop-row" key={sku}><strong>{sku}<small>{money(price)}</small></strong>
            {stock ? <><span className="stock-held">{t("Đang giữ", "Reserved")} · {formatCount(stock.held, en)}</span><Edit stock={stock} english={en} /></>
              : <p>{t("Chưa có dữ liệu kho.", "Stock data unavailable.")}</p>}</div>;
        })}
        <ManageProduct id={product._id} name={product.name} english={en} variants={product.variants} />
      </>,
    }));
  } else if (section === "orders") {
    const data = await listOrders(q, at, filter);
    total = data.total;
    const when = new Intl.DateTimeFormat(en ? "en-GB" : "vi-VN", { dateStyle: "short", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" });
    rows = data.rows.map((order) => ({
      id: order._id, title: "#" + order._id.slice(0, 8), note: order.buyer + " · " + when.format(order.created),
      side: states[order.state][n], end: money(order.total),
      body: <>
        {order.lines.map((line) => <div className="shop-row" key={line.sku}><strong>{line.name}<small>{line.sku}</small></strong>
          <span>{line.qty} × {money(line.price)}</span></div>)}
        {order.state === "paid" && <ManageForm action="ship-order" id={order._id} en={en} label={t("Xác nhận đã giao", "Mark as shipped")} />}
        {order.state === "held" && !order.stripeStarted && <ManageForm action="pay-order" id={order._id} en={en}
          label={t("Xác nhận đã thu tiền mặt", "Confirm cash received")} />}
        {order.state === "held" && !order.stripeStarted && <ManageForm action="cancel-order" id={order._id} en={en} label={t("Hủy đơn", "Cancel order")}
          confirm={t("Hủy đơn và trả hàng về kho", "Cancel this order and return its stock")} />}
      </>,
    }));
  } else {
    const data = await listShops(q, at);
    total = data.total;
    rows = data.rows.map((shop) => ({
      id: shop._id, title: shop.name, note: shop._id, side: formatCount(data.counts.get(shop._id) ?? 0, en) + " " + t("sản phẩm", "products"), end: "",
      body: <>
        <ManageForm action="rename-shop" id={shop._id} en={en} label={t("Lưu tên", "Save name")}>
          <label>{t("Tên cửa hàng", "Shop name")}<Input key={shop.name} name="name" required maxLength={60} defaultValue={shop.name} /></label>
        </ManageForm>
        <p className="shop-row"><Link className="shop-link" href={{ pathname: "/admin/products", query: { ...query, filter: shop._id } }}>
          {t("Xem sản phẩm của cửa hàng", "View this shop’s products")}</Link></p>
      </>,
    }));
  }
  const pages = Math.max(1, Math.ceil(total / managePageSize));
  return (
    <Scene className="dir-g shop" lang={lang}>
      <RoleShell role="admin" path={path} query={query} filters={{ ...kept, ...(at ? { page: String(at + 1) } : {}) }}>
        <div className="shop-wrap">
          <div className="shop-heading"><p>{t("Quản lý", "Manage")}</p><h1>{titles[section][n]}</h1></div>
          <div className="shop-bar stock-bar">
            <strong>{formatCount(total, en)} {t("kết quả", total === 1 ? "result" : "results")}</strong>
            <form className="shop-search" role="search" action={path}>
              <input type="hidden" name="lang" value={lang} /><input type="hidden" name="theme" value={theme} />
              <Input key={q} name="q" maxLength={128} defaultValue={q} aria-label={hints[section]} placeholder={hints[section]} />
              {section !== "shops" && <NativeSelect key={filter} name="filter" defaultValue={filter} className="manage-filter" aria-label={t("Lọc", "Filter")}>
                <NativeSelectOption value="">{t("Tất cả", "All")}</NativeSelectOption>
                {options.map(([value, label]) => <NativeSelectOption key={value} value={value}>{label}</NativeSelectOption>)}
              </NativeSelect>}
              <Button type="submit" className="shop-action"><Search />{t("Tìm", "Search")}</Button>
            </form>
          </div>
          {section === "users" && <details className="product-add"><summary>{t("Thêm người dùng", "Add user")}</summary>
            <ManageForm action="create-user" en={en} label={t("Tạo tài khoản", "Create account")}>
              <label>Email<Input name="email" type="email" required maxLength={254} autoComplete="off" /></label>
              <label>{t("Mật khẩu (từ 10 ký tự)", "Password (10+ characters)")}<Input name="password" type="password" required minLength={10} maxLength={128} autoComplete="new-password" /></label>
              <label>{t("Vai trò", "Role")}<NativeSelect name="role">
                {(["buyer", "seller"] as const).map((role) => <NativeSelectOption key={role} value={role}>{roles[role][n]}</NativeSelectOption>)}
              </NativeSelect></label>
            </ManageForm></details>}
          {section === "products" && <AddProduct query={query} groups={styleGroups(lang)} shops={shops} path={path} />}
          <h2 className="sr-only">{t("Danh sách", "List")}</h2>
          <div className="shop-list stock-list manage-list">
            {!rows.length && <p className="shop-row">{t("Không tìm thấy kết quả.", "No results found.")}</p>}
            {rows.map((row) => <details data-slot="accordion-item" key={row.id}>
              <summary className="shop-trigger"><span><strong>{row.title}</strong><small>{row.note}</small></span>
                <span>{row.side}</span><strong>{row.end}</strong><ChevronDown className="shop-disclosure-icon" aria-hidden="true" /></summary>
              <div className="shop-details">{row.body}</div>
            </details>)}
          </div>
          <Pagination className="shop-pages" aria-label={t("Phân trang", "Pages")}>
            {at > 0 && <Link className="shop-link" href={{ pathname: path, query: { ...query, ...kept, page: at } }}>{t("Trang trước", "Previous")}</Link>}
            <span>{formatCount(at + 1, en)} / {formatCount(pages, en)}</span>
            {at + 1 < Math.min(pages, 999) && <Link className="shop-link" href={{ pathname: path, query: { ...query, ...kept, page: at + 2 } }}>{t("Trang sau", "Next")}</Link>}
          </Pagination>
        </div>
      </RoleShell>
    </Scene>
  );
}
