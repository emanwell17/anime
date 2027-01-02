import { Buffer } from 'node:buffer';
import { lookup } from 'node:dns';
import { request as httpsRequest } from 'node:https';
import { Readable } from 'node:stream';
import { createGunzip, createInflate, createBrotliDecompress } from 'node:zlib';

type MediaKind = 'playlist' | 'asset' | 'auto';
export type MediaClaims = { url: string; headers: Record<string, string>; kind: MediaKind; expires: number; key?: string };
export type MediaOpener = (url: URL, init: { method: 'GET' | 'HEAD'; headers: Record<string, string>; signal: AbortSignal }) => Promise<Response>;
const allowedHeaders = new Set(['referer', 'origin', 'user-agent', 'accept']);
let secretCache = '', keyCache: Promise<CryptoKey> | undefined;
function key() {
  const secret = process.env.MEDIA_PROXY_SIGNING_KEY || process.env.SUBTITLE_SIGNING_KEY;
  if (!secret) throw Error('Video proxy is not configured');
  if (secretCache !== secret || !keyCache) {
    secretCache = secret;
    keyCache = crypto.subtle.digest('SHA-256', new TextEncoder().encode('yoru-video-v1:' + secret)).then(bytes => crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']));
  }
  return keyCache;
}
export function validateMediaUrl(value: string) {
  const url = new URL(value);
  if (value.length > 8192 || url.protocol !== 'https:' || url.username || url.password || (url.port && url.port !== '443') || !/^(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]+$/i.test(url.hostname) || /(?:^|\.)(?:localhost|local|internal|lan|home)$/.test(url.hostname)) throw Error('Invalid media URL');
  url.hash = '';
  return url;
}
export function isPublicIPv4(address: string) {
  const parts = address.split('.').map(Number);
  if (parts.length !== 4 || parts.some(part => !Number.isInteger(part) || part < 0 || part > 255)) return false;
  const [a, b, c] = parts;
  return !(a === 0 || a === 10 || a === 127 || a >= 224 || a === 100 && b >= 64 && b <= 127 || a === 169 && b === 254 || a === 172 && b >= 16 && b <= 31 || a === 192 && (b === 168 || b === 0 && (c === 0 || c === 2) || b === 88 && c === 99) || a === 198 && (b === 18 || b === 19 || b === 51 && c === 100) || a === 203 && b === 0 && c === 113);
}
function sanitizeHeaders(headers: Record<string, string>) {
  const clean: Record<string, string> = {};
  for (const [name, value] of Object.entries(headers)) {
    if (allowedHeaders.has(name.toLowerCase()) && typeof value === 'string' && value.length <= 2048 && !/[\r\n]/.test(value)) clean[name.toLowerCase()] = value;
  }
  return clean;
}
export async function signMedia(url: string, headers: Record<string, string> = {}, kind: MediaKind = 'auto', expires = Date.now() + 6 * 60 * 60 * 1000, playlistKey = '') {
  const data: MediaClaims = { url: validateMediaUrl(url).href, headers: sanitizeHeaders(headers), kind, expires };
  if (/^[A-Za-z0-9+/=]{16,512}$/.test(playlistKey)) data.key = playlistKey;
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), new TextEncoder().encode(JSON.stringify(data)));
  return '/api/video?token=' + Buffer.from(iv).toString('base64url') + '.' + Buffer.from(encrypted).toString('base64url');
}
export async function verifyMedia(token: string): Promise<MediaClaims> {
  if (token.length > 32000 || !/^[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+$/.test(token)) throw Error('Invalid video link');
  const [iv, payload] = token.split('.');
  const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(iv, 'base64url') }, await key(), Buffer.from(payload, 'base64url'));
  const data = JSON.parse(new TextDecoder().decode(bytes)) as MediaClaims;
  if (!Number.isFinite(data.expires) || data.expires <= Date.now() || !['playlist', 'asset', 'auto'].includes(data.kind)) throw Error('Video link expired');
  data.url = validateMediaUrl(data.url).href;
  data.headers = sanitizeHeaders(data.headers);
  if (data.key !== undefined && (typeof data.key !== 'string' || !/^[A-Za-z0-9+/=]{16,512}$/.test(data.key))) throw Error('Invalid video link');
  return data;
}

// Resolve and validate the address in the actual socket lookup, including redirects.
// Keeping IPv4 pinned here avoids a second unchecked DNS lookup or IPv6 mapping.
export const openMedia: MediaOpener = async (url, init) => new Promise((resolve, reject) => {
  validateMediaUrl(url.href);
  const outgoing = httpsRequest(url, {
    method: init.method, headers: { ...init.headers, 'accept-encoding': 'identity' },
    signal: init.signal, family: 4,
    lookup(hostname, _options, callback) {
      lookup(hostname, { family: 4, all: true }, (error, addresses) => {
        if (error) return callback(error, '', 4);
        if (!addresses.length || addresses.some(item => !isPublicIPv4(item.address))) return callback(new Error('Invalid media address'), '', 4);
        callback(null, addresses[0].address, 4);
      });
    },
  }, incoming => {
    const headers = new Headers();
    for (const [name, value] of Object.entries(incoming.headers)) if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
    const status = incoming.statusCode || 502;
    const noBody = init.method === 'HEAD' || [204, 205, 304].includes(status);
    if (noBody) incoming.resume();
    const body = noBody ? null : Readable.toWeb(incoming, { strategy: { highWaterMark: 64 * 1024, size: (chunk: Uint8Array) => chunk.byteLength } }) as ReadableStream<Uint8Array>;
    resolve(new Response(body, { status, headers }));
  });
  outgoing.setTimeout(20000, () => outgoing.destroy(new Error('Media source timed out')));
  outgoing.on('error', reject);
  outgoing.end();
});

async function upstream(data: MediaClaims, init: Parameters<MediaOpener>[1], opener: MediaOpener) {
  let url = validateMediaUrl(data.url);
  for (let redirect = 0; redirect <= 4; redirect++) {
    const response = await opener(url, init);
    if ([301, 302, 303, 307, 308].includes(response.status) && response.headers.get('location')) {
      await response.body?.cancel();
      url = validateMediaUrl(new URL(response.headers.get('location')!, url).href);
    } else return { response, url };
  }
  throw Error('Too many media redirects');
}

export function decodePlaylist(text: string, key: string) {
  const mask = Buffer.from(key, 'base64');
  if (!mask.length) throw Error('Invalid media playlist');
  const packed = Buffer.from(text.replace(/\s+/g, ''), 'base64');
  if (!packed.length) throw Error('Invalid media playlist');
  for (let index = 0; index < packed.length; index++) packed[index] ^= mask[index % mask.length];
  return new TextDecoder().decode(packed);
}
export async function rewritePlaylist(text: string, base: URL, claims: MediaClaims) {
  if (claims.key && !text.replace(/^\uFEFF/, '').trimStart().startsWith('#EXTM3U')) text = decodePlaylist(text, claims.key);
  if (!text.replace(/^\uFEFF/, '').trimStart().startsWith('#EXTM3U')) throw Error('Invalid media playlist');
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const variables = new Map<string, string>();
  for (const line of lines) if (line.startsWith('#EXT-X-DEFINE:')) {
    const name = line.match(/\bNAME="([^"]+)"/)?.[1], value = line.match(/\bVALUE="([^"]*)"/)?.[1];
    if (name && value !== undefined) variables.set(name, value);
    const parameter = line.match(/\bQUERYPARAM="([^"]+)"/)?.[1];
    if (parameter) variables.set(parameter, base.searchParams.get(parameter) || '');
  }
  let count = 0;
  const signed = new Map<string, Promise<string>>();
  const wrap = (uri: string, kind: MediaKind) => {
    if (++count > 4000) throw Error('Media playlist is too large');
    const expanded = uri.replace(/\{\$([^}]+)\}/g, (_match, name: string) => { const value = variables.get(name); if (value === undefined) throw Error('Unknown playlist variable'); return value; });
    const target = validateMediaUrl(new URL(expanded, base).href).href;
    const cacheKey = kind + ':' + target;
    if (!signed.has(cacheKey)) signed.set(cacheKey, signMedia(target, claims.headers, kind, claims.expires, kind === 'playlist' ? claims.key : ''));
    return signed.get(cacheKey)!;
  };
  const rewritten = await Promise.all(lines.map(async (line, index) => {
    const value = line.trim();
    // The static variants are sufficient; do not send steering requests off-site.
    if (value.startsWith('#EXT-X-CONTENT-STEERING:')) return '';
    if (value && !value.startsWith('#')) return wrap(value, lines[index - 1]?.startsWith('#EXT-X-STREAM-INF:') ? 'playlist' : 'auto');
    const kind = /^#EXT-X-(?:MEDIA|I-FRAME-STREAM-INF|IMAGE-STREAM-INF|RENDITION-REPORT):/.test(value) ? 'playlist' : 'asset';
    let result = line;
    for (const match of line.matchAll(/\bURI="([^"]+)"/g)) result = result.replace(match[0], `URI="${await wrap(match[1], kind)}"`);
    return result;
  }));
  const body = rewritten.join('\n');
  if (Buffer.byteLength(body) > 8 * 1024 * 1024) throw Error('Media playlist is too large');
  return body;
}

async function playlistText(response: Response) {
  if (!response.body) throw Error('Empty media playlist');
  const encoding = response.headers.get('content-encoding');
  const raw = Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]);
  const body = encoding === 'gzip' ? raw.pipe(createGunzip()) : encoding === 'br' ? raw.pipe(createBrotliDecompress()) : encoding === 'deflate' ? raw.pipe(createInflate()) : raw;
  const chunks: Buffer[] = []; let size = 0;
  try {
    for await (const chunk of body) { const bytes = Buffer.from(chunk); size += bytes.length; if (size > 2 * 1024 * 1024) throw Error('Media playlist is too large'); chunks.push(bytes); }
    return Buffer.concat(chunks).toString('utf8');
  } finally { body.destroy(); raw.destroy(); }
}

export async function proxyVideo(request: Request, opener: MediaOpener = openMedia) {
  const error = (message: string, status: number) => Response.json({ error: message }, { status, headers: { 'Cache-Control': 'no-store' } });
  const token = new URL(request.url).searchParams.get('token');
  if (!token) return error('Missing video link.', 400);
  if (!process.env.MEDIA_PROXY_SIGNING_KEY && !process.env.SUBTITLE_SIGNING_KEY) return error('Video playback is not configured.', 503);
  let claims: MediaClaims;
  try { claims = await verifyMedia(token); } catch { return error('Video link is invalid or expired. Refresh sources.', 403); }
  const range = request.headers.get('range');
  if (range && !/^bytes=(?:\d+-\d*|-\d+)$/.test(range)) return error('Invalid video byte range.', 400);
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (request.signal.aborted) cancel(); else request.signal.addEventListener('abort', cancel, { once: true });
  try {
    const headers: Record<string, string> = { 'user-agent': 'Mozilla/5.0', ...claims.headers };
    if (headers.referer && !headers.origin) { try { headers.origin = new URL(headers.referer).origin; } catch {} }
    if (range && claims.kind !== 'playlist') headers.range = range;
    const ifRange = request.headers.get('if-range');
    if (headers.range && ifRange && ifRange.length < 512) headers['if-range'] = ifRange;
    const method = request.method === 'HEAD' ? 'HEAD' : 'GET';
    const { response, url } = await upstream(claims, { method, headers, signal: controller.signal }, opener);
    const output = new Headers({ 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    if (response.status === 416) { await response.body?.cancel(); const contentRange = response.headers.get('content-range'); if (contentRange) output.set('content-range', contentRange); return new Response(null, { status: 416, headers: output }); }
    if (!response.ok) { await response.body?.cancel(); controller.abort(); return error(response.status === 403 ? 'This video source is blocking playback. Try another source.' : 'This video source is unavailable. Try another source.', 502); }
    const type = response.headers.get('content-type') || '';
    if (/text\/html|application\/(?:json|xml)/i.test(type)) { await response.body?.cancel(); return error('This source did not return playable video. Try another source.', 502); }
    const playlist = claims.kind === 'playlist' || claims.kind === 'auto' && (/mpegurl/i.test(type) || /\.m3u8?(?:$|\?)/i.test(url.href));
    if (playlist) {
      output.set('Content-Type', 'application/vnd.apple.mpegurl');
      if (method === 'HEAD') { await response.body?.cancel(); return new Response(null, { headers: output }); }
      const text = await playlistText(response);
      return new Response(await rewritePlaylist(text, url, claims), { headers: output });
    }
    output.set('Content-Type', /^video\/|^audio\/|^text\/vtt|application\/(?:octet-stream|mp4)/i.test(type) ? type : 'application/octet-stream');
    for (const name of ['content-length', 'content-range', 'accept-ranges', 'content-encoding', 'etag', 'last-modified']) { const value = response.headers.get(name); if (value) output.set(name, value); }
    // Forward bytes with backpressure; never buffer a complete video or segment.
    return new Response(method === 'HEAD' ? null : response.body, { status: response.status, headers: output });
  } catch { controller.abort(); return error('The video source could not be reached. Try another source.', 502); }
}
