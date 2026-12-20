"use client";

import { useActionState, useState } from "react";
import { ValidatedForm } from "../seller/validated-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { RefreshCw as AnimatedRefresh } from "@/components/animate-ui/icons/refresh-cw";
import { useReducedMotion } from "motion/react";
import { Database, RefreshCw } from "lucide-react";
import { compare, inspect, race } from "./actions";
import { QuantizationBenchmark } from "./quantization";
import { categories, labels, type Category } from "../../lib/model";
import type { SemanticIndexStatus } from "../../lib/search";
import type { SemanticRun } from "../../lib/evidence";
import { localTime } from "../order-states";

export default function Evidence({ en }: { en: boolean }) {
  const reduceMotion = useReducedMotion();
  const locale = en ? "en-GB" : "vi-VN";
  const localized = new Intl.NumberFormat(locale);
  const number = (value?: number | null) => value == null ? "—" : localized.format(value);
  const scores = new Intl.NumberFormat(locale, { maximumSignificantDigits: 4 });
  const score = (value: number | null) => value === null ? "—" : scores.format(value);
  const pendingIcon = reduceMotion ? <RefreshCw size={16} aria-hidden="true" />
    : <AnimatedRefresh size={16} aria-hidden="true" animate animation="rotate" />;
  const t = (vi: string, english: string) => en ? english : vi;
  const indexLabel = (index: SemanticIndexStatus) => ({
    "not-configured": t("chưa cấu hình", "not configured"),
    "not-ready": t("chưa sẵn sàng để truy vấn", "not ready for queries"),
    unavailable: t("không xác minh được trạng thái", "readiness could not be verified"),
    ready: t("sẵn sàng để truy vấn", "ready for queries"),
  })[index];
  const semanticLabel = (state: SemanticRun) => ({
    "not-run": t("Không chạy tìm kiếm bằng Voyage.", "Voyage did not run."),
    fallback: t("Voyage không khả dụng. Đã thử lại không dùng Voyage.", "Voyage unavailable. Retried without Voyage."),
    contributed: t("Voyage có đóng góp vào kết quả hiển thị.", "Voyage contributed to the displayed results."),
    "no-contribution": t("Đã chạy Voyage nhưng không ghi nhận đóng góp vào kết quả hiển thị.", "Voyage ran but no contribution was reported for the displayed results."),
  })[state];
  const weights = (state: SemanticRun) => t("Trọng số", "Weights") + ` · ${t("Từ khóa", "Keyword")} 1 · Vertex 1`
    + (state === "contributed" || state === "no-contribution" ? ` · ${t("Ngữ nghĩa", "Semantic")} 1` : "");
  const indexStatus = (index: SemanticIndexStatus) => <p>
    <strong>{index === "ready" ? "Voyage" : t("Voyage không khả dụng", "Voyage unavailable")}</strong>
    {" · "}{t("Chỉ mục ngữ nghĩa", "Semantic index")} · {indexLabel(index)}
  </p>;
  const [result, run, pending] = useActionState(inspect, undefined);
  const [comparison, search, searching] = useActionState(compare, undefined);
  const [stock, compete, racing] = useActionState(race, undefined);
  const [category, setCategory] = useState<Category>("mouse");
  const mouse = t("than chì, cầm kiểu vuốt", "graphite claw grip");
  const lamp = t("màu cam, dạng vòm", "orange dome");
  const [label, setLabel] = useState(mouse);
  const noMatch = comparison && !comparison.fallback && comparison.keywords?.length === 0 &&
    comparison.hybrid?.length === 0 && comparison.scoreFusion?.length === 0;
  const fallback = t("Chưa có dữ liệu", "Unavailable");
  return (
    <section className="market-proof dir-g-panel" id="mongodb-evidence" aria-labelledby="mongodb-evidence-title" tabIndex={-1}>
      <div className="market-row">
        <h2 id="mongodb-evidence-title"><Database />{t("Kiểm chứng MongoDB", "MongoDB evidence")}</h2>
        <form action={run} onSubmit={event => { if (pending) event.preventDefault(); }}>
          <Button type="submit" className="dir-g-button" aria-disabled={pending}>
            {pending && pendingIcon}
            {pending ? t("Đang kiểm tra…", "Checking…") : result ? t("Chạy lại", "Run again") : t("Chạy kiểm tra", "Run check")}
          </Button>
        </form>
      </div>
      <p>{t("Hệ thống dùng véc-tơ đã lưu của đèn G4 để kiểm tra chỉ mục. Mã khác có thể đứng đầu. Sau đó, hệ thống thử giữ một món rồi hoàn tác giao dịch.",
        "This checks the search indexes using lamp G4’s stored vector. A different SKU can rank first. Then we reserve one unit and undo the reservation.")}</p>
      <div aria-live="polite">
        {result === null && <p>{t("Chưa kiểm tra được. Hãy thử lại.", "Check unavailable. Try again.")}</p>}
        {result && <>
        <p>{t("Quan sát lúc", "Observed at")} · {localTime(result.observedAt, en)}</p>
        <div className="market-readout">
          <div>
            <h3>{t("Tìm sản phẩm", "Product search")} · {result.sku}</h3>
            {indexStatus(result.index)}
            <p><strong>{t("Lần kiểm tra này", "This check")}:</strong> {semanticLabel(result.semantic)}</p>
            {result.retrieval ? <>
              <p>{t("Mã nguồn", "Source SKU")} · {result.sourceSku}</p>
              <p>{t("Mã đứng đầu", "Winning SKU")} · {result.retrieval.winningSku}</p>
              <p>{result.sourceSku === result.retrieval.winningSku
                ? t("Mã nguồn đứng đầu.", "The source SKU ranked first.")
                : t("Mã khác đứng đầu theo thứ hạng tìm kiếm.", "A different SKU ranked first for this query.")}</p>
              <strong>{result.retrieval.hybrid ? "$rankFusion" : t("Chỉ từ khóa", "Keyword only")}</strong>
              <p>{t("Hạng từ khóa", "Keyword rank")} · {result.retrieval.words ?? "—"}</p>
              <p>{t("Hạng véc-tơ", "Vector rank")} · {result.retrieval.visual ?? "—"}</p>
              {result.retrieval.hybrid && <p>{weights(result.semantic)}</p>}
              {result.semantic === "contributed" && <p>{t("Hạng ngữ nghĩa", "Semantic rank")} · {number(result.retrieval.semantic)}<br />
                {t("Điểm gốc ngữ nghĩa", "Raw semantic score")} · {score(result.retrieval.semanticScore)}</p>}
              {!result.retrieval.hybrid && <p>{t("Dùng tìm kiếm từ khóa thay cho tìm kiếm kết hợp.", "Fallback to keyword search.")}</p>}
            </> : <p>{t("Không có kết quả. Dùng G4 để thử kho.", "No result. Using G4 for the stock test.")}</p>}
          </div>
          <div className="market-rollback">
            <h3>{t("Thử giữ hàng", "Test reservation")} · {result.sku}</h3>
            {result.stock ? <>
              <strong>{t("Đã hoàn tác", "Rolled back")}</strong>
              <p>{t("Trước → trong giao dịch → sau hoàn tác", "Before → during → after rollback")}</p>
              <p>{t("Có thể bán", "Available")} · {number(result.stock.available)} → {number(result.stock.nextAvailable)} → {number(result.afterRollback?.available)}</p>
              <p>{t("Đang giữ", "Reserved")} · {number(result.stock.held)} → {number(result.stock.nextHeld)} → {number(result.afterRollback?.held)}</p>
              {result.afterRollback && (result.afterRollback.available !== result.stock.available || result.afterRollback.held !== result.stock.held) &&
                <p>{t("Kho đã thay đổi trong lúc kiểm tra.", "Stock changed during the check.")}</p>}
            </> : <p>{t("Không thể thử giữ hàng.", "Could not test the reservation.")}</p>}
          </div>
          <div className="market-plan">
            <h3>{t("Truy vấn đơn gần đây của cửa hàng", "Recent shop orders · explain")}</h3>
            {result.plan ? <>
              <strong>{result.plan.index ?? t("Không thấy chỉ mục", "No index reported")}</strong>
              <p>{t(`${number(result.plan.examined)} tài liệu đã đọc → ${number(result.plan.returned)} kết quả`,
                `${number(result.plan.examined)} documents examined → ${number(result.plan.returned)} results`)}</p>
            </> : <p>{fallback}</p>}
          </div>
          <div className="market-plan market-cursor-plan">
            <h3>{t("Truy vấn trang đơn cũ hơn của cửa hàng", "Older shop orders page · explain")}</h3>
            {result.cursorPlan ? <>
              <strong>{result.cursorPlan.index ?? t("Không thấy chỉ mục", "No index reported")}</strong>
              <p>{t(`${number(result.cursorPlan.returned)} kết quả · ${number(result.cursorPlan.keys)} khóa chỉ mục đã đọc · ${number(result.cursorPlan.examined)} tài liệu đã đọc`,
                `${number(result.cursorPlan.returned)} results · ${number(result.cursorPlan.keys)} index keys examined · ${number(result.cursorPlan.examined)} documents examined`)}</p>
              <p>{t("Bước sắp xếp riêng", "Blocking sort")} · {result.cursorPlan.blockingSort ? t("Có", "Yes") : t("Không", "No")}</p>
            </> : <p>{t("Chưa kiểm chứng được trang đơn cũ hơn.", "Could not check an older orders page.")}</p>}
          </div>
        </div></>}
      </div>
      <div className="market-row market-compare">
        <div>
          <h3>{t("Hai lượt đặt giữ, một món cuối cùng", "Two reservations, one unit")}</h3>
          <p>{t("Hai giao dịch cùng thử giữ món cuối cùng theo quy tắc đặt hàng. Hệ thống sẽ xóa mã sản phẩm thử sau khi kiểm tra.",
            "Two transactions try to reserve the last unit at once using the same stock check as checkout. We delete the test item afterwards.")}</p>
        </div>
        <form action={compete} onSubmit={event => { if (racing) event.preventDefault(); }}>
          <Button type="submit" className="dir-g-button" aria-disabled={racing}>
            {racing && pendingIcon}
            {racing ? t("Đang thử…", "Testing…") : t("Thử giữ đồng thời", "Run last-unit race")}
          </Button>
        </form>
      </div>
      <div className="market-race" aria-live="polite">
        {stock === null && <p>{t("Chưa xác nhận được kết quả hoặc việc xóa mã sản phẩm thử.", "Could not confirm the result or removal of the test item.")}</p>}
        {stock && !racing && <>
          <p><strong>{t(`Thành công ${number(stock.wins)} · Xung đột ${number(stock.conflicts)}`, `Successful ${number(stock.wins)} · Conflicts ${number(stock.conflicts)}`)}</strong></p>
          <p>{t("Có thể bán", "Available")} 1 → {number(stock.available)} · {t("Đang giữ", "Reserved")} 0 → {number(stock.held)}</p>
          <p>{t("Đã xóa mã thử", "Test SKU removed")} · {stock.sku}</p>
        </>}
      </div>
      <div className="market-row market-compare">
        <div>
          <h3>{t("So sánh thứ hạng", "Compare rankings")}</h3>
          <p>{t("Hai cách kết hợp dùng chung véc-tơ do Vertex tạo từ nhãn tìm kiếm. $scoreFusion chuẩn hóa điểm về khoảng 0–1.",
            "Both fusion methods share one Vertex vector from the search label. $scoreFusion scales scores to 0–1.")}</p>
        </div>
      </div>
      <ValidatedForm kind="comparison" lang={en ? "en" : "vi"} action={search} className="market-search" pending={searching}>
          <div className="market-examples">
            {t("Ví dụ", "Examples")}
            <Button type="button" variant="link" onClick={() => { setCategory("mouse"); setLabel(mouse); }}>
              {t("Chuột than chì", "Graphite mouse")}
            </Button>
            <Button type="button" variant="link" onClick={() => { setCategory("lamp"); setLabel(lamp); }}>
              {t("Đèn cam", "Orange lamp")}
            </Button>
          </div>
          <div>
            <label htmlFor="market-search-category">{t("Loại sản phẩm", "Product category")}</label>
            <Select name="category" value={category} onValueChange={value => { if (value) setCategory(value); }}>
              <SelectTrigger id="market-search-category"><SelectValue>{labels[category][en ? 1 : 0]}</SelectValue></SelectTrigger>
              <SelectContent>{categories.map(item => <SelectItem key={item} value={item} className="min-h-11">{labels[item][en ? 1 : 0]}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <label htmlFor="market-search-label">{t("Nhãn tìm kiếm", "Search label")}</label>
            <Input id="market-search-label" name="label" required maxLength={120} value={label} onChange={event => setLabel(event.target.value)} />
          </div>
          <Button type="submit" className="dir-g-button" aria-disabled={searching}>
            {searching && pendingIcon}
            {searching ? t("Đang so sánh…", "Comparing…") : t("So sánh trực tiếp", "Compare live")}
          </Button>
      </ValidatedForm>
      <div aria-live="polite">
        {comparison === null && <p>{fallback}</p>}
        {comparison && !searching && <>
          <p><strong>“{en ? comparison.query : `${comparison.label} · ${labels[comparison.category][0]}`}”</strong> · {localTime(comparison.observedAt, en)}</p>
          {noMatch ? <><p>{semanticLabel("not-run")}</p><p className="market-caution">{t("Không tìm thấy sản phẩm nào khớp với từ bạn nhập trong loại đã chọn. Hãy thử từ khác.",
            "No products matched your terms in this category. Try different words.")}</p></> : <>
          {indexStatus(comparison.index)}
          {!!(comparison.keywords?.length || comparison.hybrid?.length || comparison.scoreFusion?.length) &&
            <p className="market-caution">{t("Kết quả có thể chỉ khớp loại sản phẩm. Thứ hạng không xác nhận các đặc điểm bạn nhập.",
              "Results may match the category alone. Ranking does not verify the attributes you entered.")}</p>}
          {comparison.fallback && <p>{comparison.keywords?.length
            ? t("Không có kết quả kết hợp. Dùng kết quả từ khóa.", "Fusion fallback. Using keyword results.")
            : t("Chưa nhận được kết quả từ khóa hoặc kết hợp.", "No keyword or fusion results were returned.")}</p>}
          <div className="market-rankings">
            {(["keywords", "hybrid", "scoreFusion"] as const).map(method => {
              const hits = comparison[method];
              const semantic = method === "hybrid" ? comparison.rankSemantic : comparison.scoreSemantic;
              return <div key={method}>
                <h4>{method === "keywords" ? t("Chỉ từ khóa", "Keyword only") : method === "hybrid" ? "$rankFusion" : "$scoreFusion"}</h4>
                {method !== "keywords" && <>
                  {hits?.length ? <p>{weights(semantic)}</p> : null}
                  <p><strong>{t("Lần chạy này", "This run")}:</strong> {semanticLabel(semantic)}</p>
                </>}
                {!hits ? <p>{method === "keywords" ? fallback : t("Chưa tạo được véc-tơ hoặc chưa chạy được tìm kiếm kết hợp.",
                  "Could not create the vector or combine the search results.")}</p>
                  : !hits.length ? <p>{t("Không có kết quả", "No results")}</p>
                  : <ol>{hits.map(hit => <li key={hit.sku}>
                    <span><b>{hit.sku}</b> · {hit.name}</span>
                    {method === "hybrid" && <small>{t("Từ khóa", "Keyword")} {hit.words ?? "—"} · {t("Véc-tơ", "Vector")} {hit.visual ?? "—"}</small>}
                    {method === "scoreFusion" && <small>{t("Điểm gốc", "Raw scores")}: {t("Từ khóa", "Keyword")} {score(hit.wordsScore)} · {t("Véc-tơ", "Vector")} {score(hit.visualScore)}</small>}
                    {(semantic === "contributed" || semantic === "no-contribution") && method !== "keywords" && <small>
                      {method === "hybrid" && <>{t("Hạng ngữ nghĩa", "Semantic rank")} {number(hit.semantic)} · </>}
                      {t("Điểm gốc ngữ nghĩa", "Raw semantic score")} {score(hit.semanticScore)}
                    </small>}
                  </li>)}</ol>}
              </div>;
            })}
          </div>
          {!comparison.fallback && <p>{t("Trong $rankFusion, các kết quả cùng điểm có cùng hạng. Dấu — nghĩa là cách tìm đó không trả về hạng hoặc điểm cho sản phẩm.",
            "In $rankFusion, tied scores share a rank. A dash means that search method did not report a rank or score for the product.")}</p>}
          </>}
        </>}
      </div>
      <QuantizationBenchmark lang={en ? "en" : "vi"} />
    </section>
  );
}
