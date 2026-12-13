import { notFound } from "next/navigation";
import { connection } from "next/server";
import { qaEnabled } from "../../lib/assistant/qa-contract";
import { current } from "../../lib/auth";
import DirGFrame from "../dir-g/dir-g-frame";
import CatalogueQuestion from "./question";

export default async function Catalogue({ searchParams }: { searchParams: Promise<{ theme?: string }> }) {
  await connection();
  if (!qaEnabled()) notFound();
  const buyer = await current("buyer");
  const { theme } = await searchParams;
  const dark = theme === "dark";
  return (
    <DirGFrame dark={dark} catalogue live>
      <div className="dir-g-shell">
        <div className="dir-g-page-title">
          <h1>Hỏi về danh mục</h1>
          <p>Tra giá, mã sản phẩm và thông số từ danh mục zen.</p>
        </div>
        {buyer ? <CatalogueQuestion /> :
          <p className="dir-g-panel dir-g-question">Đăng nhập bằng tài khoản người mua để hỏi danh mục.</p>}
      </div>
    </DirGFrame>
  );
}
