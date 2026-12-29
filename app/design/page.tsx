"use client";
// Standalone demo for the Yoru UI kit (components/yoru-ui). No Yoru APIs —
// everything is sample data, so this page also works as copy-paste docs.
import { useEffect, useRef, useState } from "react";
import { Bookmark, Clock, Compass, TrendingUp } from "lucide-react";
import {
  AppHeader, Button, CardGrid, Chips, EmptyState, EpisodeList, HeaderIconButton, HeroCarousel, MediaCard, Rail,
  RelatedList, SectionHeading, Select, SkipLink, VideoPlayer, WatchInfo, WatchLayout, WatchSkeleton, YoruRoot,
  type YoruEpisode, type YoruMedia, type YoruNavItem, type YoruSource,
} from "../../components/yoru-ui";

const CATEGORIES = [
  { value: "", label: "All" },
  { value: "action", label: "Action & Adventure" },
  { value: "scifi", label: "Sci-Fi & Fantasy" },
  { value: "comedy", label: "Comedy" },
  { value: "drama", label: "Drama" },
  { value: "mystery", label: "Mystery" },
  { value: "crime", label: "Crime" },
  { value: "kids", label: "Kids" },
  { value: "war", label: "War & Politics" },
];

const SORTS = [
  { value: "popular", label: "Trending" },
  { value: "rated", label: "Top rated" },
  { value: "latest", label: "Latest releases" },
];

const GLYPHS = ["夜", "刃", "呪", "旅", "海", "夢"];

const TITLES: YoruMedia[] = [
  { id: 1, title: "Attack on Titan", rating: 8.7, facts: ["2013", "4 seasons", "Action & Adventure", "Drama"], overview: "Humanity fights for survival behind enormous walls against man-eating titans. A young recruit discovers the truth about the world beyond the walls." },
  { id: 2, title: "Demon Slayer", rating: 8.6, facts: ["2019", "4 seasons", "Action & Adventure", "Sci-Fi & Fantasy"], overview: "A kind-hearted boy becomes a demon slayer to avenge his family and cure his sister, who was turned into a demon." },
  { id: 3, title: "Frieren: Beyond Journey's End", rating: 8.9, facts: ["2023", "1 season", "Sci-Fi & Fantasy", "Drama"], overview: "An elven mage who outlived her hero companions sets out on a new journey to understand the humans she once travelled with." },
  { id: 4, title: "Jujutsu Kaisen", rating: 8.6, facts: ["2020", "2 seasons", "Action & Adventure"], overview: "A student swallows a cursed talisman and joins a secret school of sorcerers to hunt down the curse he now carries." },
  { id: 5, title: "One Piece", rating: 8.7, facts: ["1999", "21 seasons", "Action & Adventure", "Comedy"], overview: "Monkey D. Luffy sails the Grand Line with his pirate crew in search of the legendary treasure that will make him King of the Pirates." },
  { id: 6, title: "Spy × Family", rating: 8.5, facts: ["2022", "2 seasons", "Comedy", "Kids"], overview: "A master spy, an assassin and a telepathic child form a fake family to keep the peace — without knowing each other's secrets." },
  { id: 7, title: "Chainsaw Man", rating: 8.4, facts: ["2022", "1 season", "Action & Adventure"], overview: "A broke devil hunter merges with a chainsaw devil and is recruited by a government agency to hunt demons." },
  { id: 8, title: "Vinland Saga", rating: 8.7, facts: ["2019", "2 seasons", "Action & Adventure", "Drama"], overview: "A young Viking seeks revenge for his father's death, and later searches for a land of peace beyond the sea." },
  { id: 9, title: "Bocchi the Rock!", rating: 8.4, facts: ["2022", "1 season", "Comedy"], overview: "A painfully shy guitarist joins a high-school band and slowly learns to make friends." },
  { id: 10, title: "Death Note", rating: 8.6, facts: ["2006", "1 season", "Mystery", "Crime"], overview: "A brilliant student finds a notebook that kills anyone whose name is written in it, and a detective sets out to catch him." },
  { id: 11, title: "Mob Psycho 100", rating: 8.5, facts: ["2016", "3 seasons", "Action & Adventure", "Comedy"], overview: "A quiet middle schooler with overwhelming psychic powers tries to live an ordinary life." },
  { id: 12, title: "Made in Abyss", rating: 8.4, facts: ["2017", "2 seasons", "Sci-Fi & Fantasy", "Mystery"], overview: "A girl and a robot boy descend into a vast, beautiful and dangerous abyss to find her missing mother." },
];

const EPISODES: YoruEpisode[] = [
  { id: "e1", number: 1, title: "To You, in 2000 Years", runtime: 24, subtitle: "Yoru · 2023" },
  { id: "e2", number: 2, title: "That Day", runtime: 24, subtitle: "Yoru · 2023" },
  { id: "e3", number: 3, title: "A Dim Light Amid Despair", runtime: 24, subtitle: "Yoru · 2023" },
  { id: "e4", number: 4, title: "The Night the Training Begins", runtime: 24, subtitle: "Yoru · 2023" },
  { id: "e5", number: 5, title: "First Battle", runtime: 24, subtitle: "Yoru · 2023" },
  { id: "e6", number: 6, title: "The World the Girl Saw", runtime: 24, subtitle: "Yoru · 2023" },
  { id: "e7", number: 7, title: "Small Blade", runtime: 24, subtitle: "Yoru · 2023" },
  { id: "e8", number: 8, title: "I Can Hear His Heartbeat", runtime: 24, subtitle: "Yoru · 2023" },
];

const SEASONS = [
  { value: 1, label: "Season 1 (25 EP)" },
  { value: 2, label: "Season 2 (12 EP)" },
  { value: 3, label: "Season 3 (22 EP)" },
];

const SAMPLE_VTT =
  "WEBVTT\n\n00:00:00.500 --> 00:00:04.000\nWelcome to the Yoru UI demo player.\n\n00:00:04.200 --> 00:00:08.000\nSwitch servers and subtitles from the corner controls.\n";

function sampleSources(): YoruSource[] {
  const subtitle = { id: "en", label: "English · Demo track", language: "en", url: URL.createObjectURL(new Blob([SAMPLE_VTT], { type: "text/vtt" })) };
  return [
    {
      id: "demo-mp4",
      name: "Demo server · MP4",
      description: "Auto",
      format: "mp4",
      url: "https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4",
      subtitles: [subtitle],
    },
    {
      id: "offline",
      name: "Offline server",
      description: "Shows failover",
      format: "mp4",
      url: "https://invalid.invalid/offline.mp4",
      subtitles: [subtitle, { id: "pt", label: "Português · Demo track", language: "pt", url: subtitle.url }],
    },
  ];
}

const NAV: YoruNavItem[] = [
  { key: "discover", label: "Discover", icon: <Compass size={21} aria-hidden="true" /> },
  { key: "watchlist", label: "Watchlist", icon: <Bookmark size={21} aria-hidden="true" />, count: 2 },
  { key: "top", label: "Top rated", icon: <TrendingUp size={21} aria-hidden="true" /> },
  { key: "latest", label: "Latest", icon: <Clock size={21} aria-hidden="true" /> },
];

export default function DesignDemo() {
  const [section, setSection] = useState<"home" | "watch" | "skeleton">("home");
  const [sort, setSort] = useState<string>("popular");
  const [category, setCategory] = useState<string>("");
  const [season, setSeason] = useState<number>(1);
  const [episodeId, setEpisodeId] = useState<string | number>("e2");
  const [liked, setLiked] = useState(false);
  const [disliked, setDisliked] = useState(false);
  const [savedIds, setSavedIds] = useState<Array<string | number>>([2]);
  const [sources, setSources] = useState<YoruSource[]>([]);
  const started = useRef(false);

  // Demo chrome styles: injected once from a string so no styled-jsx support is needed.
  useEffect(() => {
    const tag = document.createElement("style");
    tag.dataset.yoruDemo = "";
    tag.textContent = DEMO_CSS;
    document.head.appendChild(tag);
    return () => {
      tag.remove();
    };
  }, []);

  // Create the blob-URL subtitle once, when the watch demo is first shown.
  useEffect(() => {
    if (section === "watch" && !started.current) {
      started.current = true;
      setSources(sampleSources());
    }
  }, [section]);

  const toggleSave = (id: string | number) => setSavedIds((list) => (list.includes(id) ? list.filter((item) => item !== id) : [...list, id]));
  const activeIndex = Math.max(0, EPISODES.findIndex((item) => item.id === episodeId));
  const activeEpisode = EPISODES[activeIndex];
  const nextEpisode = EPISODES[activeIndex + 1];
  const heroItems = TITLES.slice(0, 6);
  const cardItems = sort === "rated" ? [...TITLES].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0)) : TITLES;

  return (
    <YoruRoot full>
      <div id="top" />
      <SkipLink href="#content">Skip to content</SkipLink>
      <AppHeader
        brandName="yoru"
        onSearch={() => setSection("home")}
        searchPlaceholder="Search anime"
        scrollToId="content"
        actions={<HeaderIconButton icon={<Bookmark size={20} aria-hidden="true" />} label={`Watchlist, ${savedIds.length} saved`} count={savedIds.length} />}
      />

      <div className="design-tabs" role="tablist" aria-label="Demo sections">
        {([["home", "Home"], ["watch", "Watch page"], ["skeleton", "Watch skeleton"]] as const).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={section === key} className={section === key ? "is-on" : ""} onClick={() => setSection(key)}>
            {label}
          </button>
        ))}
      </div>

      {section === "home" && (
        <div className="yoru-shell">
          <Rail items={NAV} active="discover" />
          <main className="yoru-content" id="content">
            <HeroCarousel
              items={heroItems}
              savedIds={savedIds}
              onToggleSave={(media) => toggleSave(media.id)}
              onPlay={() => {
                setEpisodeId("e1");
                setSection("watch");
              }}
            />

            <section aria-label="Catalog">
              <div className="yoru-browse-bar">
                <Chips items={SORTS} value={sort} onChange={setSort} label="Sort catalog" />
                <Select
                  aria-label="Sort order"
                  value={sort}
                  onChange={setSort}
                  options={[{ value: "popular", label: "Popular now" }, { value: "rated", label: "Top rated" }, { value: "latest", label: "Newest releases" }]}
                />
                <Chips items={CATEGORIES} value={category} onChange={setCategory} variant="pill" scroll label="Browse by category" />
              </div>

              <SectionHeading title="Trending now" description="Great stories, all in one place. Pick any series and it starts playing.">
                <Select aria-label="Sort titles" value={sort} onChange={setSort} options={[{ value: "popular", label: "Popular now" }, { value: "rated", label: "Top rated" }, { value: "latest", label: "Newest releases" }]} />
              </SectionHeading>

              <div className="design-panels">
                <div className="design-col">
                  <p className="design-label">Card grid — MediaCard</p>
                  <CardGrid>
                    {cardItems.slice(0, 8).map((media, i) => (
                      <MediaCard key={media.id} media={media} glyph={GLYPHS[i % GLYPHS.length]} saved={savedIds.includes(media.id)} onToggleSave={() => toggleSave(media.id)} onOpen={() => { setEpisodeId("e1"); setSection("watch"); }} />
                    ))}
                  </CardGrid>
                </div>
                <div className="design-col">
                  <p className="design-label">Buttons, chips &amp; empty state</p>
                  <div className="design-row">
                    <Button>Play</Button>
                    <Button variant="ghost">Watchlist</Button>
                    <Button variant="ghost" pressed>Saved</Button>
                    <Button size="sm">Small</Button>
                    <Button disabled>Disabled</Button>
                  </div>
                  <div className="design-row">
                    <Chips items={SORTS} value={sort} onChange={setSort} />
                  </div>
                  <div className="design-row">
                    <Chips items={CATEGORIES.slice(0, 5)} value={category} onChange={setCategory} variant="pill" />
                  </div>
                  <EmptyState title="Nothing here yet" text="Saved series will show up in this list.">
                    <Button variant="ghost">Browse catalog</Button>
                  </EmptyState>
                </div>
              </div>
            </section>
          </main>
        </div>
      )}

      {section === "watch" && (
        <div className="yoru-watch-page" id="content">
          <WatchLayout
            side={<EpisodeList episodes={EPISODES} activeId={episodeId} onSelect={(episode) => setEpisodeId(episode.id)} seasons={SEASONS} season={season} onSeasonChange={setSeason} />}
          >
            <VideoPlayer
              key={season}
              seriesName="Attack on Titan"
              title={activeEpisode.title}
              season={season}
              episode={activeEpisode.number}
              sources={sources}
              next={nextEpisode ? { number: nextEpisode.number, title: nextEpisode.title } : null}
              onNext={() => nextEpisode && setEpisodeId(nextEpisode.id)}
              onClose={() => setSection("home")}
              storageKey="yoru-ui-demo"
            />
            <WatchInfo
              title="Attack on Titan"
              meta={`S${season} · E${activeEpisode.number} · ${activeEpisode.runtime} min`}
              channelMeta={`${EPISODES.length} episodes · 2013`}
              liked={liked}
              disliked={disliked}
              saved={savedIds.includes(1)}
              onLike={() => { setLiked((value) => !value); setDisliked(false); }}
              onDislike={() => { setDisliked((value) => !value); setLiked(false); }}
              onSave={() => toggleSave(1)}
              onShare={() => { navigator.clipboard?.writeText(location.href).catch(() => {}); }}
              summary="24 min · 2013 · 8.7 rating"
              lead={activeEpisode.title + ": a sample episode blurb shown first when the box is opened."}
              description={TITLES[0].overview}
              tags={["Action & Adventure", "Drama"]}
              credits="Cast: Yuki Kaji, Marina Inoue, Josh Grelle"
            />
          </WatchLayout>
          <section className="yoru-related" aria-label="Related">
            <h2>Related anime</h2>
            <RelatedList items={TITLES.slice(1)} onOpen={(media) => console.log("open", media.id)} />
          </section>
        </div>
      )}

      {section === "skeleton" && <WatchSkeleton episodes={5} cards={4} />}
    </YoruRoot>
  );
}

// Demo-page-only styles (the kit itself needs none of these).
const DEMO_CSS = `
        .design-tabs { display: flex; gap: 8px; flex-wrap: wrap; padding: 12px 24px; border-bottom: 1px solid var(--yoru-line); background: var(--yoru-bg); }
        .design-tabs button { height: 32px; padding: 0 14px; border: 1px solid var(--yoru-line-2); border-radius: 999px; background: transparent; color: var(--yoru-muted); font: 500 13px var(--yoru-font); cursor: pointer; transition: background .15s, color .15s, border-color .15s; }
        .design-tabs button:hover { color: var(--yoru-text); border-color: #666; }
        .design-tabs button.is-on { background: var(--yoru-accent); border-color: var(--yoru-accent); color: var(--yoru-accent-ink); }
        .design-panels { display: grid; gap: 32px; }
        .design-col { min-width: 0; }
        .design-label { margin: 0 0 12px; font-size: 12px; font-weight: 600; letter-spacing: .06em; text-transform: uppercase; color: var(--yoru-muted); }
        .design-row { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 16px; }
      `;
