import { NextRequest, NextResponse } from 'next/server';
import { openSubtitles } from '../../../lib/opensubtitles';
import { rankSubtitles } from '../../../lib/subtitle-ranking';

type AddonStream = { name?: string; title?: string; description?: string; url?: string; subtitles?: { id?: string; lang?: string; url: string }[]; infoHash?: string; externalUrl?: string; behaviorHints?: { proxyHeaders?: { request?: Record<string, string> }; notWebReady?: boolean } };
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const id = params.get('seriesId'), season = params.get('season'), episode = params.get('episode');
  if (!id || !season || !episode || ![id, season, episode].every(v => /^\d{1,9}$/.test(v)) || Number(season) < 1 || Number(episode) < 1) {
    return NextResponse.json({ error: 'Select a valid series and episode.' }, { status: 400 });
  }
  const addon = process.env.STREMIO_ADDON_URL?.trim();
  const token = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  if (!addon || !token) return NextResponse.json({ error: 'Playback is not configured. Please contact the site administrator.' }, { status: 503 });
  try {
    const base = new URL(addon);
    if (base.protocol !== 'https:' || !base.pathname.endsWith('/manifest.json')) throw Error();
    const isKey = /^[a-f0-9]{32}$/i.test(token);
    const tmdb = new URL(`https://api.themoviedb.org/3/tv/${id}/external_ids`);
    if (isKey) tmdb.searchParams.set('api_key', token);
    const metadata = await fetch(tmdb, { headers: isKey ? {} : { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(15000) });
    if (!metadata.ok) return NextResponse.json({ error: 'Could not match this series to a streaming ID. Try again.' }, { status: 502 });
    const external = await metadata.json() as { imdb_id?: string };
    const videoId = `${external.imdb_id && /^tt\d+$/.test(external.imdb_id) ? external.imdb_id : `tmdb:${id}`}:${season}:${episode}`;
    base.pathname = base.pathname.replace(/manifest\.json$/, `stream/series/${encodeURIComponent(videoId)}.json`);
    const [response, subtitles] = await Promise.all([
      fetch(base, { signal: AbortSignal.timeout(25000), headers: { accept: 'application/json' } }),
      openSubtitles(videoId),
    ]);
    if (!response.ok) return NextResponse.json({ error: 'The streaming provider could not load sources. Please try again.' }, { status: 502 });
    const data = await response.json() as { streams?: AddonStream[] };
    let authToken = '';
    for (const part of new URL(addon).pathname.split('/')) {
      try { const config = JSON.parse(decodeURIComponent(part)); if (typeof config.auth_token === 'string') authToken = config.auth_token; } catch {}
    }
    const all = Array.isArray(data.streams) ? data.streams.slice(0, 60) : [];
    const results = await Promise.all(all.map(async (stream, index) => {
      if (!stream.url || stream.behaviorHints?.proxyHeaders) return null;
      try {
        const url = new URL(stream.url);
        const safe = (value: URL) => ['http:', 'https:'].includes(value.protocol) && !value.username && !value.password && !(authToken && decodeURIComponent(value.href).includes(authToken));
        if (!safe(url)) return null;
        const details = `${stream.name || ''} ${stream.description || ''} ${stream.title || ''}`;
        const quality = details.match(/\b(?:2160p|1080p|720p|480p|360p|4k)\b/i)?.[0] || '';
        return {
          id: String(index), name: `Source ${index + 1}`, description: quality,
          format: /\.m3u8?(?:$|\?)/i.test(url.href) || /\bhls\b/i.test(details) ? 'hls' : 'direct',
          url: url.href,
          subtitles: rankSubtitles(subtitles, details).map((track, candidate) => ({
            id: `subtitle:${candidate}`, language: track.language, url: track.url,
            label: `${new Intl.DisplayNames(['en'], { type: 'language' }).of(track.language) || 'Unknown'} · Option ${candidate + 1}`,
          })),
        };
      } catch { return null; }
    }));
    const sources = results.filter((source): source is NonNullable<typeof source> => source !== null);
    return NextResponse.json({ sources, unsupportedCount: all.length - sources.length }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') { const e = error as {name?:string;cause?:{code?:string}}; console.info('[streams] connection failure:',e.cause?.code || e.name || 'unknown'); }
    return NextResponse.json({ error: 'The streaming provider is unavailable or took too long to respond. Please retry.' }, { status: 502 });
  }
}



