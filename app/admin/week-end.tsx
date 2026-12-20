"use client";

import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DayButton } from "react-day-picker";
import { enGB, vi } from "react-day-picker/locale";
import { formatISO, parseISO } from "date-fns";
import { adminWeekInput } from "../../lib/forms/queries";
import { CalendarDays } from "lucide-react";
import { useRef, useState } from "react";

const display = (iso: string) => iso.split("-").reverse().join("/");

export default function WeekEnd({ end, today, en }: { end: string; today: string; en: boolean }) {
  const text = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(display(end));
  const iso = value.split("/").reverse().join("-");
  const schema = adminWeekInput(today, en ? "en" : "vi").shape.end;
  const selected = schema.safeParse(iso).success ? parseISO(iso) : undefined;
  const lastDay = parseISO(today);
  const format = en ? "DD/MM/YYYY" : "ngày/tháng/năm";
  const title = en ? "Choose date" : "Chọn ngày";
  return (
    <InputGroup className="market-date">
      <input type="hidden" name="end" value={iso} />
      <InputGroupInput id="week-end" ref={text} name="endText" type="text" value={value} required
        placeholder={format} aria-description={format} maxLength={10}
        onChange={({ currentTarget }) => {
          setValue(currentTarget.value);
          const result = schema.safeParse(currentTarget.value.split("/").reverse().join("-"));
          currentTarget.setCustomValidity(result.success ? "" : result.error.issues[0].message);
        }} />
      <InputGroupAddon align="inline-end">
        <Popover open={open} onOpenChange={setOpen}>
          <PopoverTrigger type="button" aria-label={title} className="grid size-11 place-items-center rounded-lg text-foreground hover:bg-selected">
            <CalendarDays size={18} aria-hidden="true" />
          </PopoverTrigger>
          <PopoverContent initialFocus={false} align="end" className="w-auto p-1" aria-label={title}>
            <Calendar mode="single" required autoFocus locale={en ? enGB : vi} className="[--cell-size:2.5rem]"
              components={{ DayButton }} classNames={{
                day_button: "size-10 rounded-lg hover:bg-selected focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50 [[data-selected]_&]:bg-primary [[data-selected]_&]:text-primary-foreground",
              }}
              today={lastDay} endMonth={lastDay} disabled={{ after: lastDay }} defaultMonth={selected ?? parseISO(end)}
              selected={selected} onSelect={day => {
                setValue(display(formatISO(day, { representation: "date" })));
                text.current?.setCustomValidity("");
                setOpen(false);
              }} />
          </PopoverContent>
        </Popover>
      </InputGroupAddon>
    </InputGroup>
  );
}
