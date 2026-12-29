"use client";
import { useEffect, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Play, Plus, Star } from "lucide-react";
import { Button, ButtonRow } from "./button";
import { cx, type YoruMedia } from "./types";

export type HeroCarouselProps = {
  items: YoruMedia[];
  /** Index the carousel opens on (uncontrolled afterwards). */
  initialIndex?: number;
  /** Auto-advance interval in ms. 0 disables. */
  interval?: number;
  /** Label for the eyebrow pill, e.g. "Featured". */
  eyebrow?: string;
  /** Fallback glyph when an item has no artwork. */
  art?: string;
  playLabel?: string;
  savedIds?: Array<string | number>;
  onPlay?: (media: YoruMedia) => void;
  onToggleSave?: (media: YoruMedia) => void;
  className?: string;
};

/**
 * Featured carousel: large 16:9 stage on the left with hover arrows, copy and
 * title tabs on the right. Arrow keys work once the section has focus.
 */
export function HeroCarousel({
  items,
  initialIndex = 0,
  interval = 7000,
  eyebrow = "Featured",
  art = "夜",
  playLabel = "Play",
  savedIds = [],
  onPlay,
  onToggleSave,
  className,
}: HeroCarouselProps) {
  const count = items.length;
  const [index, setIndex] = useState(count ? initialIndex % count : 0);
  const active = count ? index % count : 0;
  const hero = count ? items[active] : null;

  useEffect(() => {
    if (interval <= 0 || count < 2) return;
    const timer = setInterval(() => setIndex((value) => (value + 1) % count), interval);
    return () => clearInterval(timer);
  }, [interval, count]);

  if (!hero) return null;
  const saved = savedIds.includes(hero.id);
  const step = (delta: number) => setIndex((value) => (value + delta + count) % count);
  const pad = (value: number) => String(value).padStart(2, "0");

  return (
    <section
      className={cx("yoru-hero", className)}
      aria-roledescription="carousel"
      aria-label="Featured"
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === "ArrowLeft") step(-1);
        if (event.key === "ArrowRight") step(1);
      }}
    >
      <div className="yoru-hero-stage">
        <button
          key={hero.id}
          type="button"
          className="yoru-hero-media yoru-scrim-bottom"
          aria-label={"Play " + hero.title}
          onClick={() => onPlay?.(hero)}
          style={hero.image ? undefined : { background: "linear-gradient(155deg,#3a3a3a,#141414)" }}
        >
          {hero.image ? (
            <img src={hero.image} alt="" />
          ) : (
            <span className="yoru-hero-art" aria-hidden="true">
              {hero.art || art}
            </span>
          )}
          {typeof hero.rating === "number" && (
            <span className="yoru-badge">
              <Star size={11} fill="currentColor" aria-hidden="true" /> {hero.rating.toFixed(1)}
            </span>
          )}
          <span className="yoru-thumb-open" aria-hidden="true">
            <Play size={26} fill="currentColor" />
          </span>
        </button>
        {count > 1 && (
          <>
            <button type="button" className="yoru-hero-arrow yoru-prev" aria-label="Previous featured" onClick={() => step(-1)}>
              <ChevronLeft size={22} aria-hidden="true" />
            </button>
            <button type="button" className="yoru-hero-arrow yoru-next" aria-label="Next featured" onClick={() => step(1)}>
              <ChevronRight size={22} aria-hidden="true" />
            </button>
          </>
        )}
      </div>

      <div className="yoru-hero-copy">
        <p className="yoru-eyebrow">
          {eyebrow} · {pad(active + 1)} / {pad(count)}
        </p>
        <h1 key={hero.id}>{hero.title}</h1>
        <div className="yoru-meta">
          {typeof hero.rating === "number" && (
            <span className="yoru-rating">
              <Star size={13} fill="currentColor" aria-hidden="true" /> {hero.rating.toFixed(1)}
            </span>
          )}
          {hero.facts?.filter(Boolean).map((fact, i) => <span key={i}>{fact}</span>)}
        </div>
        {hero.overview && (
          <p className="yoru-synopsis" key={hero.id + "-overview"}>
            {hero.overview}
          </p>
        )}
        <ButtonRow>
          <Button onClick={() => onPlay?.(hero)} icon={<Play size={18} fill="currentColor" aria-hidden="true" />}>
            {playLabel}
          </Button>
          {onToggleSave && (
            <Button variant="ghost" pressed={saved} onClick={() => onToggleSave(hero)} icon={saved ? <Check size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}>
              {saved ? "Saved" : "Watchlist"}
            </Button>
          )}
        </ButtonRow>
        {count > 1 && (
          <div className="yoru-hero-dots" role="tablist" aria-label="Featured slides">
            {items.map((item, i) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={i === active}
                className={cx("yoru-hero-dot", i === active && "yoru-is-active")}
                onClick={() => setIndex(i)}
              >
                <span>{item.title}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
