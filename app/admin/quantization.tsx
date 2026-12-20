import benchmark from "../../docs/quantization-bench.json";

export function QuantizationBenchmark({ lang }: { lang: "vi" | "en" }) {
  const text = (vi: string, en: string) => lang === "vi" ? vi : en;
  const locale = text("vi-VN", "en-GB");
  const decimal = new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const integer = new Intl.NumberFormat(locale);
  const title = text("Đo kiểm lượng tử hóa véc-tơ", "Vector quantization benchmark");

  return (
    <section className="market-compare" aria-labelledby="quantization-benchmark-title">
      <h3 id="quantization-benchmark-title">{title}</h3>
      <p>
        {text("Đo trên máy cục bộ ngày", "Measured locally on")} <time dateTime="2026-12-20">{text("20 tháng 12 năm 2026", "20 December 2026")}</time>
        {text(` với ${benchmark.queryCount} truy vấn. Đây không phải số liệu của hệ thống đang chạy.`,
          ` with ${benchmark.queryCount} queries. These are not live deployment metrics.`)}
      </p>
      <table className="w-full text-sm" aria-labelledby="quantization-benchmark-title">
        <thead>
          <tr className="border-b">
            <th scope="col" className="p-2 text-left">{text("Chỉ số", "Metric")}</th>
            {benchmark.indexes.map(index => (
              <th key={index.name} scope="col" className="p-2 text-right">
                {index.quantization === "scalar" ? text("Vô hướng", "Scalar") : text("Số thực", "Float")}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          <tr className="border-b">
            <th scope="row" className="p-2 text-left font-medium">{text("Độ bao phủ ở 10 kết quả đầu", "Recall@10")}</th>
            {benchmark.indexes.map(index => <td key={index.name} className="p-2 text-right">{decimal.format(index.recallAt10)}</td>)}
          </tr>
          <tr className="border-b">
            <th scope="row" className="p-2 text-left font-medium">{text("Độ trễ p95 (ms)", "p95 latency (ms)")}</th>
            {benchmark.indexes.map(index => <td key={index.name} className="p-2 text-right">{decimal.format(index.latencyMs.p95)}</td>)}
          </tr>
          <tr>
            <th scope="row" className="p-2 text-left font-medium">{text("Dung lượng đĩa đã cấp phát (byte)", "Allocated disk size (bytes)")}</th>
            {benchmark.indexes.map(index => <td key={index.name} className="p-2 text-right">{integer.format(index.size.bytes)}</td>)}
          </tr>
        </tbody>
      </table>
    </section>
  );
}
