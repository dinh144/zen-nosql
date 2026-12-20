import { pageTitle } from "../page-title";
import Link from "next/link";
import { ArrowUpRight, Images } from "lucide-react";
import { labels } from "../../lib/model";
import { recentScenes } from "../../lib/scene-library";
import { preferences, requireRole, type Preferences } from "../navigation";
import { BuyerPage, StudioLink } from "../purchase";
import { localTime } from "../order-states";
import "./scenes.css";

export async function generateMetadata({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  return pageTitle(await searchParams, "Ảnh của tôi", "My desk photos");
}

export default async function Scenes({ searchParams }: { searchParams: Promise<Preferences> }) {
  const params = await searchParams;
  const buyer = await requireRole("buyer", params);
  const query = preferences(params);
  const en = query.lang === "en";
  const t = (vi: string, english: string) => en ? english : vi;
  const rows = await recentScenes(buyer._id).toArray();
  return (
    <BuyerPage params={query} path="/scenes" title={t("Ảnh của tôi", "My photos")}>
      <div className="purchase-row scene-guide">
        <p>{rows.length
          ? t("Mở lại ảnh để kiểm tra nhãn. Giá và gợi ý sẽ được cập nhật khi bạn chọn Lưu và phối.",
              "Open a photo to review its labels. Select “Save and match” to update prices and suggestions.")
          : t("Bạn chưa có ảnh nào. Mở Studio để tải ảnh bàn làm việc hoặc thử ảnh mẫu.",
              "No photos yet. Upload a photo of your desk or try the sample in Studio.")}</p>
        {rows.length ? <StudioLink params={query} /> : <Link className="purchase-link" href={{ pathname: "/", query }}>
          {t("Mở Studio để tải ảnh", "Open Studio to upload a photo")}
        </Link>}
      </div>
      <div className="scene-cards">
        {rows.map((row, position) => (
          <Link key={row._id} prefetch={false} className="dir-g-panel scene-card"
            href={{ pathname: "/", query: { ...query, scene: row._id } }}>
            <div className="scene-preview">
              <Images aria-hidden="true" />
              <img src={"/photos/" + row._id} alt={t("Ảnh bàn làm việc", "Desk photo")} loading={position === 0 ? "eager" : "lazy"} />
            </div>
            <div className="scene-info">
              <small>{localTime(row.created, en)}</small>
              <h2>{t("Góc bàn · " + row.slots.length + " món",
                "Desk · " + row.slots.length + (row.slots.length === 1 ? " item" : " items"))}</h2>
              {row.slots.length > 0 && <ul>
                {row.slots.map(({ category }, index) => <li key={index}>{labels[category][en ? 1 : 0]}</li>)}
              </ul>}
              <span className="dir-g-button">{t("Kiểm tra nhãn", "Review labels")} <ArrowUpRight /></span>
            </div>
          </Link>
        ))}
      </div>
      <p className="purchase-note">{t(
        "MongoDB · Chỉ mục người mua và ngày tải giúp tìm 10 ảnh gần nhất. Chỉ bạn xem được ảnh của mình.",
        "MongoDB · An index on buyer and upload date finds your ten most recent photos. Your photos are private.")}</p>
    </BuyerPage>
  );
}
