import { signSubtitle } from './subtitle-proxy.ts';
import { subtitleLanguage, subtitleLabel } from './subtitle-language.ts';
type Track = { id:string; label:string; language:string; url:string; release:string; group:string };
type ProviderTrack = { id?:string; lang?:string; url?:string; releaseGroup?:string; movieReleaseName?:string; subtitleFileName?:string };
export async function openSubtitles(videoId: string, fetcher: typeof fetch = fetch): Promise<Track[]> {
  if (!/^tt\d+(?::[1-9]\d*:[1-9]\d*)?$/.test(videoId)) return [];
  try {
    const type = videoId.includes(':') ? 'series' : 'movie';
    const response = await fetcher(`https://opensubtitles-v3.strem.io/subtitles/${type}/${encodeURIComponent(videoId)}.json`, { signal:AbortSignal.timeout(8000) });
    if (!response.ok) return [];
    const data = await response.json() as { subtitles?:ProviderTrack[] };
    if (!Array.isArray(data.subtitles)) return [];
    const tracks = await Promise.all(data.subtitles.slice(0,80).map(async (track, index) => {
      if (typeof track?.url !== 'string' || typeof track.lang !== 'string') return null;
      try {
        const target = new URL(track.url);
        if (target.protocol === 'http:' && (target.hostname === 'strem.io' || target.hostname.endsWith('.strem.io'))) target.protocol = 'https:';
        const language = subtitleLanguage(track.lang || 'und');
        const group = typeof track.releaseGroup === 'string' ? track.releaseGroup.slice(0,50) : '';
        const release = String(track.movieReleaseName || track.subtitleFileName || '').slice(0,180);
        return { id:`opensubtitles:${track.id || index}:${index}`, language, release, group, label:`${subtitleLabel(language)} · OpenSubtitles · ${release || group || `Candidate ${index + 1}`}`, url:await signSubtitle(target.href) };
      } catch { return null; }
    }));
    return tracks.filter((track): track is Track => track !== null).sort((a,b) => Number(b.language === 'en') - Number(a.language === 'en'));
  } catch { return []; }
}
