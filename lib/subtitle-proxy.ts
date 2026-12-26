import { Buffer } from 'node:buffer';

const hosts = ['pengu.uk', 'broforgotsave.online', 'rundowncdn.top', 'strem.io', 'mysubsplay.com', 'anime-dunya.com', '23t3k20.top'];
const permittedHeaders = new Set(['referer', 'origin', 'user-agent', 'accept']);
type Claims = { url: string; headers: Record<string, string>; expires: number };
let cachedSecret = '', cachedKey: Promise<CryptoKey> | undefined;
function key() {
  const secret = process.env.SUBTITLE_SIGNING_KEY;
  if (!secret) throw Error('Subtitle signing is not configured');
  if (cachedSecret !== secret || !cachedKey) {
    cachedSecret = secret;
    cachedKey = crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret)).then(bytes => crypto.subtle.importKey('raw', bytes, 'AES-GCM', false, ['encrypt', 'decrypt']));
  }
  return cachedKey;
}
export function validateSubtitleUrl(value: string) {
  const url = new URL(value);
  const extra = (process.env.SUBTITLE_ALLOWED_HOSTS || '').split(',').map(x => x.trim().toLowerCase()).filter(Boolean);
  if (value.length > 4096 || url.protocol !== 'https:' || url.username || url.password || url.port && url.port !== '443' || ![...hosts, ...extra].some(host => url.hostname === host || url.hostname.endsWith('.' + host))) throw Error('Invalid subtitle host');
  return url.href;
}
export async function signSubtitle(url: string, headers: Record<string, string> = {}, expires = Date.now() + 2 * 60 * 60 * 1000) {
  const allowed = Object.fromEntries(Object.entries(headers).filter(([name, value]) => permittedHeaders.has(name.toLowerCase()) && typeof value === 'string' && value.length <= 2048 && !/[\r\n]/.test(value)).slice(0, 4));
  const data: Claims = { url: validateSubtitleUrl(url), headers: allowed, expires };
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await key(), new TextEncoder().encode(JSON.stringify(data)));
  const token = Buffer.from(iv).toString('base64url') + '.' + Buffer.from(encrypted).toString('base64url');
  return '/api/subtitles?token=' + token;
}
export async function verifySubtitle(token: string): Promise<Claims> {
  if (token.length > 20000 || !/^[A-Za-z0-9_-]{16}\.[A-Za-z0-9_-]+$/.test(token)) throw Error('Invalid subtitle link');
  const [iv, payload] = token.split('.');
  const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(iv, 'base64url') }, await key(), Buffer.from(payload, 'base64url'));
  const data = JSON.parse(new TextDecoder().decode(bytes)) as Claims;
  if (!Number.isFinite(data.expires) || data.expires <= Date.now()) throw Error('Subtitle link expired');
  data.url = validateSubtitleUrl(data.url);
  return data;
}
export function toWebVtt(text: string) {
  const body = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trimStart();
  if (/^WEBVTT(?:\s|$)/.test(body)) return body;
  if (!/\d{2}:\d{2}:\d{2}[,.]\d{3}\s*-->/.test(body)) throw Error('Unsupported subtitle format');
  return 'WEBVTT\n\n' + body.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
}
export async function loadSubtitle(data: Claims, fetcher: typeof fetch = fetch) {
  let url = data.url;
  const signal = AbortSignal.timeout(15000);
  for (let redirect = 0; redirect <= 4; redirect++) {
    validateSubtitleUrl(url);
    const response = await fetcher(url, { headers: data.headers, redirect: 'manual', signal });
    if (response.status >= 300 && response.status < 400 && response.headers.get('location')) {
      url = new URL(response.headers.get('location')!, url).href;
      await response.body?.cancel(); continue;
    }
    if (!response.ok || !response.body) {
      await response.body?.cancel();
      if (response.status === 403) throw Error('Subtitle provider blocked the download');
      throw Error('Subtitle provider unavailable');
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = []; let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read(); if (done) break;
        total += value.byteLength;
        if (total > 2 * 1024 * 1024) throw Error('Subtitle file too large');
        chunks.push(value);
      }
    } finally { await reader.cancel(); }
    return toWebVtt(Buffer.concat(chunks).toString('utf8'));
  }
  throw Error('Too many subtitle redirects');
}
