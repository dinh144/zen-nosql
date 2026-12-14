"use client";

import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { CalendarDays } from "lucide-react";
import { useRef } from "react";

const display = (iso: string) => iso.split("-").reverse().join("/");

export default function WeekEnd({ end, today, en }: { end: string; today: string; en: boolean }) {
  const text = useRef<HTMLInputElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const format = en ? "DD/MM/YYYY" : "ngày/tháng/năm";
  return (
    <InputGroup className="market-date">
      <InputGroupInput id="week-end" ref={text} name="endText" type="text" defaultValue={display(end)} required
        placeholder="dd/mm/yyyy" aria-description={format} maxLength={10}
        onChange={({ currentTarget }) => {
          const calendar = picker.current!;
          calendar.value = currentTarget.value.split("/").reverse().join("-");
          currentTarget.setCustomValidity(calendar.value && calendar.validity.valid ? "" : en
            ? "Enter a valid date up to today (DD/MM/YYYY)."
            : "Nhập ngày hợp lệ không sau hôm nay (ngày/tháng/năm).");
        }} />
      <InputGroupAddon align="inline-end">
        <CalendarDays size={18} aria-hidden="true" />
        <input ref={picker} type="date" name="end" defaultValue={end} max={today} required
          aria-label={en ? "Choose date" : "Chọn ngày"} onClick={event => event.stopPropagation()}
          onChange={({ currentTarget }) => {
            text.current!.value = display(currentTarget.value);
            text.current!.setCustomValidity("");
          }} />
      </InputGroupAddon>
    </InputGroup>
  );
}
