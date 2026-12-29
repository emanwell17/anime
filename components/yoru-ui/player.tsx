"use client";
import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import {
  Captions, Check, Maximize, Minimize, Minus, Pause, Play, Plus, RefreshCw, RotateCcw, RotateCw, Settings, Volume2, VolumeX, X,
} from "lucide-react";
import { cx, type YoruSource, type YoruSubtitle } from "./types";
import { subtitleLabel, subtitleLanguage, syncSubtitleCues, toVttBlobUrl } from "./subtitle";

export type PlayerNext = { number: number; title: string };

export type PlayerProps = {
  /** Series title shown in the top bar, before the episode title. */
  seriesName?: string;
  title: string;
  season: number;
  episode: number;
  /**
   * Playable servers. Pass your own list, or omit and supply `loadSources` to
   * fetch them. The player fails over to the next server when one errors or
   * stalls (after `stallTimeout` seconds without playback).
   */
  sources?: YoruSource[];
  /** Async loader for servers. Called on mount and whenever the episode or `reloadKey` changes. */
  loadSources?: () => Promise<YoruSource[]>;
  /** Change this to reload from `loadSources`. */
  reloadKey?: string | number;
  /** Called with each freshly loaded server list. */
  onSourcesLoaded?: (sources: YoruSource[]) => void;
  next?: PlayerNext | null;
  onNext?: () => void;
  /** Shows the top-left Close button. */
  onClose?: () => void;
  /** localStorage key prefix for resume position + subtitle language. Default "yoru-ui". */
  storageKey?: string;
  /** Seconds of playback before the "Up next" card may appear at the end. Default 15. */
  endCardDelay?: number;
  /** Seconds to wait on a stalled server before failing over. Default 20. */
  stallTimeout?: number;
  /** Start the first server muted (browser autoplay rules). Default true. */
  startMuted?: boolean;
  /** Called roughly every 5 s and on pause with the current time in seconds. */
  onProgress?: (seconds: number) => void;
  /** An element (ref) to send fullscreen instead of the player itself. */
  fullscreenRef?: RefObject<HTMLElement | null>;
  /** Extra copy for the error card when there are no servers (e.g. "No servers are available for this episode yet."). */
  emptyMessage?: string;
  className?: string;
};

type Panel = "settings" | "subtitles" | null;
type SubtitleLoad = { for: string; status: "idle" | "loading" | "ready" | "error"; url?: string; message?: string };

function formatTime(value: number) {
  if (!Number.isFinite(value)) return "00:00";
  const sec = Math.floor(value);
  return (sec >= 3600 ? Math.floor(sec / 3600) + ":" : "") + String(Math.floor(sec / 60) % 60).padStart(2, "0") + ":" + String(sec % 60).padStart(2, "0");
}

function sourceType(item: YoruSource) {
  return item.format === "hls" ? "HLS" : item.format === "direct" || item.format === "mp4" ? "MP4" : "Stream";
}

function readLanguage(key: string) {
  try {
    return localStorage.getItem(key) || "en";
  } catch {
    return "en";
  }
}

const EMPTY: YoruSource[] = [];

/**
 * Monochrome video player: HLS (via hls.js, bundled dynamically) with native
 * fallback for MP4, automatic server failover, a servers panel, a subtitles
 * panel with live delay adjustment, an "Up next" end card and keyboard shortcuts.
 */
export function VideoPlayer(props: PlayerProps) {
  const {
    seriesName, title, season, episode, sources = EMPTY, loadSources, reloadKey, onSourcesLoaded, next, onNext, onClose,
    storageKey = "yoru-ui", endCardDelay = 15, stallTimeout = 20, startMuted = true, onProgress, fullscreenRef, emptyMessage, className,
  } = props;

  // ---- servers ------------------------------------------------------------
  const [loaded, setLoaded] = useState<{ list: YoruSource[]; currentId: string | null }>(() => ({
    list: sources, currentId: sources[0]?.id ?? null,
  }));
  const [fetchError, setFetchError] = useState("");
  const [settled, setSettled] = useState(!loadSources || sources.length > 0);
  const [reloadTick, setReloadTick] = useState(0);
  const [frame, setFrame] = useState(0); // bumped to re-attach the same server on "Try again"

  // Adopt a new externally supplied `sources` array (render-time reset, no effect).
  const [prevSources, setPrevSources] = useState(sources);
  if (prevSources !== sources) {
    setPrevSources(sources);
    setLoaded({ list: sources, currentId: sources[0]?.id ?? null });
    setFetchError("");
    setSettled(true);
  }

  // ---- playback state -----------------------------------------------------
  const [sourceNotice, setSourceNotice] = useState("");
  const [paused, setPaused] = useState(true);
  const [muted, setMuted] = useState(startMuted);
  const [volume, setVolume] = useState(1);
  const [time, setTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [buffering, setBuffering] = useState(false);
  const [panel, setPanel] = useState<Panel>(null);
  const [visible, setVisible] = useState(true);
  const [playError, setPlayError] = useState("");
  const [ended, setEnded] = useState(false);
 const [isFullscreen, setIsFullscreen] = useState(false);

  // ---- subtitle state -----------------------------------------------------
  const languageKey = `${storageKey}-subtitle-language`;
  const [preferredLanguage, setPreferredLanguage] = useState(() => (typeof window === "undefined" ? "en" : readLanguage(languageKey)));
  const [chosenSubtitle, setChosenSubtitle] = useState<string | null>(null);
  const [hlsTracks, setHlsTracks] = useState<YoruSubtitle[]>([]);
  const [fallbackFor, setFallbackFor] = useState<string | null>(null);
  const [subtitleDelay, setSubtitleDelay] = useState(0);
  const [subtitleLoad, setSubtitleLoad] = useState<SubtitleLoad>({ for: "", status: "idle" });
  const [subtitleRetry, setSubtitleRetry] = useState(0);

  // ---- render-time resets (state derived from props/ids) -------------------
  const identity = `${seriesName ?? ""}|${season}|${episode}|${title}`;
  const [lastIdentity, setLastIdentity] = useState(identity);
  if (lastIdentity !== identity) {
    setLastIdentity(identity);
    setPaused(true);
    setBuffering(true);
    setTime(0);
    setDuration(0);
    setBuffered(0);
    setBuffering(false);
    setEnded(false);
    setPlayError("");
    setSourceNotice("");
    setPanel(null);
    setHlsTracks([]);
    setFallbackFor(null);
    setChosenSubtitle(null);
    setSettled(!loadSources || sources.length > 0);
    setFetchError("");
  }

  const currentId = loaded.currentId;
  const source = loaded.list.find((item) => item.id === currentId) ?? null;

  // A different server (or retry) gets a fresh attach session + subtitle choice.
  const attachKey = `${source?.id ?? ""}|${frame}`;
  const [lastAttachKey, setLastAttachKey] = useState(attachKey);
  if (lastAttachKey !== attachKey) {
    setLastAttachKey(attachKey);
    setBuffered(0);
    setBuffering(true);
    setHlsTracks([]);
    setPlayError("");
    setEnded(false);
    setFallbackFor(null);
    setChosenSubtitle(null);
    setPanel(null);
  }

  const availableSubtitles = source?.subtitles?.length && fallbackFor !== (source?.id ?? null) ? source.subtitles : hlsTracks;
  // Auto-pick the preferred language unless the viewer chose explicitly.
  const autoSubtitle = availableSubtitles.find((track) => track.language === preferredLanguage)?.id || "off";
  const subtitleId = chosenSubtitle === "off" ? "off" : chosenSubtitle && availableSubtitles.some((track) => track.id === chosenSubtitle) ? chosenSubtitle : autoSubtitle;

  const delayKey = `${source?.id ?? ""}|${subtitleId}`;
  const [lastDelayKey, setLastDelayKey] = useState(delayKey);
  if (lastDelayKey !== delayKey) {
    setLastDelayKey(delayKey);
    setSubtitleDelay(0);
  }

  // ---- refs ---------------------------------------------------------------
  const video = useRef<HTMLVideoElement>(null);
  const surface = useRef<HTMLElement>(null);
  const hlsPlayer = useRef<import("hls.js").default | null>(null);
  const failedSources = useRef(new Set<string>());
  const loadedRef = useRef(loaded);
  const playErrorRef = useRef(playError);
  const resolvedAt = useRef(0);
  const lastSave = useRef(0);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const progressCb = useRef(onProgress);

  const loading = !!loadSources && !settled && !fetchError && !loaded.list.length;
  const error = fetchError;
  const failed = !!(error || playError || (!loading && !loaded.list.length));

  useEffect(() => {
    loadedRef.current = loaded;
  }, [loaded]);
  useEffect(() => {
    playErrorRef.current = playError;
  }, [playError]);
  useEffect(() => {
    progressCb.current = onProgress;
  });
  useEffect(() => {
    resolvedAt.current = performance.now();
    failedSources.current.clear();
  }, [identity, sources]);
  useEffect(() => {
    if (!fetchError && !loading) resolvedAt.current = performance.now();
  }, [fetchError, loading]);

  // ---- source loading -----------------------------------------------------
  useEffect(() => {
    if (!loadSources) return;
    let cancelled = false;
    loadSources()
      .then((result) => {
        if (cancelled) return;
        setLoaded({ list: result, currentId: result[0]?.id ?? null });
        setFetchError("");
        setSettled(true);
        onSourcesLoaded?.(result);
      })
      .catch((reason) => {
        if (!cancelled) {
          setFetchError(reason instanceof Error ? reason.message : "Could not load sources.");
          setSettled(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [loadSources, season, episode, title, reloadKey, reloadTick, onSourcesLoaded]);

  // ---- progress persistence -----------------------------------------------
  const progressKey = `${storageKey}-progress-${season}-${episode}`;
  const saveProgress = useCallback((force = false) => {
    const element = video.current;
    if (!element || !Number.isFinite(element.currentTime)) return;
    if (!force && Date.now() - lastSave.current < 5000) return;
    lastSave.current = Date.now();
    try {
      localStorage.setItem(progressKey, String(element.ended ? 0 : element.currentTime));
    } catch {}
    progressCb.current?.(element.currentTime);
  }, [progressKey]);

  // ---- failover -----------------------------------------------------------
  const failSource = useCallback((message: string) => {
    const { list, currentId: activeId } = loadedRef.current;
    const current = list.find((item) => item.id === activeId);
    if (!current || failedSources.current.has(current.id)) return;
    saveProgress(true);
    failedSources.current.add(current.id);
    const candidate = list.find((item) => !failedSources.current.has(item.id));
    if (candidate) {
      setPlayError("");
      setSourceNotice("Trying another server…");
      setLoaded((previous) => ({ ...previous, currentId: candidate.id }));
    } else {
      setSourceNotice("");
      setPlayError(message);
    }
  }, [saveProgress]);

  const chooseServer = (id: string) => {
    failedSources.current.clear();
    setSourceNotice("");
    setPlayError("");
    setLoaded((previous) => ({ ...previous, currentId: id }));
    setPanel(null);
  };

  // ---- attach the current server to the <video> element -------------------
  const sourceUrl = source?.url ?? "";
  const sourceFormat = source?.format ?? "";
  useEffect(() => {
    const element = video.current;
    if (!element || !sourceUrl) return;
    let cancelled = false;
    let destroy: (() => void) | undefined;
    let stallTimer: ReturnType<typeof setTimeout> | undefined;
    const stalled = () => {
      if (!stallTimer) {
        stallTimer = setTimeout(() => {
          if (!cancelled) failSource(playErrorRef.current || "All available sources failed to load. Refresh servers and try again.");
        }, stallTimeout * 1000);
      }
    };
    const playing = () => {
      if (stallTimer) clearTimeout(stallTimer);
      stallTimer = undefined;
      setSourceNotice("");
    };
    const mediaError = () => {
      if (!cancelled) failSource("This source could not play. Refresh servers or try another episode.");
    };
    element.addEventListener("waiting", stalled);
    element.addEventListener("playing", playing);
    element.addEventListener("pause", playing);
    element.addEventListener("error", mediaError);
    stalled();
    const nativeTracks = () => {
      if (hlsPlayer.current) return;
      const externalTracks = new Set(Array.from(element.querySelectorAll("track")).map((track) => track.track));
      const tracks = Array.from(element.textTracks).flatMap((track, index) =>
        !externalTracks.has(track) && ["subtitles", "captions"].includes(track.kind)
          ? [{ id: `hls:${index}`, label: `${subtitleLabel(subtitleLanguage(track.language))} · Embedded`, language: subtitleLanguage(track.language), url: "", trackIndex: index }]
          : [],
      );
      setHlsTracks((previous) => (JSON.stringify(previous) === JSON.stringify(tracks) ? previous : tracks));
    };
    element.textTracks.addEventListener("addtrack", nativeTracks);
    element.addEventListener("loadedmetadata", nativeTracks);
    const url = sourceUrl;
    const isHls = sourceFormat === "hls" || /\.m3u8?(?:$|\?)/i.test(url);
    if (isHls) {
      import("hls.js")
        .then(({ default: Hls }) => {
          if (cancelled) return;
          if (!Hls.isSupported()) {
            if (element.canPlayType("application/vnd.apple.mpegurl")) {
              element.src = url;
              element.load();
            } else {
              failSource("This browser cannot play this video format. Try a different browser.");
            }
            return;
          }
          const hls = new Hls();
          hlsPlayer.current = hls;
          hls.subtitleDisplay = false;
          destroy = () => {
            hlsPlayer.current = null;
            hls.destroy();
          };
          hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_event, data) => {
            if (cancelled) return;
            setHlsTracks(
              data.subtitleTracks.map((track, index) => ({
                id: `hls:${index}`,
                label: `${subtitleLabel(subtitleLanguage(track.lang || track.name || "und"))} · Embedded`,
                language: subtitleLanguage(track.lang || track.name || "und"),
                url: "",
                trackIndex: index,
              })),
            );
          });
          hls.on(Hls.Events.ERROR, (_event, data) => {
            if (!cancelled && data.fatal) failSource("All available sources failed. Refresh servers or try another episode.");
          });
          hls.loadSource(url);
          hls.attachMedia(element);
        })
        .catch(() => {
          if (!cancelled) setPlayError("The video player could not load. Refresh and try again.");
        });
    } else {
      element.src = url;
      element.load();
    }
    return () => {
      cancelled = true;
      if (stallTimer) clearTimeout(stallTimer);
      element.removeEventListener("waiting", stalled);
      element.removeEventListener("playing", playing);
      element.removeEventListener("pause", playing);
      element.removeEventListener("error", mediaError);
      element.textTracks.removeEventListener("addtrack", nativeTracks);
      element.removeEventListener("loadedmetadata", nativeTracks);
      destroy?.();
      element.pause();
      element.removeAttribute("src");
      element.load();
    };
  }, [sourceUrl, sourceFormat, frame, failSource, stallTimeout]);

  // ---- subtitles ----------------------------------------------------------
  const applySubtitle = useCallback(() => {
    const element = video.current;
    if (element) for (const track of Array.from(element.textTracks)) syncSubtitleCues(track.cues, subtitleDelay);
    const selected = availableSubtitles.find((track) => track.id === subtitleId);
    if (hlsPlayer.current) {
      hlsPlayer.current.subtitleTrack = selected?.trackIndex ?? -1;
      hlsPlayer.current.subtitleDisplay = selected?.trackIndex !== undefined;
    } else if (element) {
      Array.from(element.textTracks).forEach((track, index) => {
        track.mode = selected?.trackIndex === index ? "showing" : "disabled";
      });
    }
    element?.querySelectorAll("track").forEach((track) => {
      track.track.mode = track.dataset.subtitleId === subtitleId ? "showing" : "disabled";
    });
  }, [availableSubtitles, subtitleId, subtitleDelay]);

  useEffect(() => {
    applySubtitle();
    const timer = setInterval(applySubtitle, 500);
    return () => clearInterval(timer);
  }, [applySubtitle]);

  // Download the chosen VTT/SRT file and turn it into a blob URL.
  const fileTrack = availableSubtitles.find((track) => track.id === subtitleId && track.trackIndex === undefined && track.url);
  const fileUrl = fileTrack?.url ?? "";
  const fileTrackId = fileTrack?.id ?? "";
  const fileLanguage = fileTrack?.language ?? "";
  useEffect(() => {
    if (!fileUrl) return;
    const controller = new AbortController();
    let objectUrl = "";
    fetch(fileUrl, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw Error("This subtitle could not load. Try another source or language.");
        const text = await response.text();
        if (controller.signal.aborted) return;
        objectUrl = toVttBlobUrl(text);
        setSubtitleLoad({ for: fileTrackId, status: "ready", url: objectUrl });
      })
      .catch((reason) => {
        if (controller.signal.aborted) return;
        const message = reason instanceof Error ? reason.message : "Subtitles could not load.";
        setSubtitleLoad({ for: fileTrackId, status: "error", message });
        // Fall back to an embedded track in the same language, when there is one.
        if (hlsTracks.some((track) => track.language === fileLanguage)) {
          setFallbackFor(source?.id ?? null);
          setChosenSubtitle(null);
        }
      });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [fileUrl, fileTrackId, fileLanguage, subtitleRetry, hlsTracks, source?.id]);

  const activeLoad: SubtitleLoad = !fileTrack ? { for: "", status: "idle" } : subtitleLoad.for === fileTrack.id ? subtitleLoad : { for: fileTrack.id, status: "loading" };
  const subtitleUrl = activeLoad.status === "ready" ? activeLoad.url ?? "" : "";
  const subtitleError = activeLoad.status === "error" ? activeLoad.message || "Subtitles could not load." : "";
  const subtitleLoading = activeLoad.status === "loading";

  useEffect(() => {
    applySubtitle();
  }, [subtitleUrl, applySubtitle]);

  const chooseSubtitles = (id: string) => {
    setChosenSubtitle(id);
    const language = availableSubtitles.find((item) => item.id === id)?.language || "off";
    setPreferredLanguage(language);
    try {
      localStorage.setItem(languageKey, language);
    } catch {}
  };

  // ---- controls -----------------------------------------------------------
  useEffect(() => () => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
  }, []);
  // Keep the fullscreen icon in sync across standard, WebKit and iOS-native fullscreen.
  useEffect(() => {
    const sync = () => {
      const doc = document as Document & { webkitFullscreenElement?: Element | null };
      const element = video.current as (HTMLVideoElement & { webkitDisplayingFullscreen?: boolean }) | null;
      setIsFullscreen(!!(document.fullscreenElement || doc.webkitFullscreenElement || element?.webkitDisplayingFullscreen));
    };
    const element = video.current;
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    element?.addEventListener("webkitbeginfullscreen", sync);
    element?.addEventListener("webkitendfullscreen", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
      element?.removeEventListener("webkitbeginfullscreen", sync);
      element?.removeEventListener("webkitendfullscreen", sync);
    };
  }, []);

  const reveal = useCallback(() => {
    setVisible(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => setVisible(false), 3000);
  }, []);

  const toggle = () => {
    const element = video.current;
    if (!element || !source) return;
    if (element.paused) element.play().catch(() => setPlayError("Playback could not start. Try another source in Settings."));
    else element.pause();
    reveal();
  };
  const seek = (value: number) => {
    const element = video.current;
    if (!element || !Number.isFinite(element.duration)) return;
    element.currentTime = Math.max(0, Math.min(element.duration, value));
    setTime(element.currentTime);
    reveal();
  };
  const fullscreen = () => {
    type Legacy = HTMLElement & { webkitRequestFullscreen?: () => void; webkitEnterFullscreen?: () => void };
    const doc = document as Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => void };
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
      return;
    }
    if (doc.webkitFullscreenElement) {
      doc.webkitExitFullscreen?.();
      return;
    }
    const target = (fullscreenRef?.current ?? surface.current) as Legacy | null;
    const element = video.current as Legacy | null;
    // iPhone Safari has no element fullscreen: hand off to the native video player.
    const nativeVideo = () => element?.webkitEnterFullscreen?.();
    if (target?.requestFullscreen) {
      target.requestFullscreen().catch(nativeVideo);
    } else if (target?.webkitRequestFullscreen) {
      try {
        target.webkitRequestFullscreen();
      } catch {
        nativeVideo();
      }
    } else {
      nativeVideo();
    }
  };
  const retryAll = () => {
    failedSources.current.clear();
    setPlayError("");
    setSourceNotice("");
    if (loadSources) setReloadTick((value) => value + 1);
    else setFrame((value) => value + 1);
  };

  const showControls = visible || paused || !!panel || !!error || !!playError;
  const played = duration ? Math.min(100, (time / duration) * 100) : 0;
  const loadedPct = duration ? Math.min(100, (buffered / duration) * 100) : 0;
  const progressBg = `linear-gradient(to right, var(--yoru-accent) 0%, var(--yoru-accent) ${played}%, rgba(255,255,255,.28) ${played}%, rgba(255,255,255,.28) ${loadedPct}%, rgba(255,255,255,.12) ${loadedPct}%, rgba(255,255,255,.12) 100%)`;

  return (
    <section
      ref={surface}
      className={cx("yoru-player", showControls ? "yoru-controls-visible" : "yoru-controls-hidden", ended && "yoru-is-ended", className)}
      aria-label="Video player"
      onPointerMove={reveal}
      onPointerDown={reveal}
      onFocusCapture={reveal}
      onKeyDown={(event) => {
        if ((event.target as HTMLElement).matches("input,select,button")) return;
        if (event.key === " ") {
          event.preventDefault();
          toggle();
        }
        if (event.key === "ArrowLeft") {
          event.preventDefault();
          seek(time - 10);
        }
        if (event.key === "ArrowRight") {
          event.preventDefault();
          seek(time + 10);
        }
        if (event.key === "m" || event.key === "M") {
          event.preventDefault();
          if (video.current) video.current.muted = !video.current.muted;
        }
        if (event.key === "f" || event.key === "F") {
          event.preventDefault();
          fullscreen();
        }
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
        onPlay={() => {
          setPaused(false);
          reveal();
        }}
        onPause={() => {
          setPaused(true);
          saveProgress(true);
        }}
        onVolumeChange={() => {
          setMuted(!!video.current?.muted);
          setVolume(video.current?.volume ?? 1);
        }}
        onDurationChange={() => setDuration(Number.isFinite(video.current?.duration) ? video.current!.duration : 0)}
        onProgress={() => {
          const ranges = video.current?.buffered;
          setBuffered(ranges && ranges.length ? ranges.end(ranges.length - 1) : 0);
        }}
        onError={() => failSource("This source could not play. Refresh servers or try another episode.")}
        onLoadedMetadata={() => {
          applySubtitle();
          try {
            const saved = Number(localStorage.getItem(progressKey));
            if (video.current) video.current.currentTime = saved > 0 && saved < video.current.duration - 5 ? saved : 0;
          } catch {}
        }}
        onTimeUpdate={() => {
          setTime(video.current?.currentTime || 0);
          saveProgress();
        }}
        onEnded={() => {
          setPaused(true);
          saveProgress(true);
          if (onNext && source && performance.now() - resolvedAt.current > endCardDelay * 1000) setEnded(true);
        }}
      >
        {fileTrack && subtitleUrl && !subtitleError && (
          <track
            key={subtitleUrl}
            default
            kind="subtitles"
            src={subtitleUrl}
            srcLang={fileTrack.language}
            label={fileTrack.label}
            data-subtitle-id={fileTrack.id}
            onLoad={applySubtitle}
            onError={() => setSubtitleLoad({ for: fileTrack.id, status: "error", message: "The player could not read this subtitle file. Try another source." })}
          />
        )}
      </video>

      <div className="yoru-player-top yoru-chrome">
        {onClose && (
          <button autoFocus className="yoru-player-close" aria-label="Close player" onClick={onClose}>
            <X size={20} aria-hidden="true" />
            <span>Close</span>
          </button>
        )}
        <div className="yoru-player-now">
          <span className="yoru-player-badge">
            S{season} · E{String(episode).padStart(2, "0")}
          </span>
          <span className="yoru-player-title">
            {seriesName} <span className="yoru-player-episode">{title}</span>
          </span>
        </div>
      </div>

      {subtitleError && !panel && (
        <p className="yoru-player-notice" role="alert">
          Subtitles unavailable. Open Subtitles for details or choose another server in Settings.
        </p>
      )}
      {sourceNotice && (
        <p className="yoru-player-notice" role="status">
          {sourceNotice}
        </p>
      )}

      {(loading || (buffering && !playError)) && !error && !playError && (
        <div className="yoru-player-loading" role="status">
          <span className="yoru-spinner" />
          <span>{loading ? "Finding episode sources…" : "Loading video…"}</span>
        </div>
      )}

      {paused && !buffering && !failed && !panel && source && (
        <button className="yoru-bigplay yoru-chrome" aria-label="Play" onClick={toggle}>
          <Play size={30} fill="currentColor" aria-hidden="true" />
        </button>
      )}

      {failed && (
        <div className="yoru-player-message" role="alert">
          <h3>Unable to play this source</h3>
          <p>{error || playError || emptyMessage || "No playable sources are available for this episode."}</p>
          <div className="yoru-player-message-actions">
            {!!loaded.list.length && <button onClick={() => setPanel("settings")}>Choose server</button>}
            <button onClick={retryAll}>Try again</button>
          </div>
        </div>
      )}

      {ended && !failed && !panel && next && (
        <div className="yoru-endcard" role="dialog" aria-label="Next episode">
          <span className="yoru-endcard-label">Up next</span>
          <h3>{next.title}</h3>
          <div className="yoru-endcard-actions">
            <button
              className="yoru-endcard-play"
              onClick={() => {
                setEnded(false);
                onNext?.();
              }}
            >
              <Play size={18} fill="currentColor" aria-hidden="true" /> Play next · E{next.number}
            </button>
            <button className="yoru-endcard-cancel" onClick={() => setEnded(false)}>
              Cancel
            </button>
          </div>
        </div>
      )}

      {panel && (
        <div className={cx("yoru-player-panel", panel)} aria-label={panel === "settings" ? "Playback settings" : "Subtitles"}>
          <div className="yoru-player-panel-heading">
            <h3>{panel === "settings" ? "Servers" : "Subtitles"}</h3>
            <button className="yoru-player-panel-close" aria-label="Close panel" onClick={() => setPanel(null)}>
              <X size={17} aria-hidden="true" />
            </button>
          </div>
          {panel === "settings" ? (
            <>
              <div className="yoru-option-list" role="radiogroup" aria-label="Playback server">
                {loaded.list.map((item) => (
                  <button
                    key={item.id}
                    role="radio"
                    aria-checked={source?.id === item.id}
                    className={cx("yoru-option", source?.id === item.id && "yoru-is-active")}
                    onClick={() => chooseServer(item.id)}
                  >
                    <span className="yoru-option-check" aria-hidden="true">
                      {source?.id === item.id ? <Check size={16} /> : null}
                    </span>
                    <span className="yoru-option-copy">
                      <span className="yoru-option-title">{item.name}</span>
                      <span className="yoru-option-meta">
                        {item.description || "Auto"} · {sourceType(item)}
                      </span>
                    </span>
                  </button>
                ))}
                {loading ? (
                  <p className="yoru-panel-note yoru-panel-loading" role="status">
                    <span className="yoru-spinner" aria-hidden="true" /> Finding episode sources…
                  </p>
                ) : !loaded.list.length ? (
                  <p className="yoru-panel-note">{emptyMessage || "No servers are available for this episode yet."}</p>
                ) : null}
              </div>
              <button className="yoru-panel-action" onClick={retryAll}>
                <RefreshCw size={15} aria-hidden="true" /> Refresh servers
              </button>
              {!loading && (
                <p className="yoru-panel-note">
                  {loaded.list.length > 1 ? "If a server stalls, the player switches to the next one on its own." : "Choose another episode if this server does not load."}
                </p>
              )}
            </>
          ) : (
            <>
              <div className="yoru-option-list yoru-scroll" role="radiogroup" aria-label="Subtitle language">
                <button role="radio" aria-checked={subtitleId === "off"} className={cx("yoru-option", subtitleId === "off" && "yoru-is-active")} onClick={() => chooseSubtitles("off")}>
                  <span className="yoru-option-check" aria-hidden="true">
                    {subtitleId === "off" ? <Check size={16} /> : null}
                  </span>
                  <span className="yoru-option-copy">
                    <span className="yoru-option-title">Off</span>
                    <span className="yoru-option-meta">No subtitles</span>
                  </span>
                </button>
                {availableSubtitles.map((item) => {
                  const [primary, ...rest] = item.label.split(" · ");
                  return (
                    <button
                      key={item.id}
                      role="radio"
                      aria-checked={subtitleId === item.id}
                      className={cx("yoru-option", subtitleId === item.id && "yoru-is-active")}
                      onClick={() => chooseSubtitles(item.id)}
                    >
                      <span className="yoru-option-check" aria-hidden="true">
                        {subtitleId === item.id ? <Check size={16} /> : null}
                      </span>
                      <span className="yoru-option-copy">
                        <span className="yoru-option-title">{primary}</span>
                        <span className="yoru-option-meta">{rest.length ? rest.join(" · ") : item.language.toUpperCase()}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
              {availableSubtitles.length > 0 && (
                <div className="yoru-delay">
                  <div className="yoru-delay-head">
                    <span>Subtitle delay</span>
                    <b>
                      {subtitleDelay > 0 ? "+" : ""}
                      {subtitleDelay.toFixed(1)} s
                    </b>
                  </div>
                  <input
                    className="yoru-delay-slider"
                    type="range"
                    aria-label="Subtitle delay in seconds"
                    min={-10}
                    max={10}
                    step={0.1}
                    value={subtitleDelay}
                    disabled={subtitleId === "off"}
                    onChange={(event) => setSubtitleDelay(Number(event.target.value))}
                    style={{
                      background: `linear-gradient(to right, rgba(255,255,255,.2) ${((subtitleDelay + 10) / 20) * 100}%, rgba(255,255,255,.16) ${((subtitleDelay + 10) / 20) * 100}%)`,
                    }}
                  />
                  <div className="yoru-delay-steps">
                    <button
                      aria-label="Show subtitles 0.5 seconds earlier"
                      disabled={subtitleDelay <= -10 || subtitleId === "off"}
                      onClick={() => setSubtitleDelay((value) => Math.max(-10, value - 0.5))}
                    >
                      <Minus size={15} aria-hidden="true" />
                      0.5 s
                    </button>
                    <button className="yoru-delay-reset" disabled={subtitleId === "off" || subtitleDelay === 0} onClick={() => setSubtitleDelay(0)}>
                      Reset
                    </button>
                    <button
                      aria-label="Show subtitles 0.5 seconds later"
                      disabled={subtitleDelay >= 10 || subtitleId === "off"}
                      onClick={() => setSubtitleDelay((value) => Math.min(10, value + 0.5))}
                    >
                      0.5 s
                      <Plus size={15} aria-hidden="true" />
                    </button>
                  </div>
                  <p className="yoru-panel-note">Positive values show subtitles later. Timing resets when you change track or server.</p>
                </div>
              )}
              {!availableSubtitles.length && !subtitleLoading && !subtitleError && (
                <p className="yoru-panel-note">No subtitles available for this server.</p>
              )}
              {subtitleLoading && (
                <p className="yoru-panel-note" role="status">
                  Loading subtitles…
                </p>
              )}
              {subtitleError && (
                <div className="yoru-panel-error" role="alert">
                  <p>{subtitleError}</p>
                  <button className="yoru-panel-action" onClick={() => setSubtitleRetry((value) => value + 1)}>
                    <RefreshCw size={15} aria-hidden="true" /> Retry subtitles
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      )}

      <div className="yoru-player-controls yoru-chrome">
        <input
          className="yoru-progress"
          type="range"
          aria-label="Seek video"
          min={0}
          max={duration || 1}
          step={0.1}
          value={Math.min(time, duration || 1)}
          disabled={!duration}
          style={{ background: progressBg }}
          onChange={(event) => seek(Number(event.target.value))}
        />
        <div className="yoru-control-row">
          <div className="yoru-transport">
            <button className="yoru-main" aria-label={paused ? "Play" : "Pause"} disabled={!source} onClick={toggle}>
              {paused ? <Play fill="currentColor" aria-hidden="true" /> : <Pause fill="currentColor" aria-hidden="true" />}
            </button>
            <button className="yoru-skip" aria-label="Rewind 10 seconds" onClick={() => seek(time - 10)}>
              <RotateCcw aria-hidden="true" />
              <span>10</span>
            </button>
            <button className="yoru-skip" aria-label="Forward 10 seconds" onClick={() => seek(time + 10)}>
              <RotateCw aria-hidden="true" />
              <span>10</span>
            </button>
            <div className="yoru-volume">
              <button
                aria-label={muted ? "Unmute" : "Mute"}
                onClick={() => {
                  if (video.current) video.current.muted = !video.current.muted;
                }}
              >
                {muted || volume === 0 ? <VolumeX aria-hidden="true" /> : <Volume2 aria-hidden="true" />}
              </button>
              <input
                className="yoru-volume-range"
                type="range"
                aria-label="Volume"
                min={0}
                max={1}
                step={0.05}
                value={muted ? 0 : volume}
                style={{
                  background: `linear-gradient(to right, rgba(255,255,255,.85) ${(muted ? 0 : volume) * 100}%, rgba(255,255,255,.18) ${(muted ? 0 : volume) * 100}%)`,
                }}
                onChange={(event) => {
                  const element = video.current;
                  if (!element) return;
                  const value = Number(event.target.value);
                  element.volume = value;
                  element.muted = value === 0;
                  reveal();
                }}
              />
            </div>
            <span className="yoru-time">
              {formatTime(time)} <span>/ {formatTime(duration)}</span>
            </span>
          </div>
          <div className="yoru-player-options">
            <button
              aria-label="Subtitles"
              aria-expanded={panel === "subtitles"}
              className={panel === "subtitles" ? "yoru-is-active" : ""}
              onClick={() => setPanel(panel === "subtitles" ? null : "subtitles")}
            >
              <Captions aria-hidden="true" />
            </button>
            <button
              aria-label="Playback settings"
              aria-expanded={panel === "settings"}
              className={panel === "settings" ? "yoru-is-active" : ""}
              onClick={() => setPanel(panel === "settings" ? null : "settings")}
            >
              <Settings aria-hidden="true" />
            </button>
            <button aria-label={isFullscreen ? "Exit fullscreen" : "Toggle fullscreen"} aria-pressed={isFullscreen} onClick={fullscreen}>
              {isFullscreen ? <Minimize aria-hidden="true" /> : <Maximize aria-hidden="true" />}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
