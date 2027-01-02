import test from 'node:test';
import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { signMedia, verifyMedia, validateMediaUrl, isPublicIPv4, rewritePlaylist, proxyVideo } from '../lib/video-proxy.ts';
import { signSubtitle } from '../lib/subtitle-proxy.ts';
process.env.SUBTITLE_SIGNING_KEY = 'test-only-media-secret';
const videoUrl = 'https://video.example/root/master.m3u8?session=fixture';
const headers = { Referer: 'https://player.example/', 'User-Agent': 'Fixture Player' };
const localRequest = (path, options) => new Request('https://site.example' + path, options);
const claimsFromPath = path => verifyMedia(new URL(path, 'https://site.example').searchParams.get('token'));

test('video URLs conceal provider details and cannot be altered, expired or used across subtitle endpoints', async () => {
  const path = await signMedia(videoUrl, { ...headers, Authorization: 'never', Cookie: 'never' }, 'playlist');
  assert.equal(path.includes('video.example'), false);
  const claims = await claimsFromPath(path);
  assert.equal(claims.url, videoUrl);
  assert.equal(claims.headers.referer, headers.Referer);
  assert.equal(claims.headers.Authorization, undefined);
  assert.equal(claims.headers.Cookie, undefined);
  const token = new URL(path, 'https://site.example').searchParams.get('token');
  await assert.rejects(verifyMedia(token.slice(0, -4) + 'xxxx'));
  await assert.rejects(claimsFromPath(await signMedia(videoUrl, {}, 'playlist', Date.now() - 1)));
  const subtitle = await signSubtitle('https://subs5.strem.io/fixture.srt');
  await assert.rejects(claimsFromPath(subtitle));
});

test('rejects internal URLs and private or reserved socket addresses', () => {
  for (const url of ['http://video.example/a', 'https://127.0.0.1/a', 'https://2130706433/a', 'https://[::1]/a', 'https://localhost/a', 'https://host.internal/a', 'https://user:pass@video.example/a', 'https://video.example:8443/a']) assert.throws(() => validateMediaUrl(url));
  for (const ip of ['127.0.0.1', '10.2.3.4', '169.254.169.254', '172.16.1.1', '192.168.1.1', '100.64.0.1', '198.18.0.1', '224.0.0.1', '203.0.113.10', '::1']) assert.equal(isPublicIPv4(ip), false, ip);
  assert.equal(isPublicIPv4('8.8.8.8'), true);
});

test('rewrites variant, subtitle, key, initialization, low-latency and segment references', async () => {
  const claims = await claimsFromPath(await signMedia(videoUrl, headers, 'playlist'));
  const fixture = '#EXTM3U\n#EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID="subs",URI="subs/en.m3u8"\n#EXT-X-STREAM-INF:BANDWIDTH=800000\n720p/index.m3u8?sig=example\n#EXT-X-KEY:METHOD=AES-128,URI="../key.bin"\n#EXT-X-MAP:URI="init.mp4"\n#EXT-X-PART:DURATION=1,URI="part-1.m4s"\n#EXTINF:6,\nsegment-1.jpg\n#EXT-X-ENDLIST';
  const body = await rewritePlaylist(fixture, new URL(videoUrl), claims);
  assert.equal(body.includes('video.example'), false);
  const paths = [...body.matchAll(/\/api\/video\?token=[A-Za-z0-9_.-]+/g)].map(match => match[0]);
  assert.equal(paths.length, 6);
  const decoded = await Promise.all(paths.map(claimsFromPath));
  assert.deepEqual(decoded.map(item => new URL(item.url).pathname), ['/root/subs/en.m3u8', '/root/720p/index.m3u8', '/key.bin', '/root/init.mp4', '/root/part-1.m4s', '/root/segment-1.jpg']);
  assert.equal(decoded[0].kind, 'playlist');
  assert.equal(decoded[1].kind, 'playlist');
  assert.equal(decoded[2].kind, 'asset');
  assert.equal(decoded[5].expires, claims.expires);
  assert.equal(decoded[5].headers.referer, headers.Referer);
  assert.equal(new URL(decoded[1].url).searchParams.get('sig'), 'example');
  await assert.rejects(rewritePlaylist('#EXTM3U\nhttps://127.0.0.1/private', new URL(videoUrl), claims));
});

test('decodes XOR-packed provider playlists with the signed key and carries the key only to child playlists', async () => {
  const keyBytes = Buffer.alloc(32, 7);
  const key = keyBytes.toString('base64');
  const pack = text => { const bytes = Buffer.from(text); for (let index = 0; index < bytes.length; index++) bytes[index] ^= keyBytes[index % keyBytes.length]; return bytes.toString('base64'); };
  const path = await signMedia(videoUrl, headers, 'playlist', undefined, key);
  const claims = await claimsFromPath(path);
  assert.equal(claims.key, key);
  const master = pack('#EXTM3U\n#EXT-X-STREAM-INF:BANDWIDTH=800000\n720p/index.m3u8\n');
  const body = await rewritePlaylist(master, new URL(videoUrl), claims);
  assert.match(body, /^#EXTM3U/);
  const [variant] = [...body.matchAll(/\/api\/video\?token=[A-Za-z0-9_.-]+/g)].map(match => match[0]);
  const child = await claimsFromPath(variant);
  assert.equal(child.kind, 'playlist');
  assert.equal(child.key, key);
  const media = pack('#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="key.bin"\n#EXTINF:6,\nseg-0.webp\n');
  const mediaBody = await rewritePlaylist(media, new URL(child.url), child);
  const [keyLink, segment] = [...mediaBody.matchAll(/\/api\/video\?token=[A-Za-z0-9_.-]+/g)].map(match => match[0]);
  assert.equal((await claimsFromPath(keyLink)).key, undefined);
  assert.equal((await claimsFromPath(segment)).key, undefined);
  assert.equal((await claimsFromPath(segment)).url, 'https://video.example/root/720p/seg-0.webp');
  await assert.rejects(rewritePlaylist(master, new URL(videoUrl), await claimsFromPath(await signMedia(videoUrl, headers, 'playlist'))));
  const response = await proxyVideo(localRequest(path), async () => new Response(master, { headers: { 'Content-Type': 'application/vnd.apple.mpegurl' } }));
  assert.equal(response.status, 200);
  assert.match(await response.text(), /^#EXTM3U/);
});
test('uses the final redirect URL as playlist base and forwards only signed playback headers', async () => {
  const path = await signMedia(videoUrl, headers, 'playlist');
  let calls = 0;
  const response = await proxyVideo(localRequest(path, { headers: { Cookie: 'browser-cookie', Authorization: 'browser-secret' } }), async (url, init) => {
    assert.equal(init.headers.referer, headers.Referer);
    assert.equal(init.headers.origin, 'https://player.example');
    assert.equal(init.headers.Cookie, undefined);
    assert.equal(init.headers.Authorization, undefined);
    calls++;
    if (calls === 1) return new Response(null, { status: 302, headers: { Location: 'https://edge.example/final/master.m3u8' } });
    assert.equal(url.hostname, 'edge.example');
    return new Response('#EXTM3U\n#EXTINF:6,\nseg.ts', { headers: { 'Content-Type': 'application/vnd.apple.mpegurl' } });
  });
  assert.equal(response.status, 200);
  const body = await response.text();
  const decoded = await claimsFromPath(body.split('\n').at(-1));
  assert.equal(decoded.url, 'https://edge.example/final/seg.ts');
});

test('preserves range responses and streams bytes without buffering', async () => {
  const path = await signMedia('https://video.example/video.mp4', {}, 'asset');
  const response = await proxyVideo(localRequest(path, { headers: { Range: 'bytes=2-5', 'If-Range': '"fixture"' } }), async (_url, init) => {
    assert.equal(init.headers.range, 'bytes=2-5');
    assert.equal(init.headers['if-range'], '"fixture"');
    return new Response(new Uint8Array([2, 3, 4, 5]), { status: 206, headers: { 'Content-Type': 'video/mp4', 'Content-Range': 'bytes 2-5/10', 'Content-Length': '4', 'Accept-Ranges': 'bytes' } });
  });
  assert.equal(response.status, 206);
  assert.equal(response.headers.get('content-range'), 'bytes 2-5/10');
  assert.equal(response.headers.get('content-length'), '4');
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), new Uint8Array([2, 3, 4, 5]));
});

test('supports HEAD, forwards unsatisfiable ranges, and cancels an abandoned stream', async () => {
  const path = await signMedia('https://video.example/video.mp4', {}, 'asset');
  const head = await proxyVideo(localRequest(path, { method: 'HEAD' }), async (_url, init) => {
    assert.equal(init.method, 'HEAD'); return new Response(null, { headers: { 'Content-Type': 'video/mp4', 'Content-Length': '1234' } });
  });
  assert.equal(head.body, null); assert.equal(head.headers.get('content-length'), '1234');
  const unavailable = await proxyVideo(localRequest(path), async () => new Response(null, { status: 416, headers: { 'Content-Range': 'bytes */10' } }));
  assert.equal(unavailable.status, 416); assert.equal(unavailable.headers.get('content-range'), 'bytes */10');
  let cancelled = false;
  const response = await proxyVideo(localRequest(path), async () => new Response(new ReadableStream({ cancel() { cancelled = true; } }), { headers: { 'Content-Type': 'video/mp4' } }));
  await response.body.cancel(); assert.equal(cancelled, true);
});

test('blocks unsafe redirects, HTML errors, invalid ranges and oversized playlists', async () => {
  const path = await signMedia(videoUrl, {}, 'playlist');
  for (const opener of [
    async () => new Response(null, { status: 302, headers: { Location: 'https://127.0.0.1/private' } }),
    async () => new Response('<html>Blocked</html>', { status: 403 }),
    async () => new Response('<html>Blocked</html>', { headers: { 'Content-Type': 'text/html' } }),
    async () => new Response('#EXTM3U\n' + 'x'.repeat(2 * 1024 * 1024)),
  ]) assert.equal((await proxyVideo(localRequest(path), opener)).status, 502);
  let called = false;
  const response = await proxyVideo(localRequest(path, { headers: { Range: 'bytes=0-10,20-30' } }), async () => { called = true; return new Response(); });
  assert.equal(response.status, 400); assert.equal(called, false);
});

test('rewrites a compressed playlist without forwarding stale content length or encoding', async () => {
  const path = await signMedia(videoUrl, {}, 'playlist');
  const zipped = gzipSync('#EXTM3U\n#EXTINF:6,\nseg.ts');
  const response = await proxyVideo(localRequest(path), async () => new Response(zipped, { headers: { 'Content-Type': 'application/vnd.apple.mpegurl', 'Content-Encoding': 'gzip', 'Content-Length': String(zipped.length) } }));
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('content-encoding'), null);
  assert.equal(response.headers.get('content-length'), null);
  assert.match(await response.text(), /\/api\/video\?token=/);
});
