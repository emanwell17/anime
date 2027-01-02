export const DEFAULT_API_BASE = 'https://anivexa-api.pxxl.pro/';
const MAPPING_URL = 'https://raw.githubusercontent.com/Fribb/anime-lists/master/anime-list-full.json';
type Mapping = { type?: string; anilist_id?: number; themoviedb_id?: { tv?: number }; season?: { tmdb?: number; tvdb?: number }; episode_offset?: { tmdb?: number; tvdb?: number }; imdb_id?: string[] };
type EpisodeRow = { episode?: string; seasonNumber?: number; episodeNumber?: number; airDate?: string; airdate?: string; tvdbId?: number };
type EpisodeMap = { episodes?: Record<string, EpisodeRow> };
let mappingCache: { data: Mapping[]; expires: number } | undefined;
let mappingPending: Promise<Mapping[]> | undefined;
const episodeCache = new Map<number, { expires: number; data: Promise<EpisodeMap> }>();
const ymd = (value?: string) => (value || '').slice(0, 10) || (value || '');
async function episodeMap(anilistId: number, fetcher: typeof fetch): Promise<EpisodeMap> {
  const cached = episodeCache.get(anilistId);
  if (fetcher === fetch && cached && cached.expires > Date.now()) return cached.data;
  const load = async () => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await fetcher(`https://api.ani.zip/mappings?anilist_id=${anilistId}`, { signal: AbortSignal.timeout(10000) });
        if (!response.ok) throw Error('Mapping lookup unavailable');
        const data = await response.json() as EpisodeMap;
        if (!data.episodes || typeof data.episodes !== 'object') throw Error('Invalid episode mapping');
        const values = Object.values(data.episodes);
        const dated = new Map<string, string>();
        for (const value of values) {
          if (value.seasonNumber && value.episodeNumber && ymd(value.airDate || value.airdate)) dated.set(`${value.seasonNumber}-${value.episodeNumber}`, ymd(value.airDate || value.airdate));
        }
        const byTvdb = new Map<string, string>();
        for (const value of values) { const date = ymd(value.airDate || value.airdate); if (value.tvdbId && date) byTvdb.set(String(value.tvdbId), date); }
        // ani.zip occasionally ships rows without dates; borrow the date from the sibling row for the same season/episode or TVDB id.
        for (const value of values) {
          if (ymd(value.airDate || value.airdate)) continue;
          const date = dated.get(`${value.seasonNumber}-${value.episodeNumber}`) || byTvdb.get(String(value.tvdbId || ''));
          if (date && !date.startsWith('undefined')) value.airDate = date;
        }
        // Keep only matching fields, not full episode descriptions and images.
        return { episodes: Object.fromEntries(Object.entries(data.episodes).map(([number, value]) => [number, { episode: value.episode, seasonNumber: value.seasonNumber, episodeNumber: value.episodeNumber, airDate: value.airDate, airdate: value.airdate }])) };
      } catch { if (attempt === 2) throw Error('Mapping lookup unavailable'); }
    }
    throw Error('Mapping lookup unavailable');
  };
  const data = load();
  if (fetcher === fetch) {
    if (episodeCache.size >= 24) episodeCache.delete(episodeCache.keys().next().value!);
    episodeCache.set(anilistId, { expires: Date.now() + 15 * 60000, data });
    data.catch(() => { if (episodeCache.get(anilistId)?.data === data) episodeCache.delete(anilistId); });
  }
  return data;
}
async function mappings(fetcher: typeof fetch) {
  if (fetcher !== fetch) return readMappings(fetcher);
  if (mappingCache && mappingCache.expires > Date.now()) return mappingCache.data;
  if (!mappingPending) mappingPending = readMappings(fetcher).then(data => { mappingCache = { data, expires: Date.now() + 3600000 }; return data; }).finally(() => { mappingPending = undefined; });
  return mappingPending;
}
async function readMappings(fetcher: typeof fetch): Promise<Mapping[]> {
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const response = await fetcher(MAPPING_URL, { signal: AbortSignal.timeout(15000) });
      if (!response.ok) throw Error('bad status');
      const data = await response.json();
      if (Array.isArray(data)) return data;
    } catch {}
  }
  throw Error('Anime ID mapping is temporarily unavailable. Please retry.');
}

type ResolvedEpisode = { anilistId: number; episode: number; imdbId?: string };

// Kitsu is only consulted when ani.zip has no episode rows for an AniList entry (it usually lists the episode count).
const kitsuCache = new Map<number, { expires: number; data: Promise<EpisodeRow[]> }>();
const kitsuHeaders = { accept: 'application/vnd.api+json' };
async function kitsuEpisodes(anilistId: number, fetcher: typeof fetch): Promise<EpisodeRow[]> {
  const cached = kitsuCache.get(anilistId);
  if (fetcher === fetch && cached && cached.expires > Date.now()) return cached.data;
const load = async () => {
  try {
    // Kitsu exposes AniList mappings; the mapping's "item" relationship points at the Kitsu anime (include=item gives its id directly).
    const lookup = await fetcher(`https://kitsu.io/api/edge/mappings?filter[externalSite]=anilist%2Fanime&filter[externalId]=${anilistId}&include=item&page[limit]=1`, { headers: kitsuHeaders, signal: AbortSignal.timeout(7000) });
    if (!lookup.ok) return [];
    const mapping = await lookup.json() as { data?: { relationships?: { item?: { data?: { id?: string | number } } } }[]; included?: { id?: string | number; type?: string }[] };
    const itemId = mapping.data?.[0]?.relationships?.item?.data?.id ?? mapping.included?.find(entry => entry.type === 'anime')?.id;
    const kitsuId = itemId === undefined ? undefined : String(itemId);
    if (!kitsuId || !/^\d+$/.test(kitsuId)) return [];
    // Kitsu caps pages at 20 episodes; walk the offsets until a page comes back short or empty.
    const rows: EpisodeRow[] = [];
    for (let offset = 0; offset < 400; offset += 20) {
      const response = await fetcher(`https://kitsu.io/api/edge/anime/${kitsuId}/episodes?page[limit]=20&page[offset]=${offset}`, { headers: kitsuHeaders, signal: AbortSignal.timeout(8000) });
      if (!response.ok) break;
      const data = await response.json() as { data?: { attributes?: { number?: number; airdate?: string } }[] };
      const page = data.data || [];
      for (const item of page) {
        const number = item.attributes?.number;
        const airDate = item.attributes?.airdate;
        if (typeof number === 'number' && airDate) rows.push({ episode: String(number), airDate });
      }
      if (page.length < 20) break;
    }
    return rows;
  } catch { return []; }
};
  const data = load();
  if (fetcher === fetch) {
    if (kitsuCache.size >= 48) kitsuCache.delete(kitsuCache.keys().next().value!);
    kitsuCache.set(anilistId, { expires: Date.now() + 6 * 3600000, data });
    data.then(rows => { if (!rows.length && kitsuCache.get(anilistId)?.data === data) kitsuCache.delete(anilistId); }).catch(() => {});
  }
  return data;
}
type MappingEntry = { index: number; entry: Mapping };
type MatchOptions = { season: number; episode: number; airDate?: string; date?: string; seasonOffset?: number };
type DatedRow = { number: number; date: string; seasonNumber?: number; episodeNumber?: number };
const imdbOf = (entry: Mapping) => entry.imdb_id?.find(id => /^tt\d+$/.test(id));
function unique(items: ResolvedEpisode[]): ResolvedEpisode | 'ambiguous' | null {
  const map = new Map<string, ResolvedEpisode>();
  for (const item of items) map.set(item.anilistId + ':' + item.episode, item);
  return map.size === 1 ? [...map.values()][0] : map.size > 1 ? 'ambiguous' : null;
}
async function datedRows(entry: Mapping, fetcher: typeof fetch): Promise<DatedRow[]> {
  const rows = rowsOf(await episodeMap(entry.anilist_id!, fetcher));
  if (rows.length) return rows;
  // Some installments (a final cour not yet listed on ani.zip) still carry episode numbers and dates on Kitsu.
  return (await kitsuEpisodes(entry.anilist_id!, fetcher))
    .map(row => ({ number: Number(row.episode), date: ymd(row.airDate) }))
    .filter(row => Number.isSafeInteger(row.number) && row.number >= 1 && /^\d{4}-\d{2}-\d{2}$/.test(row.date));
}
function rowsOf(map: EpisodeMap): DatedRow[] {
  return Object.entries(map.episodes || {})
    .map(([key, value]) => ({ number: Number(value.episode || key), date: ymd(value.airDate || value.airdate), seasonNumber: value.seasonNumber, episodeNumber: value.episodeNumber }))
    .filter(row => Number.isSafeInteger(row.number) && row.number >= 1 && /^\d{4}-\d{2}-\d{2}$/.test(row.date));
}
/**
 * Match a TMDB episode against mapping entries.
 * - date: match only by air date (places an episode inside a season that spans several installments).
 * - seasonOffset: -1 for TMDB seasons that nobody maps directly; the AniList season then counts from zero.
 */
async function matchEntries(entries: MappingEntry[], options: MatchOptions, fetcher: typeof fetch): Promise<{ items: ResolvedEpisode[]; loaded: number }> {
  const { season, episode, airDate, date, seasonOffset = 0 } = options;
  const items: ResolvedEpisode[] = [];
  let loaded = 0;
  await Promise.all(entries.map(async ({ entry }) => {
    const expected = episode - (entry.episode_offset?.tmdb || 0);
    try {
      const rows = await datedRows(entry, fetcher);
      loaded++;
      const push = (number: number) => items.push({ anilistId: entry.anilist_id!, episode: number, imdbId: imdbOf(entry) });
      if (date !== undefined) {
        for (const row of rows) if (row.date === date) push(row.number);
        return;
      }
      for (const row of rows) {
        const coords = !!row.seasonNumber && !!row.episodeNumber;
        const hit = coords ? row.seasonNumber === season + seasonOffset && row.episodeNumber === expected : seasonOffset === 0 && row.number === expected;
        if (hit) push(row.number);
      }
      if (airDate) for (const row of rows) if (row.date === airDate) push(row.number);
    } catch {}
  }));
  return { items, loaded };
}
async function anilistSeason(ids: number[], fetcher: typeof fetch) {
  const query = `query ($ids: [Int]) { Page(perPage: 50) { media(id_in: $ids, type: ANIME) { id episodes format } } }`;
  const response = await fetcher('https://graphql.anilist.co', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify({ query, variables: { ids } }), signal: AbortSignal.timeout(8000) });
  if (!response.ok) return [];
  const data = await response.json() as { data?: { Page?: { media?: { id: number; episodes?: number | null; format?: string }[] } } };
  return data.data?.Page?.media || [];
}

export async function resolveAnimeEpisode(seriesId: number, season: number, episode: number, airDate?: string, fetcher: typeof fetch = fetch): Promise<ResolvedEpisode> {
  const all = await mappings(fetcher);
  const valid = (entry: Mapping) => Number.isSafeInteger(entry.anilist_id) && entry.anilist_id! > 0;
  const forSeries = all.map((entry, index) => ({ index, entry })).filter(({ entry }) => Number(entry.themoviedb_id?.tv) === seriesId && valid(entry));
  const exact = forSeries.filter(({ entry }) => entry.season?.tmdb === season);
  const ambiguous = () => Error('This episode could not be matched reliably. Please try another episode.');

  // 1. The TMDB season maps straight to AniList entries.
  if (exact.length) {
    const direct = await matchEntries(exact.slice(0, 12), { season, episode, airDate }, fetcher);
    if (!direct.loaded) throw Error('Anime ID mapping is temporarily unavailable. Please retry.');
    const match = unique(direct.items);
    if (match && typeof match === 'object') return match;
    // 1b. An installment explicitly offset to cover this episode (e.g. a later part merged into the TMDB season): match it by the episode's own air date.
    if (airDate) {
      const offsetEntries = exact.slice(0, 40).filter(({ entry }) => {
        const end = entry.episode_offset?.tmdb || 0;
        return end > 0 && episode >= Math.max(1, end - 199) && episode <= end;
      }).sort((x, y) => (x.entry.episode_offset!.tmdb! - y.entry.episode_offset!.tmdb!));
      for (const { entry } of offsetEntries) {
        const hit = await matchEntries([{ index: 0, entry }], { season, episode, airDate, date: airDate }, fetcher);
        const found = unique(hit.items);
        if (found && typeof found === 'object') return found;
      }
    }

    // 2. Several installments share this TMDB season (split cour, remakes, sequels merged into one season).
    //    Order them by air date: whichever installment's dates cover the others' dates is the full-season numbering on AniList.
    const parts = await Promise.all(exact.slice(0, 8).map(async ({ index, entry }) => {
      const weekend = await datedRows(entry, fetcher).catch(() => [] as DatedRow[]);
      return { index, entry, rows: weekend.filter(row => !row.seasonNumber || row.seasonNumber === season) };
    }));
    const dated = parts.filter(part => part.rows.length).sort((a, b) => a.rows[0].date.localeCompare(b.rows[0].date) || a.index - b.index);
    type Seq = { entry: MappingEntry; episode: number };
    const sequence: Seq[] = [];
    if (dated.length) {
      const dateSet = (part: typeof dated[number]) => new Set(part.rows.map(row => row.date));
      const containers = dated.filter(part => { const own = dateSet(part); return dated.some(other => other !== part && other.rows.every(row => own.has(row.date))); });
      if (containers.length) {
        // Whole-season numbering: take the container with the most unique episodes; fill in TMDB-only episodes around it by date.
        const container = [...containers].sort((a, b) => new Set(b.rows.map(row => row.date)).size - new Set(a.rows.map(row => row.date)).size || a.index - b.index)[0];
        const known = new Map(container.rows.map(row => [row.date, row.number]));
        const extras = new Map<string, MappingEntry>();
        for (const part of dated) if (part !== container) for (const row of part.rows) if (!known.has(row.date) && !extras.has(row.date)) extras.set(row.date, { index: part.index, entry: part.entry });
        const entries = new Map<string, Seq>();
        for (const row of container.rows) entries.set(row.date, { entry: container, episode: row.number });
        for (const [date, entry] of extras) entries.set(date, { entry, episode: 0 });
        const timeline = [...entries.keys()].sort();
        let previous = 0;
        for (const date of timeline) {
          const item = entries.get(date)!;
          const episodeNumber = item.episode || previous + 1;
          sequence.push({ entry: item.entry, episode: episodeNumber });
          previous = episodeNumber;
        }
        const hit = sequence[episode - 1];
        if (hit) return { anilistId: hit.entry.entry.anilist_id!, episode: hit.episode, imdbId: imdbOf(hit.entry.entry) };
        throw ambiguous();
      }
      // No container: the first installment opens the season; later ones continue after it by date.
      const base = dated[0];
      for (const row of base.rows) sequence.push({ entry: base, episode: row.number });
      const rest = dated.slice(1);
      if (rest.length) {
        const all = new Map<number, MappingEntry>();
        for (const part of rest) for (const row of part.rows) if (!all.has(row.number)) all.set(row.number, { index: part.index, entry: part.entry });
        for (const number of [...all.keys()].sort((a, b) => a - b)) sequence.push({ entry: all.get(number)!, episode: number });
      }
      const fallback = sequence[episode - 1];
      if (fallback) return { anilistId: fallback.entry.entry.anilist_id!, episode: fallback.episode, imdbId: imdbOf(fallback.entry.entry) };
    }
    // 2b. The TMDB season lists more episodes than the mapped installment: a later part of the same show (where TMDB splits the season) continues the numbering.
    //     e.g. TMDB lists 38 episodes under Blue Lock season 1 while the continuation sits under season 2 on TMDB.
    const mappedEnd = exact.reduce((end, { entry }) => {
      const offset = entry.episode_offset?.tmdb || 0;
      const base = dated.find(part => part.entry === entry);
      return Math.max(end, offset || (base ? Math.max(...base.rows.map(row => row.number)) : 0));
    }, 0);
    if (episode > mappedEnd) {
      const next = forSeries.filter(({ entry }) => entry.season?.tmdb === season + 1).sort((a, b) => a.index - b.index);
      for (const { entry } of next) {
        const rows = await datedRows(entry, fetcher).catch(() => [] as DatedRow[]);
        const first = rows.length ? Math.min(...rows.map(row => row.number)) : 1;
        const wanted = first + (episode - mappedEnd - 1);
        const row = rows.find(item => item.number === wanted);
        if (row) return { anilistId: entry.anilist_id!, episode: row.number, imdbId: imdbOf(entry) };
      }
    }

    throw ambiguous();
  }

  // 3. No direct season mapping: the TMDB season may be zero-based (specials numbering), or the series is mapped only through its IMDb ID.
  const imdb = forSeries.find(({ entry }) => entry.imdb_id?.length)?.entry.imdb_id;
  const related = imdb ? all.map((entry, index) => ({ index, entry })).filter(({ entry }) => valid(entry) && entry.imdb_id?.some(id => imdb.includes(id))) : [];
  if (imdb && season > 0) {
    const shifted = await matchEntries(related.slice(0, 50), { season, episode, airDate, seasonOffset: -1 }, fetcher);
    const found = unique(shifted.items);
    if (found && typeof found === 'object') return found;
  }
  // 3b. Specials (season 0) usually map to an OVA/SPECIAL entry; match it by the special's own air date.
  if (airDate) {
    const specials = all.map((entry, index) => ({ index, entry })).filter(({ entry }) => valid(entry) && Number(entry.themoviedb_id?.tv) === seriesId && entry.season?.tmdb === season);
    for (const { entry } of specials.slice(0, 8)) {
      const hit = await matchEntries([{ index: 0, entry }], { season, episode, airDate, date: airDate }, fetcher);
      const found = unique(hit.items);
      if (found && typeof found === 'object') return found;
    }
  }
  if (!imdb) throw Error('This season has no verified anime ID mapping yet. Try another title.');
  const isTv = (entry: Mapping) => entry.type === 'TV' || entry.type === 'ONA' || !entry.type;
  const info = await anilistSeason(related.map(({ entry }) => entry.anilist_id!).slice(0, 50), fetcher).catch(() => []);
  const byId = new Map(info.map(media => [media.id, media]));
  const candidates = related.filter(({ entry }) => {
    const media = byId.get(entry.anilist_id!);
    if (media && !isTv(entry) && media.format && !['TV', 'ONA', 'TV_SHORT', 'OVA'].includes(media.format)) return false;
    return entry.season?.tvdb === season || entry.season?.tvdb === undefined || entry.season?.tmdb === undefined;
  }).sort((a, b) => (a.entry.season?.tvdb === season ? 0 : 2) + (isTv(a.entry) ? 0 : 1) - (b.entry.season?.tvdb === season ? 0 : 2) - (isTv(b.entry) ? 0 : 1) || a.index - b.index);
  for (const candidate of candidates.slice(0, 3)) {
    const result = await matchEntries([candidate], { season, episode, airDate }, fetcher);
    const found = unique(result.items);
    if (found && typeof found === 'object') return found;
  }
  throw Error('This season has no verified anime ID mapping yet. Try another title.');
}
type ApiStream = { url?: string; type?: string; server?: string; provider?: string; quality?: string; isActive?: boolean; priority?: number; referer?: string; headers?: Record<string, string>; key?: string; playlist_key?: string; embed?: string; playlistKey?: string; subtitles?: { url?: string; label?: string; srclang?: string }[] };
// Reanime (FlixCloud) packs its playlists as base64 XOR'd with the stream key, and its playlists, segments and subtitles only answer requests that carry the embed origin as the referer.
function normalizeStream(stream: ApiStream, provider: string): ApiStream {
  if (!stream || typeof stream !== 'object') return stream;
  const item: ApiStream = { ...stream, provider };
  const playlistKey = stream.playlist_key || (provider === 'reanime' ? stream.key : '');
  if (typeof playlistKey !== 'string' || !playlistKey) return item;
  item.playlistKey = playlistKey;
  if (!item.referer && !Object.keys(item.headers || {}).some(name => /^(?:referer|origin)$/i.test(name))) {
    try {
      const origin = new URL(stream.embed || '').origin;
      if (origin.startsWith('https://')) item.referer = origin + '/';
    } catch {}
  }
  return item;
}
type ProviderEpisodes = { episodes?: { sub?: { id?: string; number?: number }[] } };
export function apiBase() {
  const url = new URL(process.env.ANIVEXA_API_BASE_URL || DEFAULT_API_BASE);
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) throw Error('Invalid streaming API configuration.');
  if (!url.pathname.endsWith('/')) url.pathname += '/';
  return url;
}
export function watchUrl(base: URL, path: string, provider: string, anilistId: number) {
  const clean = path.replace(/^\//, '');
  if (!new RegExp(`^watch/${provider}/${anilistId}/sub/[a-zA-Z0-9_-]+$`).test(clean)) throw Error('Invalid episode path');
  return new URL(clean, base);
}
export async function animeStreams(anilistId: number, episode: number, fetcher: typeof fetch = fetch) {
  const base = apiBase();
  const known = ['anihq', 'reanime', 'anikoto', 'animegg', 'animenosub', 'anizone', 'pahenime', 'animesalt', 'kaa', 'animedunya', 'animeonsen', 'anipm', 'mmani'];
  const providers = (process.env.ANIVEXA_PROVIDERS || known.join(',')).split(',').map(p => p.trim()).filter((p, index, all) => known.includes(p) && all.indexOf(p) === index);
  const results = await Promise.all(providers.map(async provider => {
    try {
      const listing = await fetcher(new URL(`episodes/${provider}/${anilistId}?map=false`, base), { signal: AbortSignal.timeout(6000) });
      if (!listing.ok) return [];
      const data = await listing.json() as Record<string, ProviderEpisodes>;
      const selected = data[provider]?.episodes?.sub?.find(item => Number(item.number) === episode);
      if (!selected?.id) return [];
      const response = await fetcher(watchUrl(base, selected.id, provider, anilistId), { signal: AbortSignal.timeout(12000) });
      if (!response.ok) return [];
      const payload = await response.json() as { streams?: ApiStream[] };
      return Array.isArray(payload.streams) ? payload.streams.slice(0, 12).map(stream => normalizeStream(stream, provider)) : [];
    } catch { return []; }
  }));
  const streams = results.flat();
  const seen = new Set<string>();
  const playable = streams.filter(stream => {
    // The media proxy can forward provider playback headers; DASH and embeds
    // still require a different player, and authorization is never forwarded.
    if (!stream || stream.isActive === false || !['hls', 'mp4', 'direct'].includes(stream.type || '') || !stream.url || Object.keys(stream.headers || {}).some(header => !['accept', 'referer', 'origin', 'user-agent'].includes(header.toLowerCase()))) return false;
    try {
      const url = new URL(stream.url);
      if (url.protocol !== 'https:' || url.username || url.password || seen.has(url.href)) return false;
      seen.add(url.href); return true;
    } catch { return false; }
  }).sort((a, b) => (b.priority || 0) - (a.priority || 0));
  return { streams: playable, unsupportedCount: streams.length - playable.length };
}
