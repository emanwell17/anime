"use client";
import type { SelectHTMLAttributes } from "react";
import { cx, type YoruOption } from "./types";

export type ChipsProps = {
  items: YoruOption[];
  value: string;
  onChange: (value: string) => void;
  /** solid = filled rounded rectangles (sort chips); pill = outlined pills (categories). */
  variant?: "solid" | "pill";
  /** Horizontal scroll instead of wrapping (useful above a catalog). */
  scroll?: boolean;
  label?: string;
  className?: string;
};

/** Single-select chip row used for sorting and categories. */
export function Chips({ items, value, onChange, variant = "solid", scroll, label, className }: ChipsProps) {
  return (
    <div
      className={cx("yoru-chip-row", variant === "pill" && "yoru-pill", scroll && "yoru-scroll", className)}
      role="group"
      aria-label={label}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value || "all"}
            type="button"
            className={cx(variant === "pill" ? "yoru-pill-chip" : "yoru-chip", active && "yoru-is-active")}
            aria-pressed={active}
            onClick={() => onChange(item.value)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}

export type SelectProps = Omit<SelectHTMLAttributes<HTMLSelectElement>, "onChange" | "value"> & {
  options: YoruOption[];
  value: string | number;
  onChange: (value: string) => void;
};

/** Dark, chevron-decorated native select. */
export function Select({ options, value, onChange, className, ...rest }: SelectProps) {
  return (
    <select
      className={cx("yoru-select", className)}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      {...rest}
    >
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}
