"use client";

import { Bar, BarChart, LabelList, XAxis, YAxis } from "recharts";
import { ChartContainer } from "@/components/ui/chart";
import { KPIValue } from "@/components/dashboardblocks/kpi";
import { formatNumber } from "@/lib/dashboardblocks/format";
import { priceFormatter } from "../catalogue/display";

export function ReportValue({ value, en, money = false }: { value: number; en: boolean; money?: boolean }) {
  return <KPIValue value={value} format={money ? priceFormatter(en) : value => formatNumber(value, { locale: en ? "en-GB" : "vi-VN" })} />;
}

export function SalesChart({ days, en }: { days: { date: string; count: number }[]; en: boolean }) {
  const data = days.map(({ date, count }) => ({ day: date.slice(8) + "/" + date.slice(5, 7), count }));
  const number = new Intl.NumberFormat(en ? "en-GB" : "vi-VN");
  return (
    <div aria-hidden="true">
      <ChartContainer className="market-sales-chart" config={{
        count: { color: "var(--g-accent)" },
      }}>
        <BarChart data={data} margin={{ top: 24, right: 0, bottom: 0, left: 0 }} accessibilityLayer={false}>
          <YAxis hide domain={[0, Math.max(1, ...data.map(day => day.count))]} />
          <XAxis dataKey="day" interval={0} axisLine={false} tickLine={false} tick={{ fill: "var(--g-muted)", fontSize: 11 }} />
          <Bar dataKey="count" fill="var(--color-count)" radius={[5, 5, 0, 0]} isAnimationActive={false}>
            <LabelList dataKey="count" position="top" formatter={value => number.format(Number(value))}
              fill="var(--g-ink)" fontSize={11} />
          </Bar>
        </BarChart>
      </ChartContainer>
    </div>
  );
}
