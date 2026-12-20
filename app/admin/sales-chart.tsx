"use client";

import { Bar, ComposedChart, LabelList, Line, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartLegend, ChartLegendContent } from "@/components/ui/chart";
import { KPIValue } from "@/components/dashboardblocks/kpi";
import { formatNumber } from "@/lib/dashboardblocks/format";
import { priceFormatter } from "../catalogue/display";

export function ReportValue({ value, en, money = false }: { value: number; en: boolean; money?: boolean }) {
  return <KPIValue value={value} format={money ? priceFormatter(en) : value => formatNumber(value, { locale: en ? "en-GB" : "vi-VN" })} />;
}

export function SalesChart({ days, en }: { days: { date: string; count: number; movingAverage: number; cumulative: number }[]; en: boolean }) {
  const data = days.map(({ date, count, movingAverage, cumulative }) => ({
    day: date.slice(8) + "/" + date.slice(5, 7), count, movingAverage, cumulative,
  }));
  const number = new Intl.NumberFormat(en ? "en-GB" : "vi-VN");
  return (
    <div aria-hidden="true">
      <ChartContainer className="market-sales-chart" config={{
        count: { color: "var(--g-accent)", label: en ? "Paid orders" : "Đơn đã thanh toán" },
        movingAverage: { color: "var(--chart-2)", label: en ? "7-day average" : "Trung bình 7 ngày" },
        cumulative: { color: "var(--chart-3)", label: en ? "Week to date" : "Lũy kế trong tuần" },
      }}>
        <ComposedChart data={data} margin={{ top: 24, right: 0, bottom: 0, left: 0 }} accessibilityLayer={false}>
          <YAxis hide domain={[0, Math.max(1, ...data.map(day => Math.max(day.cumulative, day.movingAverage)))]} />
          <XAxis dataKey="day" interval={0} axisLine={false} tickLine={false} tick={{ fill: "var(--g-muted)", fontSize: 12 }} />
          <Bar dataKey="count" fill="var(--color-count)" radius={[5, 5, 0, 0]} isAnimationActive={false}>
            <LabelList dataKey="count" position="top" formatter={value => number.format(Number(value))}
              fill="var(--g-ink)" fontSize={12} />
          </Bar>
          <Line dataKey="movingAverage" stroke="var(--color-movingAverage)" strokeWidth={2} strokeDasharray="4 3" dot={false} isAnimationActive={false} />
          <Line dataKey="cumulative" stroke="var(--color-cumulative)" strokeWidth={2} dot={false} isAnimationActive={false} />
          <ChartLegend content={<ChartLegendContent className="flex-wrap gap-x-3 gap-y-1 pt-1 text-[13px]" />} />
        </ComposedChart>
      </ChartContainer>
    </div>
  );
}
