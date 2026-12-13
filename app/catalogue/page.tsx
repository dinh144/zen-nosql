import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { qaEnabled } from "../../lib/assistant/qa-contract";
import { current } from "../../lib/auth";
import CatalogueQuestion from "./question";

export default async function Catalogue() {
  await connection();
  if (!qaEnabled()) notFound();
  const buyer = await current("buyer");
  return (
    <main className="live" lang="vi">
      <Link href="/">Về Studio</Link>
      <h1>Hỏi về danh mục</h1>
      {buyer ? <CatalogueQuestion /> : <p>Đăng nhập bằng tài khoản người mua để hỏi danh mục.</p>}
    </main>
  );
}
