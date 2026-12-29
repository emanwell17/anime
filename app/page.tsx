"use client";
import { useEffect, useRef, useState } from "react";
import { Play, Plus, Check, ThumbsUp, ThumbsDown, Share, X, Search, ArrowRight, Star, Bookmark, Compass, TrendingUp, Clock, ChevronDown, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import AnimePlayer from "../components/anime-player";

type Episode = {
  id: number;
  name: string;
  episode_number: number;
  overview?: string;
  still_path?: string;
  runtime?: number;
};
type Anime = {
  id: number;
  name: string;
  overview: string;
  poster_path?: string;
  backdrop_path?: string;
  vote_average: number;
  first_air_date?: string;
  genres?: { id: number; name: string }[];
  number_of_seasons?: number;
  episode_run_time?: number[];
  credits?: { cast: { id: number; name: string }[] };
  seasons?: { season_number: number; name: string; episode_count?: number }[];
};

const demos: Anime[] = ["Attack on Titan", "Demon Slayer", "Jujutsu Kaisen", "Frieren", "One Piece", "BLUE LOCK"].map((name, i) => ({
  id: [1429, 85937, 95479, 209867, 37854, 131041][i],
  name,
  overview: "A new world in every story. Discover extraordinary adventures and find your next favorite anime.",
  vote_average: 8.5,
}));
const posterGlyphs = ["夜", "刃", "呪", "旅", "海", "夢"];
const SORTS: [string, string][] = [
  ["popularity.desc", "Trending"],
  ["vote_average.desc", "Top rated"],
  ["first_air_date.desc", "Latest releases"],
];
const CATEGORIES: [string, string][] = [
["", "All"],
["10759", "Action & Adventure"],
["10765", "Sci-Fi & Fantasy"],
["35", "Comedy"],
["18", "Drama"],
["9648", "Mystery"],
["80", "Crime"],
["10762", "Kids"],
["10768", "War & Politics"],
];
const RAIL = [
  { key: "discover", label: "Discover", icon: Compass, sort: "popularity.desc" },
  { key: "watchlist", label: "Watchlist", icon: Bookmark, sort: "popularity.desc" },
  { key: "top", label: "Top rated", icon: TrendingUp, sort: "vote_average.desc" },
  { key: "latest", label: "Latest", icon: Clock, sort: "first_air_date.desc" },
] as const;

export default function Home() {
  const detailRequest = useRef(0);
  const dialogRef = useRef<HTMLElement>(null);
  const episodeListRef = useRef<HTMLDivElement>(null);

  const [liked, setLiked] = useState<number[]>([]);
  const [episodeStatus, setEpisodeStatus] = useState("");
  const [items, setItems] = useState<Anime[]>(demos);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState("Discover");
  const [saved, setSaved] = useState<Anime[]>([]);
  const [selected, setSelected] = useState<Anime | null>(null);
  const [season, setSeason] = useState(1);
  const [episodes, setEpisodes] = useState<Episode[]>([]);
  const [status, setStatus] = useState("Loading catalog…");
  const [demo, setDemo] = useState(true);
  const [episode, setEpisode] = useState<Episode | null>(null);
  const [sort, setSort] = useState("popularity.desc");
const [genre, setGenre] = useState("");
const [heroIndex, setHeroIndex] = useState(0);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [disliked, setDisliked] = useState<number[]>([]);
  const [related, setRelated] = useState<{ key: string; items: Anime[] }>({ key: "", items: [] });
  const watchTop = useRef<HTMLDivElement>(null);


  useEffect(() => {
    const key = selected ? "r-" + selected.id + (selected.genres?.length ? "-g" : "") : "";
if (!key || !selected || key === related.key) return;
const currentId = selected.id;
const mainGenre = selected.genres?.[0]?.id;
const initial = !related.key;
const c = new AbortController();
const auth = mainGenre && initial ? { type: "discover", query: { with_genres: String(mainGenre), sort_by: "popularity.desc", page: 1 } } : null;
    const read = (r: Response) => { if (!r.ok) throw Error(); return r.json() as Promise<{ results?: Anime[] }>; };
    (async () => {
      let list: Anime[] | null = null;
      if (auth) {
        try {
          const r = await fetch("/api/catalog", { method: "POST", body: JSON.stringify({ auth }), signal: c.signal });
          if (r.ok) list = ((await r.json()) as { results?: Anime[] }).results || null;
        } catch {}
      }
      if (!list || list.length < 8) {
        const fallback = (await read(await fetch("/api/catalog?sort=popularity.desc", { signal: c.signal }))).results || [];
        list = list?.length ? [...list, ...fallback] : fallback;
      }
      if (c.signal.aborted) return;
      const seen = new Set<number>();
      const unique = list.filter(a => a && a.id !== currentId && !seen.has(a.id) && seen.add(a.id)).slice(0, 12);
      setRelated({ key, items: unique });
    })().catch(e => {
      if (!c.signal.aborted) { setRelated({ key, items: [] }); setStatus(e instanceof Error ? e.message : "Catalog unavailable"); }
    });
    return () => c.abort();
  }, [selected, related.key]);

useEffect(() => {
setHeroIndex(0);
}, [items]);
useEffect(() => {
const count = Math.min(items.length, 6);
if (tab !== "Discover" || q || count < 2) return;
const timer = setInterval(() => setHeroIndex(i => (i + 1) % count), 7000);
return () => clearInterval(timer);
}, [tab, q, items]);

function startEpisode(value: Episode) {
setEpisode(value);
setAboutOpen(false);
watchTop.current?.scrollIntoView({ block: "start" });
}
function closeWatch() {
if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
detailRequest.current++;
setEpisode(null);
setSelected(null);
}
  async function share() {
    if (!selected) return;
    const url = `${location.origin}/?series=${selected.id}&season=${season}&episode=${episode?.episode_number || 1}`;
    try {
      if (navigator.share) await navigator.share({ title: `${selected.name} — ${episode?.name || ""}`, url });
      else await navigator.clipboard.writeText(url);
      setStatus("Link copied to clipboard.");
    } catch {}
  }



  useEffect(() => {
    if (!selected) return;
    const previous = document.activeElement as HTMLElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
if (e.key === "Escape") {
if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
detailRequest.current++;
setEpisode(null);
setSelected(null);
}
      if (e.key === "Tab") {
        const nodes = dialogRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled),select,a[href],input,video");
        if (!nodes?.length) return;
        const visible = Array.from(nodes).filter(node => node.getClientRects().length > 0);
        const first = visible[0];
        const last = visible[visible.length - 1];
        if (!first || !last) return;
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKey);
      previous?.focus();
    };
  }, [selected?.id]);

  useEffect(() => {
    try {
      setLiked(JSON.parse(localStorage.getItem("yoru-likes") || "[]"));
    } catch {}
  }, []);
  function like(id: number) {
    const next = liked.includes(id) ? liked.filter(x => x !== id) : [...liked, id];
    setLiked(next);
    try {
      localStorage.setItem("yoru-likes", JSON.stringify(next));
    } catch {}
  }

  useEffect(() => {
    try {
      setSaved(JSON.parse(localStorage.getItem("yoru-list") || "[]"));
    } catch {}
  }, []);
  useEffect(() => {
    const c = new AbortController();
    const timer = setTimeout(async () => {
      setStatus("Loading catalog…");
      try {
const r = await fetch("/api/catalog?" + new URLSearchParams({ q, sort, ...(genre ? { genre } : {}) }), { signal: c.signal });
        const d = (await r.json()) as { setup?: boolean; error?: string; results: Anime[] };
        if (d.setup) {
          setDemo(true);
          setItems(demos.filter(a => a.name.toLowerCase().includes(q.toLowerCase())));
          setStatus("Preview catalog · Configure your TMDB token for live anime.");
        } else if (!r.ok) throw Error(d.error);
        else {
          setDemo(false);
          setItems(d.results);
          setStatus("");
        }
      } catch (e) {
        if (!c.signal.aborted) setStatus(e instanceof Error ? e.message : "Catalog unavailable");
      }
    }, 300);
    return () => {
      clearTimeout(timer);
      c.abort();
    };
}, [q, sort, genre]);


useEffect(() => {
setEpisodes([]);
setEpisodeStatus("");
if (!selected || demo) {
if (demo && selected) {
const key = "r-" + selected.id;
if (related.key !== key) setRelated({ key, items: demos.filter(a => a.id !== selected.id).map(a => ({ ...a, id: 100000 + a.id })) });
}
return;
}
setEpisodeStatus("Loading episodes…");
const c = new AbortController();
fetch(`/api/catalog?id=${selected.id}&season=${season}`, { signal: c.signal })
.then(async r => {
if (!r.ok) throw Error();
return r.json();
})
.then(d => {
const list = (d as { episodes?: Episode[] }).episodes || [];
setEpisodes(list);
setEpisodeStatus(list.length ? "" : "No episodes available for this season.");
setEpisode(prev => (prev && prev.id !== 0 && list.some(e => e.episode_number === prev.episode_number) ? prev : list[0] || null));
})
.catch(() => {
if (!c.signal.aborted) setEpisodeStatus("Episodes could not be loaded. Please try again.");
});
return () => c.abort();
}, [selected, season, demo]);

  function save(a: Anime) {
    const next = saved.some(x => x.id === a.id) ? saved.filter(x => x.id !== a.id) : [...saved, a];
    setSaved(next);
    try {
      localStorage.setItem("yoru-list", JSON.stringify(next));
    } catch {
      setStatus("Browser storage unavailable.");
    }
  }
async function open(a: Anime) {
if (demo && a.id >= 100000) { a = { ...demos.find(d => d.id === a.id - 100000)!, ...a, id: a.id - 100000 }; }
const request = ++detailRequest.current;
setSelected(a);
setSeason(1);
setEpisode(null);
setAboutOpen(false);
setEpisodes([]);
if (demo) return;
try {
const r = await fetch("/api/catalog?id=" + a.id);
if (!r.ok) throw Error();
const detail = (await r.json()) as Anime;
if (request === detailRequest.current) setSelected(detail);
} catch {
if (request === detailRequest.current) setStatus("Series details unavailable.");
}
}

function browse(value: string) {
setSort(value);
setGenre("");
setTab("Discover");
setQ("");
document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
}
function pickCategory(value: string) {
setGenre(value);
setTab("Discover");
setQ("");
document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
}
  const railKey = tab === "Watchlist" ? "watchlist" : !q && sort === "vote_average.desc" ? "top" : !q && sort === "first_air_date.desc" ? "latest" : "discover";

  const thumbSrc = (a: Anime) => (a.backdrop_path ? "https://image.tmdb.org/t/p/w780" + a.backdrop_path : a.poster_path ? "https://image.tmdb.org/t/p/w500" + a.poster_path : "");
const heroNames = new Set<string>();
const featuredPool = (items.length ? items : demos).filter(a => (heroNames.has(a.name) ? false : (heroNames.add(a.name), true))).slice(0, 6);
const hero = featuredPool[heroIndex % featuredPool.length] || demos[0];
const categoryLabel = CATEGORIES.find(([value]) => value === genre)?.[1] || "All";
  const shown = tab === "Watchlist" ? saved.filter(a => a.name.toLowerCase().includes(q.toLowerCase())) : items;
  const isSaved = (a: Anime) => saved.some(x => x.id === a.id);
  const heading =
tab === "Watchlist" ? "Your watchlist" : q ? "Search results" : genre ? categoryLabel : sort === "vote_average.desc" ? "Top rated" : sort === "first_air_date.desc" ? "Latest releases" : "Trending now";
  const blurb =
    tab === "Watchlist"
      ? `${shown.length} series ready for your next watch.`
      : q
        ? `Results for “${q}”`
: genre ? `Popular ${categoryLabel.toLowerCase()} anime, picked from the live catalog.` : "Great stories, all in one place. Pick any series and it starts playing right away.";
  const seasons = (selected?.seasons || [{ season_number: 1, name: "Season 1" }]).filter(s => s.season_number > 0);
  const episodeIndex = episode ? episodes.findIndex(e => e.episode_number === episode.episode_number) : -1;
  const previousEpisode = episodeIndex > 0 ? episodes[episodeIndex - 1] : null;
  const nextEpisode = episodeIndex >= 0 ? episodes[episodeIndex + 1] || null : null;
  const relatedList = related.key.startsWith("r-" + selected?.id) ? related.items : [];
const watchScreen = selected && episode && (
<div className="watch-page">
      <div ref={watchTop} className="watch-scroll">
        <div className="watch-grid">
          <div className="watch-main">
            <AnimePlayer
              key={`${selected.id}-${season}`}
              seriesId={selected.id}
              season={season}
              episode={episode?.episode_number || 1}
              title={episode?.name || selected.name}
              seriesName={selected.name}
              next={nextEpisode ? { number: nextEpisode.episode_number, title: nextEpisode.name } : null}
              onNext={nextEpisode ? () => startEpisode(nextEpisode) : undefined}
onClose={closeWatch}
            />

            <div className="watch-title-row">
              <h1>{selected.name}</h1>
              {!!episode?.episode_number && (
                <span className="watch-ep-meta">
                  S{season} · E{episode.episode_number}
                  {episode.runtime ? ` · ${episode.runtime} min` : ""}
                </span>
              )}
            </div>

            <div className="watch-channel-row">
              <div className="channel">
                <span className="avatar" aria-hidden="true">夜</span>
                <div className="channel-copy">
                  <b>Yoru</b>
                  <span>{episodes.length ? `${episodes.length} episodes` : "Anime series"}{selected.first_air_date ? ` · ${selected.first_air_date.slice(0, 4)}` : ""}</span>
                </div>
              </div>
              <div className="watch-actions">
                <div className="pill-group">
                  <button className={liked.includes(selected.id) ? "is-on" : ""} aria-pressed={liked.includes(selected.id)} aria-label="Like" onClick={() => like(selected.id)}>
                    <ThumbsUp size={18} fill={liked.includes(selected.id) ? "currentColor" : "none"} aria-hidden="true" />
                    <span>{liked.includes(selected.id) ? "Liked" : "Like"}</span>
                  </button>
                  <span className="pill-divider" aria-hidden="true" />
                  <button
                    className={disliked.includes(selected.id) ? "is-on" : ""}
                    aria-pressed={disliked.includes(selected.id)}
                    aria-label="Dislike"
                    onClick={() => setDisliked(d => (d.includes(selected.id) ? d.filter(x => x !== selected.id) : [...d, selected.id]))}
                  >
                    <ThumbsDown size={18} fill={disliked.includes(selected.id) ? "currentColor" : "none"} aria-hidden="true" />
                    <span>Dislike</span>
                  </button>
                </div>
                <button className="watch-pill" onClick={share}>
                  <Share size={18} aria-hidden="true" /> Share
                </button>
                <button className="watch-pill" aria-pressed={isSaved(selected)} onClick={() => save(selected)}>
                  {isSaved(selected) ? <Check size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
                  {isSaved(selected) ? "Saved" : "Save"}
                </button>
              </div>
            </div>

            <button className={aboutOpen ? "watch-about open" : "watch-about"} aria-expanded={aboutOpen} onClick={() => setAboutOpen(o => !o)}>
              <span className="watch-about-head">
                <b>
                  {!!selected.episode_run_time?.[0] && `${selected.episode_run_time[0]} min`}
                  {!!selected.episode_run_time?.[0] && selected.first_air_date && " · "}
                  {selected.first_air_date?.slice(0, 4)}
                  {(selected.episode_run_time?.[0] || selected.first_air_date) && " · "}
                  {selected.vote_average.toFixed(1)} rating
                </b>
                <span className="watch-about-toggle">About <ChevronDown size={16} aria-hidden="true" /></span>
              </span>
              <span className="watch-about-body">
                {episode?.overview && <span className="watch-ep-overview">{episode.overview}</span>}
                <span>{selected.overview}</span>
                {!!selected.genres?.length && (
                  <span className="watch-tags">
                    {selected.genres.map(g => (
                      <span key={g.id}>{g.name}</span>
                    ))}
                  </span>
                )}
                {!!selected.credits?.cast?.length && (
                  <span className="watch-cast">Cast: {selected.credits.cast.slice(0, 6).map(c => c.name).join(", ")}</span>
                )}
              </span>
            </button>
          </div>

          <aside className="watch-side" aria-label="Episodes">
            <div className="side-head">
              <h2>Episodes</h2>
              <span>{episodes.length || (demo ? 0 : seasons.find(s => s.season_number === season)?.episode_count || 0)}</span>
            </div>
            {!demo && seasons.length > 1 && (
              <label className="side-season">
                <span className="sr-only">Season</span>
<select aria-label="Season" value={season} onChange={e => { setSeason(Number(e.target.value)); setEpisode(null); }}>
                  {seasons.map(s => (
                    <option key={s.season_number} value={s.season_number}>
                      {s.name}{s.episode_count ? ` (${s.episode_count} EP)` : ""}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <div className="side-list">
              {demo && <p className="side-empty">Episodes are unavailable right now. The live catalog is offline, so there is nothing to stream.</p>}
              {!demo && episodeStatus && <p className="side-empty" role="status">{episodeStatus}</p>}
              {episodes.map(e => {
                const active = episode?.episode_number === e.episode_number;
                return (
                  <button
                    key={e.id}
                    className={active ? "side-ep active" : "side-ep"}
                    aria-current={active ? "true" : undefined}
                    aria-label={"Play episode " + e.episode_number + ": " + e.name}
                    onClick={() => startEpisode(e)}
                  >
                    <span className="side-thumb">
                      {e.still_path ? (
                        <img loading="lazy" src={"https://image.tmdb.org/t/p/w300" + e.still_path} alt="" onError={ev => { ev.currentTarget.style.display = "none"; }} />
                      ) : (
                        <span className="side-thumb-art" aria-hidden="true">{e.episode_number}</span>
                      )}
                      <span className="side-thumb-play" aria-hidden="true"><Play size={16} fill="currentColor" /></span>
                      {active ? <span className="side-thumb-now" aria-hidden="true"><span /><span /><span /></span> : !!e.runtime && <span className="side-duration">{e.runtime}:00</span>}
                    </span>
                    <span className="side-copy">
                      <span className="side-ep-title">{e.name}</span>
                      <span className="side-ep-meta">Episode {e.episode_number} · {"Yoru"}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </aside>
        </div>

        <section className="related" aria-label="Related anime">
          <h2>Related anime</h2>
          <div className="related-list">
            {relatedList.map((a, i) => (
              <article key={a.id} className="related-item">
                <button className="r-thumb" aria-label={"Open " + a.name} onClick={() => open(a)} style={thumbSrc(a) ? undefined : { background: "linear-gradient(155deg,#3a3a3a,#161616)" }}>
                  {thumbSrc(a) ? <img loading="lazy" src={thumbSrc(a)} alt="" /> : <span className="thumb-art small" aria-hidden="true">{posterGlyphs[i % 6]}</span>}
                  <span className="thumb-open" aria-hidden="true"><Play size={20} fill="currentColor" /></span>
                  <span className="thumb-badge"><Star size={11} fill="currentColor" aria-hidden="true" /> {a.vote_average.toFixed(1)}</span>
                </button>
                <div className="r-copy">
                  <button className="r-title" onClick={() => open(a)}>{a.name}</button>
                  <p className="r-meta">{a.first_air_date?.slice(0, 4) || "Anime"} · Anime series</p>
                  <p className="r-overview">{a.overview}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
    const heroImage = hero.backdrop_path || hero.poster_path ? "https://image.tmdb.org/t/p/original" + (hero.backdrop_path || hero.poster_path) : "";

  return (
    <div className="app">
      <a className="skip-link" href="#catalog">
        Skip to anime
      </a>

      <header className="site-header">
        <Link className="brand" href="/" aria-label="Yoru home">
          <span className="brand-mark" aria-hidden="true">夜</span>
          <b>yoru</b>
        </Link>
        <form
          className="search"
          role="search"
          onSubmit={e => {
            e.preventDefault();
            document.getElementById("catalog")?.scrollIntoView({ behavior: "smooth" });
          }}
        >
          <input
            aria-label="Search anime"
            placeholder={tab === "Watchlist" ? "Search your watchlist" : "Search anime"}
            value={q}
            onChange={e => {
              setQ(e.target.value);
            }}
          />
          {q && (
            <button type="button" className="clear-search" aria-label="Clear search" onClick={() => setQ("")}>
              <X size={16} />
            </button>
          )}
          <button type="submit" className="search-submit" aria-label="Search">
            <Search size={19} />
          </button>
        </form>
        <div className="header-actions">
          <button
            className={tab === "Watchlist" ? "header-icon is-active" : "header-icon"}
            aria-label={`Watchlist, ${saved.length} saved`}
            onClick={() => {
              setTab("Watchlist");
              setQ("");
            }}
          >
            <Bookmark size={20} aria-hidden="true" />
            {saved.length > 0 && <span className="header-count">{saved.length}</span>}
          </button>
          <span className="avatar avatar-lg" aria-hidden="true">夜</span>
        </div>
      </header>

      <div className="shell">
        <aside className="rail" aria-label="Browse">
          {RAIL.map(item => (
            <button key={item.key} className={railKey === item.key ? "rail-item active" : "rail-item"} aria-current={railKey === item.key ? "page" : undefined} onClick={() => (item.key === "watchlist" ? (setTab("Watchlist"), setQ("")) : browse(item.sort))}>
              <span className="rail-icon">
                <item.icon size={21} fill={railKey === item.key && item.key !== "discover" ? "currentColor" : "none"} aria-hidden="true" />
                {item.key === "watchlist" && saved.length > 0 && <span className="rail-count">{saved.length}</span>}
              </span>
              <span>{item.label}</span>
            </button>
          ))}
        </aside>

        <main className="content">
          {tab === "Discover" && !q && (
<section className="hero" aria-roledescription="carousel" aria-label="Featured anime">
<div className="hero-stage">
<button key={hero.id} className="hero-media" onClick={() => open(hero)} aria-label={"Play " + hero.name} style={heroImage ? undefined : { background: "linear-gradient(155deg,#3a3a3a,#141414)" }}>
{heroImage && <img src={heroImage} alt="" />}
{!heroImage && <span className="hero-art" aria-hidden="true">夜</span>}
<span className="thumb-badge hero-badge">
<Star size={11} fill="currentColor" aria-hidden="true" /> {hero.vote_average.toFixed(1)}
</span>
<span className="thumb-open hero-open" aria-hidden="true">
<Play size={26} fill="currentColor" />
</span>
</button>
{featuredPool.length > 1 && (
<>
<button className="hero-arrow prev" aria-label="Previous featured anime" onClick={() => setHeroIndex(i => (i - 1 + featuredPool.length) % featuredPool.length)}><ChevronLeft size={22} aria-hidden="true" /></button>
<button className="hero-arrow next" aria-label="Next featured anime" onClick={() => setHeroIndex(i => (i + 1) % featuredPool.length)}><ChevronRight size={22} aria-hidden="true" /></button>
</>
)}
</div>
<div className="hero-copy">
<p className="eyebrow">Featured · {String(heroIndex % featuredPool.length + 1).padStart(2, "0")} / {String(featuredPool.length).padStart(2, "0")}</p>
<h1 key={hero.id}>{hero.name}</h1>
<div className="hero-meta">
<span className="meta-rating">
<Star size={13} fill="currentColor" aria-hidden="true" /> {hero.vote_average.toFixed(1)}
</span>
{hero.first_air_date && <span>{hero.first_air_date.slice(0, 4)}</span>}
{hero.number_of_seasons ? <span>{hero.number_of_seasons} season{hero.number_of_seasons === 1 ? "" : "s"}</span> : null}
{hero.genres?.slice(0, 2).map(g => (
<span key={g.id}>{g.name}</span>
))}
</div>
<p className="synopsis" key={hero.id + "-overview"}>{hero.overview}</p>
<div className="actions">
<button className="btn btn-primary" onClick={() => open(hero)}>
<Play size={18} fill="currentColor" aria-hidden="true" /> Play
</button>
<button className="btn btn-ghost" aria-pressed={isSaved(hero)} onClick={() => save(hero)}>
{isSaved(hero) ? <Check size={18} aria-hidden="true" /> : <Plus size={18} aria-hidden="true" />}
{isSaved(hero) ? "Saved" : "Watchlist"}
</button>
</div>
{featuredPool.length > 1 && (
<div className="hero-dots" role="tablist" aria-label="Featured anime">
{featuredPool.map((a, i) => (
<button key={a.id} role="tab" aria-selected={(heroIndex % featuredPool.length) === i} className={(heroIndex % featuredPool.length) === i ? "hero-dot active" : "hero-dot"} onClick={() => setHeroIndex(i)}>
<span>{a.name}</span>
</button>
))}
</div>
)}
</div>
</section>
          )}

          <section className="catalog" id="catalog">
            <div className="browse-bar">
              <div className="chips" role="group" aria-label="Sort catalog">
                {SORTS.map(([value, label]) => (
                  <button
                    key={value}
                    className={tab === "Discover" && sort === value ? "selected" : ""}
                    aria-pressed={tab === "Discover" && sort === value}
                    onClick={() => browse(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
<div className="category-chips" role="group" aria-label="Browse by category">
{CATEGORIES.map(([value, label]) => (
<button
key={value || "all"}
className={tab === "Discover" && genre === value ? "selected" : ""}
aria-pressed={tab === "Discover" && genre === value}
onClick={() => pickCategory(value)}
>
{label}
</button>
))}
</div>
              <button
                className="watchlist-shortcut"
                onClick={() => {
                  setTab("Watchlist");
                  setQ("");
                }}
              >
                <Bookmark size={16} aria-hidden="true" /> Watchlist
                <span>{saved.length} saved</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="section-heading">
              <div>
                <h2>{heading}</h2>
                <p className="section-description">{blurb}</p>
              </div>
              {tab === "Discover" && (
                <select aria-label="Sort anime" value={sort} onChange={e => setSort(e.target.value)}>
                  <option value="popularity.desc">Popular now</option>
                  <option value="vote_average.desc">Top rated</option>
                  <option value="first_air_date.desc">Newest releases</option>
                </select>
              )}
            </div>

            {status && <p className="status" role="status">{status}</p>}

            <div className="grid">
              {shown.map((a, i) => (
                <article key={a.id} className="card">
                  <button
                    className="thumb"
                    aria-label={"Explore " + a.name}
                    onClick={() => open(a)}
                    style={thumbSrc(a) ? undefined : { background: `linear-gradient(155deg, hsl(${i * 37 % 360} 0% 26%), hsl(${i * 37 % 360} 0% 9%))` }}
                  >
                    {thumbSrc(a) ? (
                      <img loading="lazy" src={thumbSrc(a)} alt="" />
                    ) : (
                      <span className="thumb-art" aria-hidden="true">{posterGlyphs[i % 6]}</span>
                    )}
                    <span className="thumb-open" aria-hidden="true">
                      <Play size={22} fill="currentColor" />
                    </span>
                    <span className="thumb-badge">
                      <Star size={11} fill="currentColor" aria-hidden="true" /> {a.vote_average.toFixed(1)}
                    </span>
                  </button>
                  <button
                    className="save-button"
                    aria-pressed={isSaved(a)}
                    aria-label={(isSaved(a) ? "Remove from watchlist: " : "Add to watchlist: ") + a.name}
                    onClick={() => save(a)}
                  >
                    {isSaved(a) ? <Check size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
                  </button>
                  <div className="card-body">
                    <span className="avatar" aria-hidden="true">{posterGlyphs[(i + 1) % 6]}</span>
                    <div className="card-copy">
                      <button className="card-title" onClick={() => open(a)}>{a.name}</button>
                      <p className="card-meta">{a.first_air_date?.slice(0, 4) || "Anime"} · Series</p>
                    </div>
                  </div>
                </article>
              ))}
            </div>

            {!shown.length && (
              <div className="empty">
                <span className="empty-mark" aria-hidden="true">夜</span>
                <h3>{tab === "Watchlist" ? "Your next watch starts here" : "No matches yet"}</h3>
                <p>{tab === "Watchlist" ? "Tap + on any series to keep it here for later." : "Try a different title or a shorter search."}</p>
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    setQ("");
                    setTab("Discover");
                  }}
                >
                  Browse anime <ArrowRight size={16} aria-hidden="true" />
                </button>
              </div>
            )}
          </section>

          <footer>
            <Link className="brand" href="/" aria-label="Yoru home">
              <span className="brand-mark" aria-hidden="true">夜</span>
              <b>yoru</b>
            </Link>
            <p className="footer-line">A little escape. A whole new world.</p>
            <p className="footer-credit">
              Catalog powered by <a href="https://www.themoviedb.org">TMDB</a>. This product uses the TMDB API but is not endorsed or certified by TMDB.
            </p>
          </footer>
        </main>
      </div>

{selected && (
<div className="overlay detail-overlay playback-overlay" onClick={closeWatch}>
<section ref={dialogRef} className="dialog series-detail watch-screen" role="dialog" aria-modal="true" aria-label={"Watching " + selected.name} onClick={e => e.stopPropagation()}>
{episode ? watchScreen : !demo && (!episodeStatus || episodeStatus.startsWith("Loading")) ? (
<div className="watch-skeleton" role="status" aria-label={"Loading " + selected.name}>
<div className="watch-skel-grid">
<div className="watch-skel-main">
<div className="skel skel-player" />
<div className="skel skel-line skel-title" />
<div className="skel skel-line skel-subtitle" />
<div className="watch-skel-row">
<div className="skel skel-avatar" />
<div className="skel skel-line skel-channel" />
<div className="skel skel-pill" />
<div className="skel skel-pill wide" />
<div className="skel skel-pill" />
</div>
<div className="skel skel-line skel-about" />
</div>
<aside className="watch-skel-side">
<div className="watch-skel-side-head">
<div className="skel skel-line skel-label" />
<div className="skel skel-pill" />
</div>
{[0, 1, 2, 3, 4, 5].map(i => (
<div className="watch-skel-ep" key={i}>
<div className="skel skel-thumb" />
<div className="watch-skel-ep-copy">
<div className="skel skel-line skel-ep-title" />
<div className="skel skel-line skel-ep-meta" />
</div>
</div>
))}
</aside>
</div>
<div className="watch-skel-related">
<div className="skel skel-line skel-heading" />
<div className="watch-skel-cards">
{[0, 1, 2, 3].map(i => (
<div className="watch-skel-card" key={i}>
<div className="skel skel-card-thumb" />
<div className="skel skel-line skel-card-title" />
<div className="skel skel-line skel-card-meta" />
</div>
))}
</div>
</div>
<span className="sr-only">{selected.name} — loading episodes…</span>
</div>
) : (
<div className="watch-empty" role="status">
<h2>{selected.name}</h2>
<p>{demo ? "Episodes are unavailable while the preview catalog is offline." : episodeStatus || "No episodes available for this season."}</p>
<button className="btn btn-ghost" onClick={closeWatch}>Back to browse</button>
</div>
)}
</section>
</div>
)}
    </div>
  );
}
