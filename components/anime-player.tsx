'use client';
import { useEffect, useRef, useState } from 'react';
import { subtitleLanguage, subtitleLabel } from '../lib/subtitle-language';
import { syncSubtitleCues } from '../lib/subtitle-sync';
import { Play, Pause, RotateCcw, RotateCw, Volume2, VolumeX, Settings, Captions, Maximize, Minimize, X, Check, RefreshCw, Minus, Plus } from 'lucide-react';

type Subtitle = { id: string; label: string; language: string; url: string; trackIndex?: number };
type Source = { id: string; name: string; description: string; url: string; format?: string; subtitles?: Subtitle[] };

export default function AnimePlayer({ seriesId, season, episode, title, seriesName, next, onNext, onClose }: { seriesId: number; season: number; episode: number; title: string; seriesName?: string; next?: { number: number; title: string } | null; onNext?: () => void; onClose: () => void }) {
  const params = new URLSearchParams({ seriesId: String(seriesId), season: String(season), episode: String(episode) });
  const [pending, setPending] = useState(params.toString());
    const [ended, setEnded] = useState(false);
 const [isFullscreen, setIsFullscreen] = useState(false);
  const [sources, setSources] = useState<Source[]>([]), [source, setSource] = useState<Source | null>(null);
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [playError, setPlayError] = useState(''), [unsupported, setUnsupported] = useState(0), [retry, setRetry] = useState(0);
  const video = useRef<HTMLVideoElement>(null), lastSave = useRef(0);
  const failedSources = useRef(new Set<string>());
  const [sourceNotice, setSourceNotice] = useState('');
  const [requestedTime, setRequestedTime] = useState(0);
  const [paused, setPaused] = useState(true), [muted, setMuted] = useState(true), [volume, setVolume] = useState(1), [time, setTime] = useState(0), [duration, setDuration] = useState(0), [buffered, setBuffered] = useState(0), [buffering, setBuffering] = useState(false), [panel, setPanel] = useState<'settings' | 'subtitles' | null>(null), [visible, setVisible] = useState(true);
  const [subtitleFallback, setSubtitleFallback] = useState(false);
 const surface = useRef<HTMLElement>(null), hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
if (pending !== params.toString()) { setPending(params.toString()); setLoading(true); setSource(null); setSources([]); setError(''); setPlayError(''); setUnsupported(0); setSourceNotice(''); setBuffering(false); setSubtitleFallback(false); }

  function failSource(message: string) {
    if (!source || failedSources.current.has(source.id) || pending !== params.toString()) return;
    saveProgress(true);
    failedSources.current.add(source.id);
    const next = sources.find(candidate => !failedSources.current.has(candidate.id));
    if (next) {
      setPlayError(''); setSourceNotice('Trying another server…'); setSource(next);
    } else { setSourceNotice(''); setPlayError(message); }
  }

 const [subtitleId, setSubtitleId] = useState('off'), [subtitleError, setSubtitleError] = useState('');
  const [subtitleUrl, setSubtitleUrl] = useState(''), [subtitleLoading, setSubtitleLoading] = useState(false), [subtitleRetry, setSubtitleRetry] = useState(0);
  const progressKey = `yoru-progress-${seriesId}-${season}-${episode}`;
  const hlsPlayer = useRef<import('hls.js').default | null>(null);
  const [hlsTracks, setHlsTracks] = useState<Subtitle[]>([]);
    const [subtitleDelay, setSubtitleDelay] = useState(0);
  useEffect(() => { setSubtitleDelay(0); }, [source, subtitleId]);
  function applySubtitleDelay() {
    if (video.current) for (const track of Array.from(video.current.textTracks)) syncSubtitleCues(track.cues, subtitleDelay);
  }
  useEffect(() => {
    applySubtitleDelay();
    const timer = setInterval(applySubtitleDelay, 500);
    return () => clearInterval(timer);
  }, [subtitleDelay, subtitleUrl]);
  const availableSubtitles = source?.subtitles?.length && !subtitleFallback ? source.subtitles : hlsTracks;
  useEffect(() => { setSubtitleFallback(false); }, [source]);
  useEffect(() => {
    let language = 'en'; try { language = localStorage.getItem('yoru-subtitle-language') || 'en'; } catch {}
    setSubtitleId(language === 'off' ? 'off' : availableSubtitles.find(s => s.language === language)?.id || 'off');
    setSubtitleError('');
  }, [source, availableSubtitles]);
  function applySubtitle() {
    applySubtitleDelay();
    const selected = availableSubtitles.find(track => track.id === subtitleId);
    if (hlsPlayer.current) {
      hlsPlayer.current.subtitleTrack = selected?.trackIndex ?? -1;
      hlsPlayer.current.subtitleDisplay = selected?.trackIndex !== undefined;
    } else if (video.current) {
      Array.from(video.current.textTracks).forEach((track, index) => { track.mode = selected?.trackIndex === index ? 'showing' : 'disabled'; });
    }
    video.current?.querySelectorAll('track').forEach(track => { track.track.mode = track.dataset.subtitleId === subtitleId ? 'showing' : 'disabled'; });
  }
  useEffect(() => {
    const selected = availableSubtitles.find(track => track.id === subtitleId && track.trackIndex === undefined);
    const controller = new AbortController();
    let objectUrl = '';
    setSubtitleUrl(''); setSubtitleError(''); setSubtitleLoading(!!selected);
    if (selected) {
      fetch(selected.url, { signal: controller.signal }).then(async response => {
        if (!response.ok) {
          const data = await response.json().catch(() => ({})) as { error?: string };
          throw Error(data.error || 'This subtitle could not load. Try another source or language.');
        }
        const text = await response.text();
        if (!text.replace(/^\uFEFF/, '').trimStart().startsWith('WEBVTT')) throw Error('The provider did not return a valid subtitle file. Try another source.');
        if (controller.signal.aborted) return;
        objectUrl = URL.createObjectURL(new Blob([text], { type: 'text/vtt' }));
        setSubtitleUrl(objectUrl);
      }).catch(error => { if (!controller.signal.aborted) { setSubtitleError(error.message || 'Subtitles could not load.'); if (hlsTracks.some(track => track.language === selected.language)) setSubtitleFallback(true); } }).finally(() => { if (!controller.signal.aborted) setSubtitleLoading(false); });
    }
    return () => { controller.abort(); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [source, subtitleId, subtitleRetry, availableSubtitles, hlsTracks]);
  useEffect(() => { applySubtitle(); }, [subtitleUrl, subtitleId]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setSources([]); setSource(null); setError(''); setUnsupported(0);
    failedSources.current.clear(); setSourceNotice('');
    fetch('/api/streams?' + new URLSearchParams({ seriesId: String(seriesId), season: String(season), episode: String(episode) }), { signal: controller.signal }).then(async response => {
      if (!response.ok) { const data = await response.json().catch(() => ({})) as { error?: string }; throw Error(data.error || 'Could not load sources.'); }
      const data = await response.json() as { error?: string; sources?: Source[]; unsupportedCount?: number };
      if (!controller.signal.aborted) { setSources(data.sources || []); setSource(data.sources?.[0] || null); setUnsupported(data.unsupportedCount || 0); }
    }).catch(e => { if (!controller.signal.aborted) setError(e.message || 'Could not load sources.'); }).finally(() => { if (!controller.signal.aborted) { setLoading(false); setRequestedTime(performance.now()); } });
    return () => controller.abort();
  }, [seriesId, season, episode, retry, pending]);
  useEffect(() => {
    const element = video.current; if (!element || !source) return;
    let cancelled = false; let destroy: (() => void) | undefined;
    let stallTimer: ReturnType<typeof setTimeout> | undefined;
    const stalled = () => { if (!stallTimer) stallTimer = setTimeout(() => { if (!cancelled) failSource(playError || 'All available sources failed to load. Refresh servers and try again.'); }, 20000); };
    const playing = () => { if (stallTimer) clearTimeout(stallTimer); stallTimer = undefined; setSourceNotice(''); };
    const mediaError = () => { if (!cancelled) failSource('This source could not play. Refresh servers or try another episode.'); };
    element.addEventListener('waiting', stalled);
    element.addEventListener('playing', playing);
    element.addEventListener('pause', playing);
    element.addEventListener('error', mediaError);
    stalled();
    setHlsTracks([]);
    setBuffered(0);
    const nativeTracks = () => {
      if (hlsPlayer.current) return;
      const external = new Set(Array.from(element.querySelectorAll('track')).map(track => track.track));
      const tracks = Array.from(element.textTracks).flatMap((track, index) => !external.has(track) && ['subtitles', 'captions'].includes(track.kind) ? [{ id: `hls:${index}`, label: `${subtitleLabel(subtitleLanguage(track.language))} · Embedded`, language: subtitleLanguage(track.language), url: '', trackIndex: index }] : []);
      setHlsTracks(previous => JSON.stringify(previous) === JSON.stringify(tracks) ? previous : tracks);
    };
    element.textTracks.addEventListener('addtrack', nativeTracks);
    element.addEventListener('loadedmetadata', nativeTracks);
    setPlayError(''); setEnded(false);
    const url = source.url;
    const isHls = source.format === 'hls' || /\.m3u8?(?:$|\?)/i.test(url);
    if (isHls) {
      import('hls.js').then(({ default: Hls }) => {
        if (cancelled) return;
        if (!Hls.isSupported()) {
          if (element.canPlayType('application/vnd.apple.mpegurl')) { element.src = url; element.load(); }
          else failSource('This browser cannot play this video format. Try a different browser.');
          return;
        }
        const hls = new Hls(); hlsPlayer.current = hls; hls.subtitleDisplay = false; destroy = () => { hlsPlayer.current = null; hls.destroy(); };
        hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_event, data) => {
          setHlsTracks(data.subtitleTracks.map((track, index) => ({ id: `hls:${index}`, label: `${subtitleLabel(subtitleLanguage(track.lang || 'und'))} · Embedded`, language: subtitleLanguage(track.lang || track.name || 'und'), url: '', trackIndex: index })));
        });
        hls.on(Hls.Events.ERROR, (_event, data) => { if (!cancelled && data.fatal) failSource('All available sources failed. Refresh servers or try another episode.'); });
        hls.loadSource(url); hls.attachMedia(element);
      }).catch(() => { if (!cancelled) setPlayError('The video player could not load. Refresh and try again.'); });
    } else { element.src = url; element.load(); }
    return () => { cancelled = true; if (stallTimer) clearTimeout(stallTimer); element.removeEventListener('waiting', stalled); element.removeEventListener('playing', playing); element.removeEventListener('pause', playing); element.removeEventListener('error', mediaError); element.textTracks.removeEventListener('addtrack', nativeTracks); element.removeEventListener('loadedmetadata', nativeTracks); destroy?.(); element.pause(); element.removeAttribute('src'); element.load(); };
  }, [source, playError]);
  function saveProgress(force = false) {
    const element = video.current; if (!element || !Number.isFinite(element.currentTime)) return;
    if (!force && Date.now() - lastSave.current < 5000) return;
    lastSave.current = Date.now();
    try { localStorage.setItem(progressKey, String(element.ended ? 0 : element.currentTime)); } catch {}
  }
  useEffect(() => () => { if (hideTimer.current) clearTimeout(hideTimer.current); }, []);

 // Keep the fullscreen icon in sync across standard, WebKit and iOS-native fullscreen.
 useEffect(() => {
  const sync = () => {
   const doc = document as Document & { webkitFullscreenElement?: Element | null };
   const element = video.current as (HTMLVideoElement & { webkitDisplayingFullscreen?: boolean }) | null;
   setIsFullscreen(!!(document.fullscreenElement || doc.webkitFullscreenElement || element?.webkitDisplayingFullscreen));
  };
  const element = video.current;
  document.addEventListener('fullscreenchange', sync);
  document.addEventListener('webkitfullscreenchange', sync);
  element?.addEventListener('webkitbeginfullscreen', sync);
  element?.addEventListener('webkitendfullscreen', sync);
  return () => {
   document.removeEventListener('fullscreenchange', sync);
   document.removeEventListener('webkitfullscreenchange', sync);
   element?.removeEventListener('webkitbeginfullscreen', sync);
   element?.removeEventListener('webkitendfullscreen', sync);
  };
 }, []);
  function reveal() { setVisible(true); if (hideTimer.current) clearTimeout(hideTimer.current); hideTimer.current = setTimeout(() => setVisible(false), 3000); }
  function toggle() { const v = video.current; if (!v || !source) return; if (v.paused) v.play().catch(() => setPlayError('Playback could not start. Try another source in Settings.')); else v.pause(); reveal(); }
  function seek(value: number) { const v = video.current; if (!v || !Number.isFinite(v.duration)) return; v.currentTime = Math.max(0, Math.min(v.duration, value)); setTime(v.currentTime); reveal(); }
  function fullscreen() {
  type Legacy = HTMLElement & { webkitRequestFullscreen?: () => void; webkitEnterFullscreen?: () => void };
  const doc = document as Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
  if (document.fullscreenElement) { document.exitFullscreen().catch(() => {}); return; }
  if (doc.webkitFullscreenElement) { doc.webkitExitFullscreen?.(); return; }
  const target = surface.current as Legacy | null;
  const element = video.current as Legacy | null;
  // iPhone Safari has no element fullscreen: hand off to the native video player.
  const nativeVideo = () => element?.webkitEnterFullscreen?.();
  if (target?.requestFullscreen) target.requestFullscreen().catch(nativeVideo);
  else if (target?.webkitRequestFullscreen) { try { target.webkitRequestFullscreen(); } catch { nativeVideo(); } }
  else nativeVideo();
 }
  function format(value: number) { if (!Number.isFinite(value)) return '00:00'; const sec = Math.floor(value); return (sec >= 3600 ? Math.floor(sec / 3600) + ':' : '') + String(Math.floor(sec / 60) % 60).padStart(2, '0') + ':' + String(sec % 60).padStart(2, '0'); }
  function subtitles(id: string) { setSubtitleId(id); try { localStorage.setItem('yoru-subtitle-language', availableSubtitles.find(s => s.id === id)?.language || 'off'); } catch {} }
  const showControls = visible || paused || !!panel || !!error || !!playError;
  const played = duration ? Math.min(100, (time / duration) * 100) : 0;
  const loaded = duration ? Math.min(100, (buffered / duration) * 100) : 0;
  const progressBg = `linear-gradient(to right, var(--amber) 0%, var(--amber) ${played}%, rgba(255,255,255,.28) ${played}%, rgba(255,255,255,.28) ${loaded}%, rgba(255,255,255,.12) ${loaded}%, rgba(255,255,255,.12) 100%)`;
  const failed = !!(error || playError || (!loading && !sources.length));

  return (
    <section
      ref={surface}
      className={'cinema-player' + (showControls ? ' controls-visible' : ' controls-hidden') + (ended ? ' is-ended' : '')}
      aria-label="Episode player"
      onPointerMove={reveal}
      onPointerDown={reveal}
      onFocusCapture={reveal}
      onKeyDown={e => {
        if ((e.target as HTMLElement).matches('input,select,button')) return;
        if (e.key === ' ') { e.preventDefault(); toggle(); }
        if (e.key === 'ArrowLeft') { e.preventDefault(); seek(time - 10); }
        if (e.key === 'ArrowRight') { e.preventDefault(); seek(time + 10); }
        if (e.key === 'm' || e.key === 'M') { e.preventDefault(); if (video.current) video.current.muted = !video.current.muted; }
        if (e.key === 'f' || e.key === 'F') { e.preventDefault(); fullscreen(); }
      }}
      tabIndex={0}
    >
      <video
        ref={video}
        crossOrigin="anonymous"
        playsInline
        autoPlay
        muted={muted}
        preload="metadata"
        aria-label={title}
        onClick={toggle}
        onDoubleClick={fullscreen}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => setBuffering(false)}
        onPlay={() => { setPaused(false); reveal(); }}
        onPause={() => { setPaused(true); saveProgress(true); }}
        onVolumeChange={() => { setMuted(!!video.current?.muted); setVolume(video.current?.volume ?? 1); }}
        onDurationChange={() => setDuration(Number.isFinite(video.current?.duration) ? video.current!.duration : 0)}
        onProgress={() => { const b = video.current?.buffered; setBuffered(b && b.length ? b.end(b.length - 1) : 0); }}
        onError={() => failSource('This source could not play. Refresh servers or try another episode.')}
        onLoadedMetadata={() => { applySubtitle(); try { const saved = Number(localStorage.getItem(progressKey)); if (video.current) video.current.currentTime = saved > 0 && saved < video.current.duration - 5 ? saved : 0; } catch {} }}
        onTimeUpdate={() => { setTime(video.current?.currentTime || 0); saveProgress(); }}
        onEnded={() => { setPaused(true); saveProgress(true); if (onNext && source && performance.now() - requestedTime > 15000) setEnded(true); }}
      >
        {subtitleUrl && availableSubtitles.filter(s => s.id === subtitleId && s.trackIndex === undefined).map(s => (
          <track key={subtitleUrl} default kind="subtitles" src={subtitleUrl} srcLang={s.language} label={s.label} data-subtitle-id={s.id} onLoad={applySubtitle} onError={() => setSubtitleError('The player could not read this subtitle file. Try another source.')} />
        ))}
      </video>

      <div className="cinema-top cinema-chrome">
        <button autoFocus className="cinema-close" aria-label="Close watch page" onClick={onClose}>
          <X size={20} aria-hidden="true" /><span>Close</span>
        </button>
        <div className="cinema-now">
          <span className="cinema-badge">S{season} · E{String(episode).padStart(2, '0')}</span>
          <span className="cinema-title">{seriesName} <span className="cinema-episode-name">{title}</span></span>
        </div>
      </div>

      {subtitleError && !panel && <p className="cinema-subtitle-notice" role="alert">Subtitles unavailable. Open Subtitles for details or choose another server in Settings.</p>}
      {sourceNotice && <p className="cinema-subtitle-notice" role="status">{sourceNotice}</p>}

      {(loading || buffering) && !error && !playError && (
        <div className="cinema-loading" role="status">
          <span className="cinema-spinner" />
          <span>{loading ? 'Finding episode sources…' : 'Loading video…'}</span>
        </div>
      )}

      {paused && !buffering && !failed && !panel && source && (
        <button className="cinema-bigplay cinema-chrome" aria-label="Play" onClick={toggle}>
          <Play size={30} fill="currentColor" aria-hidden="true" />
        </button>
      )}

      {failed && (
        <div className="cinema-message" role="alert">
          <h3>Unable to play this source</h3>
          <p>{error || playError || 'No playable sources are available for this episode.'}</p>
          <div className="cinema-message-actions">
            <button onClick={() => setPanel('settings')}>Choose server</button>
            <button onClick={() => { setPlayError(''); setRetry(v => v + 1); }}>Try again</button>
          </div>
        </div>
      )}

      {ended && !failed && !panel && next && (
        <div className="cinema-endcard" role="dialog" aria-label="Next episode">
          <span className="cinema-endcard-label">Up next</span>
          <h3>{next.title}</h3>
          <div className="cinema-endcard-actions">
            <button className="cinema-endcard-play" onClick={() => { setEnded(false); onNext?.(); }}><Play size={18} fill="currentColor" aria-hidden="true" /> Play next · E{next.number}</button>
            <button onClick={() => setEnded(false)}>Cancel</button>
          </div>
        </div>
      )}

      {panel && (
        <div className={panel === 'settings' ? 'cinema-panel settings' : 'cinema-panel subtitles'} aria-label={panel === 'settings' ? 'Playback settings' : 'Subtitles'}>
          <div className="cinema-panel-heading">
            <h3>{panel === 'settings' ? 'Servers' : 'Subtitles'}</h3>
            <button className="cinema-panel-close" aria-label="Close panel" onClick={() => setPanel(null)}><X size={17} aria-hidden="true" /></button>
          </div>
          {panel === 'settings' ? (
            <>
              <div className="cinema-option-list" role="radiogroup" aria-label="Playback server">
                {sources.map(s => (
                  <button key={s.id} role="radio" aria-checked={source?.id === s.id} className={source?.id === s.id ? 'cinema-option active' : 'cinema-option'} onClick={() => { failedSources.current.clear(); setSourceNotice(''); setSource(s); setPanel(null); }}>
                    <span className="cinema-option-check" aria-hidden="true">{source?.id === s.id ? <Check size={16} /> : null}</span>
                    <span className="cinema-option-copy">
                      <span className="cinema-option-title">{s.name}</span>
                      <span className="cinema-option-meta">{s.description || 'Auto'} · {s.format === 'hls' ? 'HLS' : s.format === 'direct' ? 'MP4' : 'Stream'}</span>
                    </span>
                  </button>
                ))}
                {loading ? (
                  <p className="cinema-panel-note cinema-panel-loading" role="status"><span className="cinema-spinner" aria-hidden="true" /> Finding episode sources…</p>
                ) : !sources.length ? (
                  <p className="cinema-panel-note">No servers are available for this episode yet.</p>
                ) : null}
              </div>
              <button className="cinema-refresh" onClick={() => { setPlayError(''); setRetry(v => v + 1); }}><RefreshCw size={15} aria-hidden="true" /> Refresh servers</button>
              {!loading && <p className="cinema-panel-note">{sources.length > 1 ? 'If a server stalls, the player switches to the next one on its own.' : 'Choose another episode if this server does not load.'}</p>}
              {unsupported > 0 && <p className="cinema-panel-note">Some servers are not supported in this browser.</p>}
            </>
          ) : (
            <>
              <div className="cinema-option-list subtitle-list" role="radiogroup" aria-label="Subtitle language">
                <button role="radio" aria-checked={subtitleId === 'off'} className={subtitleId === 'off' ? 'cinema-option active' : 'cinema-option'} onClick={() => subtitles('off')}>
                  <span className="cinema-option-check" aria-hidden="true">{subtitleId === 'off' ? <Check size={16} /> : null}</span>
                  <span className="cinema-option-copy">
                    <span className="cinema-option-title">Off</span>
                    <span className="cinema-option-meta">No subtitles</span>
                  </span>
                </button>
                {availableSubtitles.map(s => {
                  const [primary, ...rest] = s.label.split(' · ');
                  return (
                    <button key={s.id} role="radio" aria-checked={subtitleId === s.id} className={subtitleId === s.id ? 'cinema-option active' : 'cinema-option'} onClick={() => subtitles(s.id)}>
                      <span className="cinema-option-check" aria-hidden="true">{subtitleId === s.id ? <Check size={16} /> : null}</span>
                      <span className="cinema-option-copy">
                        <span className="cinema-option-title">{primary}</span>
                        <span className="cinema-option-meta">{rest.length ? rest.join(' · ') : s.language.toUpperCase()}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              {availableSubtitles.length > 0 && (
                <div className="subtitle-delay">
                  <div className="subtitle-delay-head">
                    <span>Subtitle delay</span>
                    <b>{subtitleDelay > 0 ? '+' : ''}{subtitleDelay.toFixed(1)} s</b>
                  </div>
                  <input
                    className="subtitle-delay-slider"
                    type="range"
                    aria-label="Subtitle delay in seconds"
                    min={-10}
                    max={10}
                    step={0.1}
                    value={subtitleDelay}
                    disabled={subtitleId === 'off'}
                    onChange={e => setSubtitleDelay(Number(e.target.value))}
                    style={{ background: `linear-gradient(to right, rgba(255,255,255,.2) ${((subtitleDelay + 10) / 20) * 100}%, rgba(255,255,255,.16) ${((subtitleDelay + 10) / 20) * 100}%)` }}
                  />
                  <div className="subtitle-delay-steps">
                    <button aria-label="Show subtitles 0.5 seconds earlier" disabled={subtitleDelay <= -10 || subtitleId === 'off'} onClick={() => setSubtitleDelay(v => Math.max(-10, v - 0.5))}><Minus size={15} aria-hidden="true" />0.5 s</button>
                    <button className="subtitle-delay-reset" disabled={subtitleId === 'off' || subtitleDelay === 0} onClick={() => setSubtitleDelay(0)}>Reset</button>
                    <button aria-label="Show subtitles 0.5 seconds later" disabled={subtitleDelay >= 10 || subtitleId === 'off'} onClick={() => setSubtitleDelay(v => Math.min(10, v + 0.5))}>0.5 s<Plus size={15} aria-hidden="true" /></button>
                  </div>
                  <p className="cinema-panel-note">Positive values show subtitles later. Timing resets when you change track or server.</p>
                </div>
              )}
              {!availableSubtitles.length && !subtitleLoading && !subtitleError && <p className="cinema-panel-note">No subtitles available for this server.</p>}
              {subtitleLoading && <p className="cinema-panel-note" role="status">Loading subtitles…</p>}
              {subtitleError && (
                <div className="cinema-panel-error" role="alert">
                  <p>{subtitleError}</p>
                  <button className="cinema-refresh" onClick={() => setSubtitleRetry(value => value + 1)}><RefreshCw size={15} aria-hidden="true" /> Retry subtitles</button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <div className="cinema-controls cinema-chrome">
        <input
          className="cinema-progress"
          type="range"
          aria-label="Seek video"
          min={0}
          max={duration || 1}
          step={0.1}
          value={Math.min(time, duration || 1)}
          disabled={!duration}
          style={{ background: progressBg }}
          onChange={e => seek(Number(e.target.value))}
        />
        <div className="cinema-control-row">
          <div className="cinema-transport">
            <button className="cinema-main" aria-label={paused ? 'Play' : 'Pause'} disabled={!source} onClick={toggle}>
              {paused ? <Play fill="currentColor" aria-hidden="true" /> : <Pause fill="currentColor" aria-hidden="true" />}
            </button>
            <button className="cinema-skip" aria-label="Rewind 10 seconds" onClick={() => seek(time - 10)}>
              <RotateCcw aria-hidden="true" /><span>10</span>
            </button>
            <button className="cinema-skip" aria-label="Forward 10 seconds" onClick={() => seek(time + 10)}>
              <RotateCw aria-hidden="true" /><span>10</span>
            </button>
            <div className="cinema-volume">
              <button aria-label={muted ? 'Unmute' : 'Mute'} onClick={() => { if (video.current) video.current.muted = !video.current.muted; }}>
                {muted || volume === 0 ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
              </button>
              <input
                className="cinema-volume-range"
                type="range"
                aria-label="Volume"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                style={{ background: `linear-gradient(to right, rgba(255,255,255,.85) ${(muted ? 0 : volume) * 100}%, rgba(255,255,255,.18) ${(muted ? 0 : volume) * 100}%)` }}
                onChange={e => { const v = video.current; if (!v) return; const val = Number(e.target.value); v.volume = val; v.muted = val === 0; reveal(); }}
              />
            </div>
            <span className="cinema-time">{format(time)} <span>/ {format(duration)}</span></span>
          </div>
          <div className="cinema-options">
            <button aria-label="Subtitles" aria-expanded={panel === 'subtitles'} className={panel === 'subtitles' ? 'is-active' : ''} onClick={() => setPanel(panel === 'subtitles' ? null : 'subtitles')}>
              <Captions aria-hidden="true" />
            </button>
            <button aria-label="Playback settings" aria-expanded={panel === 'settings'} className={panel === 'settings' ? 'is-active' : ''} onClick={() => setPanel(panel === 'settings' ? null : 'settings')}>
              <Settings aria-hidden="true" />
            </button>
            <button aria-label={isFullscreen ? 'Exit fullscreen' : 'Toggle fullscreen'} aria-pressed={isFullscreen} onClick={fullscreen}>
              {isFullscreen ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
