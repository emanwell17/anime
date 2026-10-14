import { NextRequest, NextResponse } from 'next/server';

type AddonStream = { name?: string; title?: string; description?: string; url?: string; infoHash?: string; externalUrl?: string; behaviorHints?: { proxyHeaders?: unknown; notWebReady?: boolean } };
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const id = params.get('seriesId'), season = params.get('season'), episode = params.get('episode');
  if (!id || !season || !episode || ![id, season, episode].every(v => /^\d{1,9}$/.test(v)) || Number(season) < 1 || Number(episode) < 1) {
    return NextResponse.json({ error: 'Select a valid series and episode.' }, { status: 400 });
  }
  const addon = process.env.STREMIO_ADDON_URL?.trim();
  const token = process.env.TMDB_READ_ACCESS_TOKEN?.trim();
  if (!addon || !token) return NextResponse.json({ error: 'Playback is not configured. Add the private addon URL and TMDB credential on the server.' }, { status: 503 });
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
    const response = await fetch(base, { signal: AbortSignal.timeout(25000), headers: { accept: 'application/json' } });
    if (!response.ok) return NextResponse.json({ error: 'The streaming provider could not load sources. Please try again.' }, { status: 502 });
    const data = await response.json() as { streams?: AddonStream[] };
    let authToken = '';
    for (const part of new URL(addon).pathname.split('/')) {
      try { const config = JSON.parse(decodeURIComponent(part)); if (typeof config.auth_token === 'string') authToken = config.auth_token; } catch {}
    }
    const clean = (value: string) => (authToken ? value.replaceAll(authToken, '[private]') : value).slice(0, 500);
    const all = Array.isArray(data.streams) ? data.streams.slice(0, 60) : [];
    const sources = all.flatMap((stream, index) => {
      if (!stream.url || stream.behaviorHints?.proxyHeaders) return [];
      try {
        const url = new URL(stream.url);
        if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || (authToken && decodeURIComponent(url.href).includes(authToken))) return [];
        return [{ id: String(index), name: clean(stream.name || `Source ${index + 1}`), description: clean(stream.description || stream.title || ''), url: url.href }];
      } catch (error) { return []; }
    });
    return NextResponse.json({ sources, unsupportedCount: all.length - sources.length }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') { const e = error as {name?:string;cause?:{code?:string}}; console.info('[streams] connection failure:',e.cause?.code || e.name || 'unknown'); }
    return NextResponse.json({ error: 'The streaming provider is unavailable or took too long to respond. Please retry.' }, { status: 502 });
  }
}

