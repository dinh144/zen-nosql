"use client";

import { Slider } from "@astryxdesign/core/Slider";
import { Theme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral/built";
import "@astryxdesign/core/astryx.css";
import "@astryxdesign/theme-neutral/theme.css";
import { DesignLab, type BudgetControl } from "../dir-c/design-lab";
import "../dir-c/directions.css";

const Budget: BudgetControl = ({ value, change }) => (
  <Slider label="Ngân sách" min={1000000} max={5000000} step={50000} value={value} onChange={change}
    formatValue={amount => amount.toLocaleString("vi-VN") + " ₫"} valueDisplay="text" />
);

export function AstryxDirection({ dark, catalogue }: { dark: boolean; catalogue: boolean }) {
  return <Theme theme={neutralTheme} mode={dark ? "dark" : "light"}>
    <DesignLab direction="a" dark={dark} catalogue={catalogue} Budget={Budget} />
  </Theme>;
}
