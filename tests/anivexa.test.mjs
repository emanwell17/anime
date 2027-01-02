import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveAnimeEpisode, animeStreams, watchUrl } from '../lib/anivexa.ts';

const mappings = [
  { anilist_id: 100, themoviedb_id: { tv: 50 }, season: { tmdb: 1 } },
  { anilist_id: 200, themoviedb_id: { tv: 50 }, season: { tmdb: 2 } },
  { anilist_id: 201, themoviedb_id: { tv: 50 }, season: { tmdb: 2 } },
];
function mappingFetch(overrides = {}) {
  return async url => {
    if (String(url).includes('githubusercontent')) return Response.json(mappings);
    const id = new URL(url).searchParams.get('anilist_id');
    return Response.json(overrides[id] || { episodes: {} });
  };
}
test('maps the correct season and converts split-season episode numbers', async () => {
  const fetcher = mappingFetch({
    200: { episodes: { 1: { episode: '1', seasonNumber: 2, episodeNumber: 1, airDate: '2020-01-01' } } },
    201: { episodes: { 1: { episode: '1', seasonNumber: 2, episodeNumber: 13, airDate: '2020-04-01' } } },
  });
  const result = await resolveAnimeEpisode(50, 2, 13, '2020-04-01', fetcher);
  assert.equal(result.anilistId, 201);
  assert.equal(result.episode, 1);
  await assert.rejects(resolveAnimeEpisode(50, 3, 1, undefined, fetcher), /no verified/);
});
test('refuses ambiguous installment matches and missing episode mappings', async () => {
  const episodes = { 1: { episode: '1', seasonNumber: 2, episodeNumber: 1 } };
  await assert.rejects(resolveAnimeEpisode(50, 2, 1, undefined, mappingFetch({ 200: { episodes }, 201: { episodes } })), /matched reliably/);
  await assert.rejects(resolveAnimeEpisode(50, 1, 99, undefined, mappingFetch()), /matched reliably/);
});
test('retries a transient episode mapping failure and reports outages separately from mismatches', async () => {
  let calls = 0;
  const result = await resolveAnimeEpisode(50, 1, 1, '2020-01-01', async url => {
    if (String(url).includes('githubusercontent')) return Response.json(mappings);
    if (++calls === 1) return new Response(null, { status: 503 });
    return Response.json({ episodes: { 1: { episode: '1', seasonNumber: 1, episodeNumber: 1, airDate: '2020-01-01' } } });
  });
  assert.equal(result.anilistId, 100); assert.equal(calls, 2);
  await assert.rejects(resolveAnimeEpisode(50, 1, 1, undefined, async url => String(url).includes('githubusercontent') ? Response.json(mappings) : new Response(null, { status: 503 })), /temporarily unavailable/);
});
test('only accepts returned watch paths for the expected provider and anime', () => {
  const base = new URL('https://anivexa-api.pxxl.pro/');
  assert.equal(watchUrl(base, 'watch/anihq/100/sub/anihq-1', 'anihq', 100).origin, base.origin);
  for (const path of ['https://evil.example/watch', '//evil.example/a', 'watch/anihq/101/sub/anihq-1', 'watch/anihq/100/sub/../../a']) assert.throws(() => watchUrl(base, path, 'anihq', 100));
});
test('one provider failing does not hide working sources; unsafe and unsupported streams are excluded', async () => {
  const saved = process.env.ANIVEXA_PROVIDERS;
  process.env.ANIVEXA_PROVIDERS = 'anihq,reanime';
  try {
    const calls = [];
    const result = await animeStreams(100, 2, async url => {
      const path = new URL(url).pathname; calls.push(path);
      if (path.includes('reanime')) throw Error('offline');
      if (path.startsWith('/episodes/')) return Response.json({ anihq: { episodes: { sub: [{ number: 1, id: 'watch/anihq/100/sub/anihq-1' }, { number: 2, id: 'watch/anihq/100/sub/anihq-2' }] } } });
      assert.equal(path, '/watch/anihq/100/sub/anihq-2');
      return Response.json({ streams: [
        { type: 'hls', url: 'https://video.example/a.m3u8', isActive: true },
        { type: 'hls', url: 'https://video.example/a.m3u8' },
        { type: 'dash', url: 'https://video.example/a.mpd' },
        { type: 'embed', url: 'https://video.example/embed' },
        { type: 'hls', url: 'https://video.example/b.m3u8', headers: { Authorization: 'secret' } },
        { type: 'hls', url: 'https://video.example/referer.m3u8', referer: 'https://required.example/' },
        { type: 'hls', url: 'https://video.example/header.m3u8', headers: { Referer: 'https://required.example/' } },
        { type: 'hls', url: 'https://video.example/origin.m3u8', headers: { Origin: 'https://required.example/' } },
        { type: 'hls', url: 'javascript:alert(1)' },
      ] });
    });
    assert.equal(result.streams.length, 4);
    assert.equal(result.unsupportedCount, 5);
    assert.equal(calls.some(path => path.includes('manifest')), false);
  } finally { if (saved === undefined) delete process.env.ANIVEXA_PROVIDERS; else process.env.ANIVEXA_PROVIDERS = saved; }
});
test('reanime streams carry the playlist key and embed referer for the media proxy', async () => {
  const saved = process.env.ANIVEXA_PROVIDERS;
  process.env.ANIVEXA_PROVIDERS = 'reanime';
  const key = 'HbhOmTE4KCsVbxyn5c3z3NDePO0lvnbOD35n+MM1Fvg=';
  try {
    const result = await animeStreams(100, 1, async url => {
      const path = new URL(url).pathname;
      if (path.startsWith('/episodes/')) return Response.json({ reanime: { episodes: { sub: [{ number: 1, id: 'watch/reanime/100/sub/reanime-1' }] } } });
      return Response.json({ streams: [
        { type: 'hls', url: 'https://fetch11.flixcloud.cc/_v7/x/master.m3u8', server: 'H-SUB', key, playlist_key: key, embed: 'https://flixcloud.cc/e/abc?v=3' },
        { type: 'hls', url: 'https://fetch11.flixcloud.cc/_v7/y/master.m3u8', server: 'NO-EMBED', key },
      ] });
    });
    assert.equal(result.streams.length, 2);
    assert.equal(result.streams[0].playlistKey, key);
    assert.equal(result.streams[0].referer, 'https://flixcloud.cc/');
    assert.equal(result.streams[0].headers, undefined);
    assert.equal(result.streams[1].playlistKey, key);
    assert.equal(result.streams[1].referer, undefined);
  } finally { if (saved === undefined) delete process.env.ANIVEXA_PROVIDERS; else process.env.ANIVEXA_PROVIDERS = saved; }
});
