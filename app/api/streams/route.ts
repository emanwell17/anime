import { NextRequest, NextResponse } from 'next/server';
import { openSubtitles } from '../../../lib/opensubtitles';
import { rankSubtitles } from '../../../lib/subtitle-ranking';
import { resolveAnimeEpisode, animeStreams } from '../../../lib/anivexa';
import { signSubtitle } from '../../../lib/subtitle-proxy';
import { subtitleLanguage, subtitleLabel } from '../../../lib/subtitle-language';
import { signMedia } from '../../../lib/video-proxy';

const PROVIDER_NAMES: Record<string, string> = { anihq: 'AniHQ', reanime: 'Reanime', anikoto: 'AniKoto', animegg: 'AnimeGG', animenosub: 'AnimeNoSub', anizone: 'AniZone', pahenime: 'PaheNime', animesalt: 'AnimeSalt', kaa: 'Kaa', animedunya: 'AnimeDunya', animeonsen: 'AnimeOnsen', anipm: 'AniPM', mmani: 'MMani' };
function serverName(provider?: string, server?: string) {
 const label = (provider && PROVIDER_NAMES[provider]) || provider || 'Server';
 const extra = server?.trim();
 if (!extra || extra.toLowerCase() === (provider || '').toLowerCase() || extra.toLowerCase() === label.toLowerCase()) return label;
 return `${label} · ${extra}`;
}

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const id = params.get('seriesId'), season = params.get('season'), episode = params.get('episode');
  if (!id || !season || !episode || ![id, season, episode].every(v => /^\d{1,9}$/.test(v)) || Number(season) < 1 || Number(episode) < 1) return NextResponse.json({ error: 'Select a valid series and episode.' }, { status: 400 });
  const token = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  if (!token) return NextResponse.json({ error: 'Playback is not configured. Please contact the site administrator.' }, { status: 503 });
  try {
    const isKey = /^[a-f0-9]{32}$/i.test(token);
    const url = new URL(`https://api.themoviedb.org/3/tv/${id}/season/${season}/episode/${episode}`);
    if (isKey) url.searchParams.set('api_key', token);
    const metadata = await fetch(url, { headers: isKey ? {} : { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(12000) });
    if (!metadata.ok) return NextResponse.json({ error: 'Could not load episode details. Please retry.' }, { status: 502 });
    const details = await metadata.json() as { air_date?: string };
    const mapping = await resolveAnimeEpisode(Number(id), Number(season), Number(episode), details.air_date);
    const [result, subtitles] = await Promise.all([
      animeStreams(mapping.anilistId, mapping.episode),
      mapping.imdbId ? openSubtitles(`${mapping.imdbId}:${season}:${episode}`) : Promise.resolve([]),
    ]);
    const sources = await Promise.all(result.streams.map(async (stream, index) => {
      const external = rankSubtitles(subtitles, `${stream.quality || ''} ${stream.server || ''}`);
      const fallback = external.length ? [] : (await Promise.all((stream.subtitles || []).slice(0, 40).map(async (track, candidate) => {
        try {
          if (!track.url || /thumbnail|sprite/i.test(track.url)) return null;
          const language = subtitleLanguage(track.srclang || track.label || 'und');
          return { id: `embedded-file:${candidate}`, language, label: `${subtitleLabel(language)} · Option ${candidate + 1}`, url: await signSubtitle(track.url, { ...stream.headers, ...(stream.referer ? { referer: stream.referer } : {}) }) };
        } catch { return null; }
      }))).filter(track => track !== null);
      return {
        id: `${stream.provider || 'source'}:${index}`, name: serverName(stream.provider, stream.server), description: stream.quality?.match(/\b(?:2160p|1080p|720p|480p|360p|4k)\b/i)?.[0] || '',
        format: stream.type === 'hls' ? 'hls' : 'direct',
        url: await signMedia(stream.url!, { ...stream.headers, ...(stream.referer ? { referer: stream.referer } : {}) }, stream.type === 'hls' ? 'playlist' : 'asset', undefined, stream.playlistKey),
        subtitles: external.length ? external.map((track, candidate) => ({ id: `subtitle:${candidate}`, language: track.language, url: track.url, label: `${subtitleLabel(track.language)} · Option ${candidate + 1}` })) : fallback,
      };
    }));
    return NextResponse.json({ sources, unsupportedCount: result.unsupportedCount }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    const message = error instanceof Error && /^(This (season|episode)|Anime ID mapping|Invalid streaming API)/.test(error.message) ? error.message : 'Playback sources are unavailable or took too long to respond. Please retry.';
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
