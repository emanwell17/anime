"use client";
import { cx } from "./types";

/** One shimmering placeholder block. */
export function Skeleton({ className, style }: { className?: string; style?: React.CSSProperties }) {
  return <div className={cx("yoru-skel", className)} style={style} aria-hidden="true" />;
}

export type WatchSkeletonProps = {
  /** Episode rows in the side panel (2–7 are staggered automatically). */
  episodes?: number;
  /** Related cards under the fold. */
  cards?: number;
  /** Show creator/like bar under the title. */
  channelRow?: boolean;
  className?: string;
};

/** Loading state for the watch page, with content rising in and a sweeping shimmer. */
export function WatchSkeleton({ episodes = 5, cards = 4, channelRow = true, className }: WatchSkeletonProps) {
  return (
    <div className={cx("yoru-watch-skeleton", className)} role="status" aria-label="Loading episode">
      <div className="yoru-skel-grid">
        <div className="yoru-skel-main">
          <Skeleton className="yoru-skel-player" />
          <Skeleton className="yoru-skel-line yoru-skel-title" />
          {channelRow && (
            <div className="yoru-skel-row">
              <Skeleton className="yoru-skel-avatar" />
              <Skeleton className="yoru-skel-line yoru-skel-channel" />
              <Skeleton className="yoru-skel-pill" />
              <Skeleton className="yoru-skel-pill yoru-wide" />
            </div>
          )}
          <Skeleton className="yoru-skel-about" />
        </div>
        <div className="yoru-skel-side">
          <div className="yoru-skel-side-head">
            <Skeleton className="yoru-skel-label" />
            <Skeleton className="yoru-skel-pill" />
          </div>
          {Array.from({ length: Math.max(0, episodes) }, (_, i) => (
            <div key={i} className="yoru-skel-ep">
              <Skeleton className="yoru-skel-thumb" />
              <div className="yoru-skel-ep-copy">
                <Skeleton className="yoru-skel-line yoru-skel-ep-title" />
                <Skeleton className="yoru-skel-line yoru-skel-ep-meta" />
              </div>
            </div>
          ))}
        </div>
      </div>
      <div className="yoru-skel-related">
        <Skeleton className="yoru-skel-heading" />
        <div className="yoru-skel-cards">
          {Array.from({ length: Math.max(0, cards) }, (_, i) => (
            <div key={i} className="yoru-skel-card">
              <Skeleton className="yoru-skel-card-thumb" />
              <Skeleton className="yoru-skel-line yoru-skel-card-title" />
              <Skeleton className="yoru-skel-line yoru-skel-card-meta" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
