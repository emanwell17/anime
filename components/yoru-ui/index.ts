// Yoru UI — a monochrome, YouTube-style React component kit.
// Import the stylesheet once (e.g. in your root layout) and wrap the page in
// <YoruRoot>, then compose the components below.
import "./yoru.css";

export { cx } from "./types";
export { YoruRoot } from "./yoru-root";
export type {
  YoruMedia, YoruEpisode, YoruSubtitle, YoruSource, YoruSeason, YoruNavItem, YoruOption,
} from "./types";
export { Button, ButtonRow } from "./button";
export type { ButtonProps } from "./button";
export { Chips, Select } from "./chips";
export type { ChipsProps, SelectProps } from "./chips";
export { Poster, RatingBadge, MediaCard, RelatedCard, CardGrid, RelatedList } from "./cards";
export type { MediaCardProps } from "./cards";
export { HeroCarousel } from "./hero";
export type { HeroCarouselProps } from "./hero";
export { VideoPlayer } from "./player";
export type { PlayerProps, PlayerNext } from "./player";
export { Skeleton, WatchSkeleton } from "./skeleton";
export type { WatchSkeletonProps } from "./skeleton";
export { EpisodeList, WatchInfo, WatchLayout } from "./watch";
export type { EpisodeListProps, WatchInfoProps } from "./watch";
export { AppHeader, HeaderIconButton, Rail, SkipLink, SectionHeading, EmptyState } from "./shell";
export type { AppHeaderProps } from "./shell";
export { subtitleLabel, subtitleLanguage, syncSubtitleCues, toVttBlobUrl } from "./subtitle";
