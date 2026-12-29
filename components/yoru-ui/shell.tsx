"use client";
import { useState, type FormEvent, type ReactNode } from "react";
import { Search, X } from "lucide-react";
import { cx, type YoruNavItem } from "./types";

export type AppHeaderProps = {
  brandMark?: string;
  brandName?: string;
  /** Renders a search form; called with the query on submit. Omit to hide search. */
  onSearch?: (query: string) => void;
  searchPlaceholder?: string;
  query?: string;
  onQueryChange?: (query: string) => void;
  /** Any extra buttons between search and avatar (e.g. a watchlist icon button). */
  actions?: ReactNode;
  avatarGlyph?: string;
  /** Element id of the catalog to scroll to on search submit. */
  scrollToId?: string;
  className?: string;
};

/** Sticky top bar: brand, pill-shaped search, action buttons, avatar. */
export function AppHeader({
  brandMark = "夜", brandName = "yoru", onSearch, searchPlaceholder = "Search", query, onQueryChange,
  actions, avatarGlyph = brandMark, scrollToId, className,
}: AppHeaderProps) {
  const [local, setLocal] = useState("");
  const value = query ?? local;
  const setValue = onQueryChange ?? setLocal;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    onSearch?.(value);
    if (scrollToId) document.getElementById(scrollToId)?.scrollIntoView({ behavior: "smooth" });
  };
  return (
    <header className={cx("yoru-header", className)}>
      <a className="yoru-brand" href="#top" aria-label={`${brandName} home`}>
        <span className="yoru-brand-mark" aria-hidden="true">{brandMark}</span>
        <b>{brandName}</b>
      </a>
      {onSearch && (
        <form className="yoru-search" role="search" onSubmit={submit}>
          <input aria-label="Search" placeholder={searchPlaceholder} value={value} onChange={(event) => setValue(event.target.value)} />
          {value && (
            <button type="button" className="yoru-search-clear" aria-label="Clear search" onClick={() => setValue("")}>
              <X size={16} />
            </button>
          )}
          <button type="submit" className="yoru-search-submit" aria-label="Search">
            <Search size={19} />
          </button>
        </form>
      )}
      <div className="yoru-header-actions">
        {actions}
        <span className="yoru-avatar yoru-avatar-sm" aria-hidden="true">{avatarGlyph}</span>
      </div>
    </header>
  );
}

/** Small round icon button for the header, with an optional count badge. */
export function HeaderIconButton({ icon, label, count, active, onClick }: { icon: ReactNode; label: string; count?: number; active?: boolean; onClick?: () => void }) {
  return (
    <button type="button" className={cx("yoru-header-icon", active && "yoru-is-active")} aria-label={label} onClick={onClick}>
      {icon}
      {!!count && count > 0 && <span className="yoru-header-count">{count}</span>}
    </button>
  );
}

/** Left navigation rail with icon + label + optional count badge. */
export function Rail({ items, active, onSelect, label = "Browse" }: { items: YoruNavItem[]; active?: string; onSelect?: (key: string) => void; label?: string }) {
  return (
    <nav className="yoru-rail" aria-label={label}>
      {items.map((item) => (
        <button
          key={item.key}
          type="button"
          className={cx("yoru-rail-item", active === item.key && "yoru-is-active")}
          aria-current={active === item.key ? "page" : undefined}
          onClick={() => onSelect?.(item.key)}
        >
          <span className="yoru-rail-icon">
            {item.icon}
            {!!item.count && item.count > 0 && <span className="yoru-rail-count">{item.count}</span>}
          </span>
          <span>{item.label}</span>
        </button>
      ))}
    </nav>
  );
}

/** Screen-reader skip link. Point `href` at your main content id. */
export function SkipLink({ href = "#content", children = "Skip to content" }: { href?: string; children?: ReactNode }) {
  return (
    <a className="yoru-skip-link" href={href}>
      {children}
    </a>
  );
}

/** Heading + description + optional control on the right. */
export function SectionHeading({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return (
    <div className="yoru-section-heading">
      <div>
        <h2>{title}</h2>
        {description && <p className="yoru-section-description">{description}</p>}
      </div>
      {children}
    </div>
  );
}

export function EmptyState({ mark = "夜", title, text, children }: { mark?: string; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="yoru-empty">
      <span className="yoru-empty-mark" aria-hidden="true">{mark}</span>
      <h3>{title}</h3>
      {text && <p>{text}</p>}
      {children}
    </div>
  );
}
