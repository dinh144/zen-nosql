import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { qaEnabled } from "../../lib/assistant/qa-contract";
import { current } from "../../lib/auth";
import { ArrowLeft } from "lucide-react";
import { ZenMark } from "../zen-mark";
import CatalogueQuestion from "./question";

export default async function Catalogue({ searchParams }: { searchParams: Promise<{ theme?: string }> }) {
  await connection();
  if (!qaEnabled()) notFound();
  const buyer = await current("buyer");
  const { theme } = await searchParams;
  const dark = theme === "dark";
  return (
    <main className={"app b live catalogue-workspace" + (dark ? " dark" : "")} lang="vi">
      <div className="catalogue-heading">
        <Link href="/" className="catalogue-back"><ArrowLeft /> Về Studio</Link>
        <div className="catalogue-title"><ZenMark /><h1>Hỏi về danh mục</h1></div>
        <p>Tra giá, mã sản phẩm và thông số từ danh mục zen.</p>
      </div>
      {buyer ? <CatalogueQuestion /> : <p>Đăng nhập bằng tài khoản người mua để hỏi danh mục.</p>}
    </main>
  );
}
