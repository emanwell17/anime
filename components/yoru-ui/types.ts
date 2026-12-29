import type { ReactNode } from "react";

/** Tiny class-name joiner so the kit has no runtime dependencies of its own. */
export function cx(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

/** Anything the hero, cards and episode list can render. */
export type YoruMedia = {
  id: string | number;
  title: string;
  /** Artwork URL. When missing, `art` (a single glyph) sits on a dark tile instead. */
  image?: string;
  art?: string;
  rating?: number;
  /** Short facts joined with middle dots: ["2023", "2 seasons", "Action"]. */
  facts?: Array<string | number | null | undefined | false>;
  overview?: string;
  tags?: string[];
};

export type YoruEpisode = {
  id: string | number;
  number: number;
  title: string;
  image?: string;
  runtime?: number;
  /** e.g. "12 episodes" — shown under the title. */
  subtitle?: string;
};

export type YoruSubtitle = {
  id: string;
  /** Display label, e.g. "English · OpenSubtitles". A " · " splits primary / meta. */
  label: string;
  /** ISO language code ("en", "pt-BR"). */
  language: string;
  /** URL of a WebVTT / SRT file. Omit for tracks embedded in the stream (set `trackIndex`). */
  url?: string;
  /** Index of an embedded HLS or native text track. */
  trackIndex?: number;
};

export type YoruSource = {
  id: string;
  /** Server name, e.g. "AniHQ · Vidhide". */
  name: string;
  description?: string;
  url: string;
  format?: "hls" | "mp4" | "direct" | (string & {});
  subtitles?: YoruSubtitle[];
};

export type YoruSeason = {
  value: number;
  label: string;
};

export type YoruNavItem = {
  key: string;
  label: string;
  icon: ReactNode;
  count?: number;
};

export type YoruOption = {
  value: string;
  label: string;
};
