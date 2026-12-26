'use client';
import { useEffect, useRef, useState } from 'react';
import { subtitleLanguage, subtitleLabel } from '../lib/subtitle-language';
import { syncSubtitleCues } from '../lib/subtitle-sync';
import {Play,Pause,RotateCcw,RotateCw,Volume2,VolumeX,Settings,Captions,Maximize,X} from 'lucide-react';
type Subtitle = { id: string; label: string; language: string; url: string; trackIndex?: number };
type Source = { id: string; name: string; description: string; url: string; format?: string; subtitles?: Subtitle[] };
export default function AnimePlayer({ seriesId, season, episode, title, seriesName, onClose }: { seriesId: number; season: number; episode: number; title: string; seriesName?:string; onClose:()=>void }) {
  const [sources, setSources] = useState<Source[]>([]), [source, setSource] = useState<Source | null>(null);
  const [loading, setLoading] = useState(true), [error, setError] = useState(''), [playError, setPlayError] = useState(''), [unsupported, setUnsupported] = useState(0), [retry, setRetry] = useState(0);
  const video = useRef<HTMLVideoElement>(null), lastSave = useRef(0);
  const failedSources = useRef(new Set<string>());
  const [sourceNotice, setSourceNotice] = useState('');
  function failSource(message: string) {
    if (!source || failedSources.current.has(source.id)) return;
    saveProgress(true);
    failedSources.current.add(source.id);
    const next = sources.find(candidate => !failedSources.current.has(candidate.id));
    if (next) {
      setPlayError(''); setSourceNotice('Trying another playback source…'); setSource(next);
    } else { setSourceNotice(''); setPlayError(message); }
  }
  const [subtitleId, setSubtitleId] = useState('off'), [subtitleError, setSubtitleError] = useState('');
  const [subtitleUrl, setSubtitleUrl] = useState(''), [subtitleLoading, setSubtitleLoading] = useState(false), [subtitleRetry, setSubtitleRetry] = useState(0);
  const progressKey = `yoru-progress-${seriesId}-${season}-${episode}`;
  const hlsPlayer = useRef<import('hls.js').default | null>(null);
  const [hlsTracks, setHlsTracks] = useState<Subtitle[]>([]);
  const [subtitleFallback, setSubtitleFallback] = useState(false);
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
      const data = await response.json() as { error?: string; sources: Source[]; unsupportedCount: number };
      if (!response.ok) throw Error(data.error || 'Could not load sources.');
      if (!controller.signal.aborted) { setSources(data.sources); setSource(data.sources[0] || null); setUnsupported(data.unsupportedCount); }
    }).catch(e => { if (!controller.signal.aborted) setError(e.message || 'Could not load sources.'); }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [seriesId, season, episode, retry]);
  useEffect(() => {
    const element = video.current; if (!element || !source) return;
    let cancelled = false; let destroy: (() => void) | undefined;
    let stallTimer: ReturnType<typeof setTimeout> | undefined;
    const stalled = () => { if (!stallTimer) stallTimer = setTimeout(() => { if (!cancelled) failSource('All available sources failed to load. Refresh sources and try again.'); }, 20000); };
    const playing = () => { if (stallTimer) clearTimeout(stallTimer); stallTimer = undefined; setSourceNotice(''); };
    const mediaError = () => { if (!cancelled) failSource('This source could not play. Refresh sources or try another episode.'); };
    element.addEventListener('waiting', stalled);
    element.addEventListener('playing', playing);
    element.addEventListener('pause', playing);
    element.addEventListener('error', mediaError);
    stalled();
    setHlsTracks([]);
    const nativeTracks = () => {
      if (hlsPlayer.current) return;
      const external = new Set(Array.from(element.querySelectorAll('track')).map(track => track.track));
      const tracks = Array.from(element.textTracks).flatMap((track, index) => !external.has(track) && ['subtitles', 'captions'].includes(track.kind) ? [{ id: `hls:${index}`, label: `${subtitleLabel(subtitleLanguage(track.language))} · Embedded`, language: subtitleLanguage(track.language), url: '', trackIndex: index }] : []);
      setHlsTracks(previous => JSON.stringify(previous) === JSON.stringify(tracks) ? previous : tracks);
    };
    element.textTracks.addEventListener('addtrack', nativeTracks);
    element.addEventListener('loadedmetadata', nativeTracks);
    setPlayError('');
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
        hls.on(Hls.Events.ERROR, (_event, data) => { if (!cancelled && data.fatal) failSource('All available sources failed. Refresh sources or try another episode.'); });
        hls.loadSource(url); hls.attachMedia(element);
      }).catch(() => { if (!cancelled) setPlayError('The video player could not load. Refresh and try again.'); });
    } else { element.src = url; element.load(); }
    return () => { cancelled = true; if (stallTimer) clearTimeout(stallTimer); element.removeEventListener('waiting', stalled); element.removeEventListener('playing', playing); element.removeEventListener('pause', playing); element.removeEventListener('error', mediaError); element.textTracks.removeEventListener('addtrack', nativeTracks); element.removeEventListener('loadedmetadata', nativeTracks); destroy?.(); element.pause(); element.removeAttribute('src'); element.load(); };
  }, [source]);
  function saveProgress(force = false) {
    const element = video.current; if (!element || !Number.isFinite(element.currentTime)) return;
    if (!force && Date.now() - lastSave.current < 5000) return;
    lastSave.current = Date.now();
    try { localStorage.setItem(progressKey, String(element.ended ? 0 : element.currentTime)); } catch {}
  }
  const [paused,setPaused]=useState(true),[muted,setMuted]=useState(false),[time,setTime]=useState(0),[duration,setDuration]=useState(0),[buffering,setBuffering]=useState(false),[panel,setPanel]=useState<'settings'|'subtitles'|null>(null),[visible,setVisible]=useState(true);
  const surface=useRef<HTMLElement>(null),hideTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  useEffect(()=>()=>{if(hideTimer.current)clearTimeout(hideTimer.current)},[]);
  function reveal(){setVisible(true);if(hideTimer.current)clearTimeout(hideTimer.current);hideTimer.current=setTimeout(()=>setVisible(false),3000)}
  function toggle(){const v=video.current;if(!v||!source)return;if(v.paused)v.play().catch(()=>setPlayError('Playback could not start. Try another source in Settings.'));else v.pause();reveal()}
  function seek(value:number){const v=video.current;if(!v||!Number.isFinite(v.duration))return;v.currentTime=Math.max(0,Math.min(v.duration,value));setTime(v.currentTime);reveal()}
  function fullscreen(){if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});else surface.current?.requestFullscreen?.().catch(()=>{})}
  function format(value:number){if(!Number.isFinite(value))return '00:00';const sec=Math.floor(value);return (sec>=3600?Math.floor(sec/3600)+':':'')+String(Math.floor(sec/60)%60).padStart(2,'0')+':'+String(sec%60).padStart(2,'0')}
  function subtitles(id:string){setSubtitleId(id);try{localStorage.setItem('yoru-subtitle-language',availableSubtitles.find(s=>s.id===id)?.language||'off')}catch{}}
  const showControls=visible||paused||!!panel||!!error||!!playError;
  return <section ref={surface} className={'cinema-player '+(showControls?'controls-visible':'controls-hidden')} aria-label="Episode player" onPointerMove={reveal} onPointerDown={reveal} onFocusCapture={reveal} onKeyDown={e=>{if((e.target as HTMLElement).matches('input,select,button'))return;if(e.key===' '){e.preventDefault();toggle()}if(e.key==='ArrowLeft'){e.preventDefault();seek(time-10)}if(e.key==='ArrowRight'){e.preventDefault();seek(time+10)}}} tabIndex={0}>
    <video ref={video} crossOrigin="anonymous" playsInline autoPlay preload="metadata" aria-label={title} onClick={toggle} onDoubleClick={fullscreen} onWaiting={()=>setBuffering(true)} onPlaying={()=>setBuffering(false)} onPlay={()=>{setPaused(false);reveal()}} onPause={()=>{setPaused(true);saveProgress(true)}} onVolumeChange={()=>setMuted(!!video.current?.muted)} onDurationChange={()=>setDuration(Number.isFinite(video.current?.duration)?video.current!.duration:0)} onError={()=>failSource('This source could not play. Refresh sources or try another episode.')} onLoadedMetadata={()=>{applySubtitle();try{const value=Number(localStorage.getItem(progressKey));if(video.current&&value>0&&value<video.current.duration-5)video.current.currentTime=value}catch{}}} onTimeUpdate={()=>{setTime(video.current?.currentTime||0);saveProgress()}} onEnded={()=>{setPaused(true);saveProgress(true)}}>{subtitleUrl&&availableSubtitles.filter(s=>s.id===subtitleId && s.trackIndex===undefined).map(s=><track key={subtitleUrl} default kind="subtitles" src={subtitleUrl} srcLang={s.language} label={s.label} data-subtitle-id={s.id} onLoad={applySubtitle} onError={()=>setSubtitleError('The player could not read this subtitle file. Try another source.')}/>)}</video>
    {subtitleError&&!panel&&<p className="cinema-subtitle-notice" role="alert">Subtitles unavailable. Open Subtitles for details or choose another source in Settings.</p>}
    {sourceNotice&&<p className="cinema-subtitle-notice" role="status">{sourceNotice}</p>}<button autoFocus className="cinema-close cinema-chrome" aria-label="Close player" onClick={onClose}><X size={32}/></button>
    {(loading||buffering)&&!error&&!playError&&<div className="cinema-loading" role="status"><span className="cinema-spinner"/><span>{loading?'Finding episode sources…':'Loading video…'}</span></div>}
    {(error||playError||(!loading&&!sources.length))&&<div className="cinema-message" role="alert"><h3>Unable to play this source</h3><p>{error||playError||'No playable sources are available for this episode.'}</p><button onClick={()=>setPanel('settings')}>Choose source</button><button onClick={()=>{setPlayError('');setRetry(v=>v+1)}}>Try again</button></div>}
    {panel&&<div className="cinema-panel" aria-label={panel==='settings'?'Playback settings':'Subtitles'}><div className="cinema-panel-heading"><h3>{panel==='settings'?'Playback settings':'Subtitles'}</h3><button aria-label="Close settings" onClick={()=>setPanel(null)}><X size={20}/></button></div>{panel==='settings'?<><label>Playback source<select aria-label="Playback source" value={source?.id||''} onChange={e=>{failedSources.current.clear();setSourceNotice('');setSource(sources.find(s=>s.id===e.target.value)||null);setPanel(null)}}>{sources.map(s=><option key={s.id} value={s.id}>{s.name} {s.description.slice(0,60)}</option>)}</select></label><button className="cinema-refresh" onClick={()=>{setPlayError('');setRetry(v=>v+1)}}>Refresh sources</button>{unsupported>0&&<p>Some sources are unavailable in this browser.</p>}</>:<><label>Subtitle language<select aria-label="Subtitle language" value={subtitleId} onChange={e=>subtitles(e.target.value)}><option value="off">Off</option>{availableSubtitles.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</select></label>{availableSubtitles.length>0&&<div className="subtitle-delay"><label>Subtitle delay: {subtitleDelay.toFixed(1)} s</label><div><button disabled={subtitleDelay<=-10||subtitleId==='off'} onClick={()=>setSubtitleDelay(v=>Math.max(-10,v-0.5))}>Earlier −0.5 s</button><button disabled={subtitleId==='off'} onClick={()=>setSubtitleDelay(0)}>Reset</button><button disabled={subtitleDelay>=10||subtitleId==='off'} onClick={()=>setSubtitleDelay(v=>Math.min(10,v+0.5))}>Later +0.5 s</button></div><p>Positive delay shows subtitles later. Timing resets when you change tracks or sources.</p></div>}{!availableSubtitles.length&&<p>No subtitles available for this source.</p>}{subtitleLoading&&<p role="status">Loading subtitles…</p>}{subtitleError&&<><p role="alert">{subtitleError}</p><button onClick={()=>setSubtitleRetry(value=>value+1)}>Retry subtitles</button></>}</>}</div>}
    <div className="cinema-controls cinema-chrome"><input className="cinema-progress" type="range" aria-label="Seek video" min={0} max={duration||1} step={0.1} value={Math.min(time,duration||1)} disabled={!duration} style={{background:'linear-gradient(to right,#b69aff '+(duration?time/duration*100:0)+'%,#666 '+(duration?time/duration*100:0)+'%)'}} onChange={e=>seek(Number(e.target.value))}/><div className="cinema-control-row"><div className="cinema-transport"><button aria-label={paused?'Play':'Pause'} disabled={!source} onClick={toggle}>{paused?<Play fill="currentColor"/>:<Pause fill="currentColor"/>}</button><button className="cinema-skip" aria-label="Rewind 10 seconds" onClick={()=>seek(time-10)}><RotateCcw size={34}/><span>10</span></button><button className="cinema-skip" aria-label="Forward 10 seconds" onClick={()=>seek(time+10)}><RotateCw size={34}/><span>10</span></button><button aria-label={muted?'Unmute':'Mute'} onClick={()=>{if(video.current)video.current.muted=!video.current.muted}}>{muted?<VolumeX/>:<Volume2/>}</button><span className="cinema-time">{format(time)} <span>/ {format(duration)}</span></span></div><div className="cinema-now"><span className="cinema-badge">S{season} · E{episode}</span><span>{seriesName} <span className="cinema-episode-name">— {title}</span></span></div><div className="cinema-options"><button aria-label="Subtitles" aria-expanded={panel==='subtitles'} onClick={()=>setPanel(panel==='subtitles'?null:'subtitles')}><Captions/></button><button aria-label="Playback settings" aria-expanded={panel==='settings'} onClick={()=>setPanel(panel==='settings'?null:'settings')}><Settings/></button><button aria-label="Toggle fullscreen" onClick={fullscreen}><Maximize/></button></div></div></div>
  </section>;
}


