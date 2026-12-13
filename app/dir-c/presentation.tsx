"use client";

import { Slider } from "@base-ui/react/slider";
import { DesignLab, type BudgetControl } from "./design-lab";
import "./directions.css";

const Budget: BudgetControl = ({ value, change }) => (
  <Slider.Root value={value} min={1000000} max={5000000} step={50000} onValueChange={change}>
    <Slider.Label>Ngân sách</Slider.Label>
    <Slider.Control className="directions-slider">
      <Slider.Track><Slider.Indicator /><Slider.Thumb aria-valuetext={value.toLocaleString("vi-VN") + " đồng"} /></Slider.Track>
    </Slider.Control>
  </Slider.Root>
);

export function EditorialDirection({ dark, catalogue }: { dark: boolean; catalogue: boolean }) {
  return <DesignLab direction="c" dark={dark} catalogue={catalogue} Budget={Budget} />;
}
