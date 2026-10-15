import test from 'node:test';
import assert from 'node:assert/strict';
process.env.SUBTITLE_SIGNING_KEY = 'test-only-subtitle-secret';
const { signSubtitle, verifySubtitle, loadSubtitle, toWebVtt } = await import('../lib/subtitle-proxy.ts');

test('links conceal provider URLs and reject tampering and expiry', async () => {
  const url = 'https://vault-94.rundowncdn.top/example.vtt?private=example';
  const path = await signSubtitle(url, { Referer: 'https://pengu.uk/', Authorization: 'never-forward' });
  const token = new URL(path, 'https://site.example').searchParams.get('token');
  assert.equal(path.includes('rundowncdn'), false);
  const claims = await verifySubtitle(token);
  assert.equal(claims.url, url);
  assert.equal(claims.headers.Authorization, undefined);
  await assert.rejects(verifySubtitle(token.slice(0, -3) + 'xxx'));
  const expired = await signSubtitle(url, {}, Date.now() - 1000);
  await assert.rejects(verifySubtitle(new URL(expired, 'https://site.example').searchParams.get('token')), /expired/);
});

test('only trusted HTTPS provider hosts can be signed', async () => {
  for (const url of ['https://127.0.0.1/a.vtt', 'http://pengu.uk/a.vtt', 'https://pengu.uk.evil.example/a.vtt']) await assert.rejects(signSubtitle(url));
});

test('preserves VTT and converts SRT without accepting HTML error pages', () => {
  assert.equal(toWebVtt('\uFEFFWEBVTT\r\n\r\n00:01.000 --> 00:02.000\r\nExample'), 'WEBVTT\n\n00:01.000 --> 00:02.000\nExample');
  assert.match(toWebVtt('1\n00:00:01,000 --> 00:00:02,000\nExample'), /^WEBVTT\n\n1\n00:00:01\.000/);
  assert.throws(() => toWebVtt('<html>Unavailable</html>'), /Unsupported/);
});

test('fetches and converts a subtitle while blocking unsafe redirects', async () => {
  const claims = { url: 'https://pengu.uk/test.srt', headers: {}, expires: Date.now() + 10000 };
  const vtt = await loadSubtitle(claims, async () => new Response('1\n00:00:01,000 --> 00:00:02,000\nExample'));
  assert.ok(vtt.startsWith('WEBVTT'));
  let calls = 0;
  await assert.rejects(loadSubtitle(claims, async () => { calls++; return new Response(null, { status: 302, headers: { Location: 'https://127.0.0.1/private' } }); }), /Invalid subtitle host/);
  assert.equal(calls, 1);
  await assert.rejects(loadSubtitle(claims, async () => new Response('Unavailable', { status: 503 })), /provider unavailable/);
  await assert.rejects(loadSubtitle(claims, async () => new Response('<html>Blocked</html>', { status: 403 })), /provider blocked/);
});

test('limits downloaded file size', async () => {
  await assert.rejects(loadSubtitle({ url: 'https://pengu.uk/test.vtt', headers: {}, expires: Date.now() + 10000 }, async () => new Response(new Uint8Array(2 * 1024 * 1024 + 1))), /too large/);
});
