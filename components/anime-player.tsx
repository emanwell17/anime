'use client';
import { useEffect, useRef, useState } from 'react';
type Source = { id: string; name: string; description: string; url: string };
export default function AnimePlayer({ seriesId, season, episode, title }: { seriesId: number; season: number; episode: number; title: string }) {
  const [sources, setSources] = useState<Source[]>([]), [source, setSource] = useState<Source | null>(null);
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [playError, setPlayError] = useState(''), [unsupported, setUnsupported] = useState(0), [retry, setRetry] = useState(0);
  const video = useRef<HTMLVideoElement>(null), lastSave = useRef(0);
  const progressKey = `yoru-progress-${seriesId}-${season}-${episode}`;
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setSources([]); setSource(null); setError(''); setUnsupported(0);
    fetch('/api/streams?' + new URLSearchParams({ seriesId: String(seriesId), season: String(season), episode: String(episode) }), { signal: controller.signal }).then(async response => {
      const data = await response.json() as { error?: string; sources: Source[]; unsupportedCount: number };
      if (!response.ok) throw Error(data.error || 'Could not load sources.');
      if (!controller.signal.aborted) { setSources(data.sources); setSource(data.sources[0] || null); setUnsupported(data.unsupportedCount); }
    }).catch(e => { if (!controller.signal.aborted) setError(e.message || 'Could not load sources.'); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [seriesId, season, episode, retry]);
  useEffect(() => {
    const element = video.current; if (!element || !source) return;
    let cancelled = false; let destroy: (() => void) | undefined;
    setPlayError('');
    const url = source.url;
    const isHls = /\.m3u8(?:$|\?)/i.test(url) || /\bhls\b/i.test(source.name);
    if (isHls && !element.canPlayType('application/vnd.apple.mpegurl')) {
      import('hls.js').then(({ default: Hls }) => {
        if (cancelled) return;
        if (!Hls.isSupported()) { setPlayError('This browser cannot play HLS video. Try a different source or browser.'); return; }
        const hls = new Hls(); destroy = () => hls.destroy();
        hls.on(Hls.Events.ERROR, (_event, data) => { if (data.fatal) setPlayError('This source could not play. Try another source; it may use an unsupported format or block browser access.'); });
        hls.loadSource(url); hls.attachMedia(element);
      }).catch(() => { if (!cancelled) setPlayError('The HLS player could not load. Refresh and try again.'); });
    } else { element.src = url; element.load(); }
    return () => { cancelled = true; destroy?.(); element.pause(); element.removeAttribute('src'); element.load(); };
  }, [source]);
  function saveProgress(force = false) {
    const element = video.current; if (!element || !Number.isFinite(element.currentTime)) return;
    if (!force && Date.now() - lastSave.current < 5000) return;
    lastSave.current = Date.now();
    try { localStorage.setItem(progressKey, String(element.ended ? 0 : element.currentTime)); } catch {}
  }
  return <section className="player" aria-label="Episode player">
    <p className="eyebrow">SEASON {season} · EPISODE {episode}</p><h3>{title}</h3>
    {loading && <p role="status">Finding episode sources…</p>}
    {error && <p role="alert">{error}</p>}
    {!loading && !error && !sources.length && <p>No browser-playable sources were returned for this episode.</p>}
    {!loading && <button className="secondary" onClick={() => setRetry(v => v + 1)}>Refresh sources</button>}
    {unsupported > 0 && <p className="source-note">{unsupported} source{unsupported === 1 ? '' : 's'} require an external player or special request headers.</p>}
    {sources.length > 0 && <><label className="source-label">Playback source<select value={source?.id || ''} onChange={e => setSource(sources.find(s => s.id === e.target.value) || null)}>{sources.map(s => <option key={s.id} value={s.id}>{s.name} {s.description.slice(0, 70)}</option>)}</select></label>
    {source?.description && <p className="source-description">{source.description}</p>}
    <video ref={video} controls playsInline preload="metadata" onError={() => setPlayError('This source could not play. Try a different source; its format or browser access may be unsupported.')} onLoadedMetadata={() => { try { const time = Number(localStorage.getItem(progressKey)); if (video.current && time > 0 && time < video.current.duration - 5) video.current.currentTime = time; } catch {} }} onTimeUpdate={() => saveProgress()} onPause={() => saveProgress(true)} onEnded={() => saveProgress(true)} />
    {playError && <p role="alert">{playError}</p>}<p className="source-note">Watch progress is saved on this browser.</p></>}
  </section>;
}
