"use client";
import type { ReactNode } from "react";
import { cx } from "./types";

/**
 * Wrapper that scopes the Yoru tokens + base styles. Use `full` for a whole-page
 * app (sets the ink-black background and min-height); omit it to embed the
 * components inside a section of an existing page.
 */
export function YoruRoot({ children, full, className }: { children: ReactNode; full?: boolean; className?: string }) {
  return <div className={cx("yoru-ui", full && "yoru-app", className)}>{children}</div>;
}
