import test from 'node:test';
import assert from 'node:assert/strict';
import { openSubtitles } from '../lib/opensubtitles.ts';
import { verifySubtitle } from '../lib/subtitle-proxy.ts';
process.env.SUBTITLE_SIGNING_KEY = 'test-only-subtitle-secret';

test('uses episode IMDb IDs and proxies OpenSubtitles downloads over HTTPS', async () => {
  const tracks = await openSubtitles('tt9335498:1:1', async url => {
    assert.match(url, /series\/tt9335498%3A1%3A1.json$/);
    return Response.json({ subtitles: [
      { id: 'pt', lang: 'pob', url: 'https://subs5.strem.io/pt.srt' },
      { id: 'en', lang: 'eng', url: 'http://subs5.strem.io/en.srt' },
      { id: 'bad', lang: 'eng', url: 'https://127.0.0.1/private' },
    ] });
  });
  assert.equal(tracks.length, 2);
  assert.equal(tracks[0].language, 'en');
  assert.equal(tracks[1].language, 'pt-BR');
  assert.match(tracks[0].label, /OpenSubtitles/);
  const claims = await verifySubtitle(new URL(tracks[0].url, 'https://local.test').searchParams.get('token'));
  assert.equal(claims.url, 'https://subs5.strem.io/en.srt');
});

test('empty, unavailable, malformed and unmatched results permit HLS fallback', async () => {
  for (const fetcher of [
    async () => Response.json({ subtitles: [] }),
    async () => new Response('', { status: 503 }),
    async () => Response.json({ subtitles: 'invalid' }),
    async () => { throw new Error('timeout'); },
  ]) assert.deepEqual(await openSubtitles('tt9335498:1:1', fetcher), []);
  assert.deepEqual(await openSubtitles('tmdb:85937:1:1', () => { throw new Error('must not fetch'); }), []);
});
