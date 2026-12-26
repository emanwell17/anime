export const DEFAULT_API_BASE = 'https://anivexa-api.pxxl.pro/';
const MAPPING_URL = 'https://raw.githubusercontent.com/Fribb/anime-lists/master/anime-list-full.json';
type Mapping = { anilist_id?: number; themoviedb_id?: { tv?: number }; season?: { tmdb?: number }; imdb_id?: string[] };
type EpisodeMap = { episodes?: Record<string, { episode?: string; seasonNumber?: number; episodeNumber?: number; airDate?: string; airdate?: string }> };
let mappingCache: { data: Mapping[]; expires: number } | undefined;
let mappingPending: Promise<Mapping[]> | undefined;
async function mappings(fetcher: typeof fetch) {
  if (fetcher !== fetch) return readMappings(fetcher);
  if (mappingCache && mappingCache.expires > Date.now()) return mappingCache.data;
  if (!mappingPending) mappingPending = readMappings(fetcher).then(data => { mappingCache = { data, expires: Date.now() + 3600000 }; return data; }).finally(() => { mappingPending = undefined; });
  return mappingPending;
}
async function readMappings(fetcher: typeof fetch): Promise<Mapping[]> {
  const response = await fetcher(MAPPING_URL, { signal: AbortSignal.timeout(12000) });
  if (!response.ok) throw Error('Anime ID mapping is temporarily unavailable. Please retry.');
  const data = await response.json();
  if (!Array.isArray(data)) throw Error('Anime ID mapping is temporarily unavailable. Please retry.');
  return data;
}
export async function resolveAnimeEpisode(seriesId: number, season: number, episode: number, airDate?: string, fetcher: typeof fetch = fetch) {
  const candidates = (await mappings(fetcher)).filter(entry => Number(entry.themoviedb_id?.tv) === seriesId && entry.season?.tmdb === season && Number.isSafeInteger(entry.anilist_id) && entry.anilist_id! > 0).slice(0, 12);
  if (!candidates.length) throw Error('This season has no verified anime ID mapping yet. Try another title.');
  const resolved = await Promise.all(candidates.map(async entry => {
    try {
      const response = await fetcher(`https://api.ani.zip/mappings?anilist_id=${entry.anilist_id}`, { signal: AbortSignal.timeout(10000) });
      if (!response.ok) return [];
      const data = await response.json() as EpisodeMap;
      return Object.entries(data.episodes || {}).flatMap(([key, value]) => {
        const number = Number(value.episode || key);
        if (!Number.isSafeInteger(number) || number < 1) return [];
        const exactDate = !!airDate && (value.airDate || value.airdate) === airDate;
        const coordinates = value.seasonNumber === season && value.episodeNumber === episode;
        return exactDate || coordinates ? [{ anilistId: entry.anilist_id!, episode: number, imdbId: entry.imdb_id?.find(id => /^tt\d+$/.test(id)), score: exactDate ? 2 : 1 }] : [];
      });
    } catch { return []; }
  }));
  const matches = resolved.flat().sort((a, b) => b.score - a.score);
  const best = matches[0];
  if (!best || matches.some(item => item.score === best.score && (item.anilistId !== best.anilistId || item.episode !== best.episode))) throw Error('This episode could not be matched reliably. Please try another episode.');
  return best;
}
type ApiStream = { url?: string; type?: string; server?: string; quality?: string; isActive?: boolean; priority?: number; referer?: string; headers?: Record<string, string>; subtitles?: { url?: string; label?: string; srclang?: string }[] };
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
  const known = ['anihq', 'reanime', 'anikoto', 'animegg', 'animenosub', 'anizone', 'pahenime', 'animesalt', 'kaa', 'animedunya', 'animeonsen', 'anipm', 'animeheaven', 'mmani'];
  const providers = (process.env.ANIVEXA_PROVIDERS || 'anihq,reanime,anikoto,animedunya,anipm').split(',').map(p => p.trim()).filter((p, index, all) => known.includes(p) && all.indexOf(p) === index);
  const results = await Promise.all(providers.map(async provider => {
    try {
      const listing = await fetcher(new URL(`episodes/${provider}/${anilistId}?map=false`, base), { signal: AbortSignal.timeout(12000) });
      if (!listing.ok) return [];
      const data = await listing.json() as Record<string, ProviderEpisodes>;
      const selected = data[provider]?.episodes?.sub?.find(item => Number(item.number) === episode);
      if (!selected?.id) return [];
      const response = await fetcher(watchUrl(base, selected.id, provider, anilistId), { signal: AbortSignal.timeout(18000) });
      if (!response.ok) return [];
      const payload = await response.json() as { streams?: ApiStream[] };
      return Array.isArray(payload.streams) ? payload.streams.slice(0, 12) : [];
    } catch { return []; }
  }));
  const streams = results.flat();
  const seen = new Set<string>();
  const playable = streams.filter(stream => {
    // Browser media requests cannot supply a provider's Referer/Origin/User-Agent.
    // Do not advertise these as playable when video proxying is disabled.
    if (!stream || stream.isActive === false || !['hls', 'mp4', 'direct'].includes(stream.type || '') || !stream.url || stream.referer || Object.keys(stream.headers || {}).some(header => header.toLowerCase() !== 'accept')) return false;
    try {
      const url = new URL(stream.url);
      if (url.protocol !== 'https:' || url.username || url.password || seen.has(url.href)) return false;
      seen.add(url.href); return true;
    } catch { return false; }
  }).sort((a, b) => (b.priority || 0) - (a.priority || 0));
  return { streams: playable, unsupportedCount: streams.length - playable.length };
}
