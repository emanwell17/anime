"use client";
import { useState, type ReactNode } from "react";
import { Check, ChevronDown, Play, Plus, Share, ThumbsDown, ThumbsUp } from "lucide-react";
import { cx, type YoruEpisode, type YoruSeason } from "./types";
import { Select } from "./chips";

export type EpisodeListProps = {
  episodes: YoruEpisode[];
  activeId?: string | number | null;
  onSelect?: (episode: YoruEpisode) => void;
  title?: string;
  seasons?: YoruSeason[];
  season?: number;
  onSeasonChange?: (season: number) => void;
  /** Shown instead of the list when `episodes` is empty (e.g. a loading message). */
  emptyMessage?: string;
  className?: string;
};

/** Sticky episode side panel: header, season select and scrollable rows with an equaliser on the active one. */
export function EpisodeList({
  episodes, activeId, onSelect, title = "Episodes", seasons, season, onSeasonChange, emptyMessage, className,
}: EpisodeListProps) {
  return (
    <aside className={cx("yoru-episodes", className)} aria-label="Episodes">
      <div className="yoru-episodes-head">
        <h2>{title}</h2>
        <span>{episodes.length}</span>
      </div>
      {seasons && seasons.length > 1 && onSeasonChange && (
        <label className="yoru-episodes-season">
          <span className="yoru-sr-only">Season</span>
          <Select
            aria-label="Season"
            value={season ?? seasons[0].value}
            options={seasons.map((item) => ({ value: String(item.value), label: item.label }))}
            onChange={(value) => onSeasonChange(Number(value))}
          />
        </label>
      )}
      <div className="yoru-episodes-list">
        {!episodes.length && emptyMessage && <p className="yoru-episodes-empty">{emptyMessage}</p>}
        {episodes.map((episode) => {
          const active = episode.id === activeId;
          return (
            <button
              key={episode.id}
              type="button"
              className={cx("yoru-episode", active && "yoru-is-active")}
              aria-current={active ? "true" : undefined}
              aria-label={`Play episode ${episode.number}: ${episode.title}`}
              onClick={() => onSelect?.(episode)}
            >
              <span className="yoru-episode-thumb">
                {episode.image ? <img loading="lazy" src={episode.image} alt="" /> : <span className="yoru-episode-art" aria-hidden="true">{episode.number}</span>}
                <span className="yoru-episode-play" aria-hidden="true">
                  <Play size={16} fill="currentColor" />
                </span>
                {active ? (
                  <span className="yoru-eq" aria-hidden="true">
                    <span />
                    <span />
                    <span />
                  </span>
                ) : (
                  !!episode.runtime && <span className="yoru-episode-duration">{episode.runtime}:00</span>
                )}
              </span>
              <span className="yoru-episode-copy">
                <span className="yoru-episode-title">{episode.title}</span>
                <span className="yoru-episode-meta">
                  Episode {episode.number}
                  {episode.subtitle ? ` · ${episode.subtitle}` : ""}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </aside>
  );
}

export type WatchInfoProps = {
  title: string;
  /** e.g. "S1 · E3 · 24 min" */
  meta?: string;
  channelName?: string;
  channelGlyph?: string;
  channelMeta?: string;
  liked?: boolean;
  disliked?: boolean;
  saved?: boolean;
  onLike?: () => void;
  onDislike?: () => void;
  onShare?: () => void;
  onSave?: () => void;
  /** Bold summary line in the About box, e.g. "24 min · 2023 · 8.7 rating". */
  summary?: string;
  /** Episode-specific blurb, shown first when the box is opened. */
  lead?: string;
  description?: string;
  tags?: string[];
  credits?: string;
};

/** Title, channel row, YouTube-style like/dislike group and the expandable About box. */
export function WatchInfo({
  title, meta, channelName = "Yoru", channelGlyph = "夜", channelMeta, liked, disliked, saved,
  onLike, onDislike, onShare, onSave, summary, lead, description, tags, credits,
}: WatchInfoProps) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="yoru-watch-title-row">
        <h1>{title}</h1>
        {meta && <span className="yoru-watch-meta">{meta}</span>}
      </div>

      <div className="yoru-watch-channel-row">
        <div className="yoru-channel">
          <span className="yoru-avatar" aria-hidden="true">{channelGlyph}</span>
          <div className="yoru-channel-copy">
            <b>{channelName}</b>
            {channelMeta && <span>{channelMeta}</span>}
          </div>
        </div>
        <div className="yoru-watch-actions">
          <div className="yoru-pill-group">
            <button type="button" className={cx(liked && "yoru-is-on")} aria-pressed={!!liked} aria-label="Like" onClick={onLike}>
              <ThumbsUp size={18} fill={liked ? "currentColor" : "none"} aria-hidden="true" />
              <span>{liked ? "Liked" : "Like"}</span>
            </button>
            <span className="yoru-pill-divider" aria-hidden="true" />
            <button type="button" className={cx(disliked && "yoru-is-on")} aria-pressed={!!disliked} aria-label="Dislike" onClick={onDislike}>
              <ThumbsDown size={18} fill={disliked ? "currentColor" : "none"} aria-hidden="true" />
              <span>Dislike</span>
            </button>
          </div>
          {onShare && (
            <button type="button" className="yoru-watch-pill" onClick={onShare}>
              <Share size={18} aria-hidden="true" /> Share
            </button>
          )}
          {onSave && (
            <button type="button" className="yoru-watch-pill" aria-pressed={!!saved} onClick={onSave}>
              {saved ? <Check size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
              {saved ? "Saved" : "Save"}
            </button>
          )}
        </div>
      </div>

      {(summary || description || lead || tags?.length || credits) && (
        <div
          className={cx("yoru-description", open && "yoru-open")}
          role="button"
          tabIndex={0}
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              setOpen((value) => !value);
            }
          }}
        >
          <span className="yoru-description-head">
            <b>{summary || "About"}</b>
            <span className="yoru-description-toggle">
              About <ChevronDown size={16} aria-hidden="true" />
            </span>
          </span>
          <span className="yoru-description-body">
            {lead && <span className="yoru-description-lead">{lead}</span>}
            {description && <span>{description}</span>}
            {!!tags?.length && (
              <span className="yoru-tags">
                {tags.map((tag) => (
                  <span key={tag}>{tag}</span>
                ))}
              </span>
            )}
            {credits && <span className="yoru-credits">{credits}</span>}
          </span>
        </div>
      )}
    </>
  );
}

/** Two-column watch layout: main column + side panel, collapsing to one column below 1080px. */
export function WatchLayout({ children, side, className }: { children: ReactNode; side?: ReactNode; className?: string }) {
  return (
    <div className={cx("yoru-watch-grid", className)}>
      <div className="yoru-watch-main">{children}</div>
      {side}
    </div>
  );
}
