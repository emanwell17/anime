"use client";
import type { ReactNode } from "react";
import { Check, Play, Plus, Star } from "lucide-react";
import { cx, type YoruMedia } from "./types";

/** Shared 16:9 thumbnail: image or glyph fallback, hover play button, rating badge. */
export function Poster({
  media,
  size = "md",
  className,
  children,
}: {
  media: YoruMedia;
  /** glyph size for the fallback art */
  size?: "md" | "sm";
  className?: string;
  children?: ReactNode;
}) {
  return (
    <button type="button" className={cx("yoru-thumb", className)} aria-label={"Open " + media.title}>
      {media.image ? (
        <img loading="lazy" src={media.image} alt="" />
      ) : (
        <span className={cx("yoru-thumb-art", size === "sm" && "yoru-sm")} aria-hidden="true">
          {media.art || media.title.slice(0, 1)}
        </span>
      )}
      <span className="yoru-thumb-open" aria-hidden="true">
        <Play size={size === "sm" ? 20 : 22} fill="currentColor" />
      </span>
      {typeof media.rating === "number" && <RatingBadge rating={media.rating} />}
      {children}
    </button>
  );
}

export function RatingBadge({ rating, className }: { rating: number; className?: string }) {
  return (
    <span className={cx("yoru-badge", className)}>
      <Star size={11} fill="currentColor" aria-hidden="true" /> {rating.toFixed(1)}
    </span>
  );
}

export type MediaCardProps = {
  media: YoruMedia;
  /** Leading avatar line (channel glyph), as in the YouTube-style card. */
  glyph?: string;
  saved?: boolean;
  onToggleSave?: () => void;
  onOpen?: () => void;
};

/** Catalog grid card: thumbnail, save toggle, avatar + title + meta. */
export function MediaCard({ media, glyph, saved, onToggleSave, onOpen }: MediaCardProps) {
  return (
    <article className="yoru-card">
      <Poster media={media} className="yoru-card-thumb" />
      {onToggleSave && (
        <button
          type="button"
          className="yoru-save"
          aria-pressed={!!saved}
          aria-label={(saved ? "Remove from watchlist: " : "Add to watchlist: ") + media.title}
          onClick={onToggleSave}
        >
          {saved ? <Check size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
        </button>
      )}
      <div className="yoru-card-body">
        <span className="yoru-avatar" aria-hidden="true">
          {glyph ?? media.art ?? media.title.slice(0, 1)}
        </span>
        <div className="yoru-card-copy">
          <button type="button" className="yoru-card-title" onClick={onOpen}>
            {media.title}
          </button>
          <p className="yoru-card-meta">{media.facts?.filter(Boolean).join(" · ")}</p>
        </div>
      </div>
    </article>
  );
}

/** Landscape "Related" card with title, meta and a two-line overview. */
export function RelatedCard({ media, onOpen }: { media: YoruMedia; onOpen?: () => void }) {
  return (
    <article className="yoru-related-item">
      <Poster media={media} size="sm" />
      <div className="yoru-related-copy">
        <button type="button" className="yoru-card-title" onClick={onOpen}>
          {media.title}
        </button>
        <p className="yoru-related-meta">{media.facts?.filter(Boolean).join(" · ")}</p>
        {media.overview && <p className="yoru-related-overview">{media.overview}</p>}
      </div>
    </article>
  );
}

/** Responsive grid wrapper: 4 columns on desktop, 3/2/1 as the viewport narrows. */
export function CardGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("yoru-grid", className)}>{children}</div>;
}

export function RelatedList({ items, onOpen, columns = 3 }: { items: YoruMedia[]; onOpen?: (media: YoruMedia) => void; columns?: 2 | 3 }) {
  return (
    <div className={cx("yoru-related-list", columns === 2 && "yoru-cols-2")}>
      {items.map((media) => (
        <RelatedCard key={media.id} media={media} onOpen={() => onOpen?.(media)} />
      ))}
    </div>
  );
}
