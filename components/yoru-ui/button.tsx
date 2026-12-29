"use client";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "./types";

export type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** primary = white pill; ghost = translucent pill that flips when pressed. */
  variant?: "primary" | "ghost";
  size?: "md" | "sm";
  /** Renders as a toggle (sets aria-pressed). */
  pressed?: boolean;
  icon?: ReactNode;
};

/** Round pill button — the main call to action ("Play", "Watchlist"). */
export function Button({ variant = "primary", size = "md", pressed, icon, className, children, type = "button", ...rest }: ButtonProps) {
  return (
    <button
      type={type}
      className={cx("yoru-btn", `yoru-btn-${variant}`, size === "sm" && "yoru-btn-sm", className)}
      aria-pressed={rest["aria-pressed"] ?? (pressed === undefined ? undefined : pressed)}
      {...rest}
    >
      {icon}
      {children}
    </button>
  );
}

export function ButtonRow({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("yoru-actions", className)}>{children}</div>;
}
