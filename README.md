# Yoru anime catalog

Anime discovery, TMDB search, watchlist, season and episode details, and browser playback.

## Local setup

Copy `.env.example` to `.env.local`. Set `TMDB_READ_ACCESS_TOKEN` to your TMDB API key or read access token, and set `SUBTITLE_SIGNING_KEY` to a long random secret. Never commit this file.

Install dependencies with `npm ci`, then run `npm run dev`. Local preview uses port 5173. `npm run build` and `npm start` run the production Next.js app. See [Pxxl deployment](DEPLOY-PXXL.md) for hosting settings.

## Streaming API

Playback uses `https://anivexa-api.pxxl.pro/`, optionally overridden with `ANIVEXA_API_BASE_URL`. No manifest or streaming API key is needed. The old `STREMIO_ADDON_URL` is unused and can be removed from hosting secrets.

The TMDB catalog remains in place. The backend maps the selected TMDB season to an AniList installment using the public Fribb anime-list dataset, then confirms episode numbers against ani.zip mappings. Ambiguous or missing mappings produce an error instead of silently choosing another installment. The API's provider episode IDs are used for watch requests. Provider failures are isolated; playable HLS/MP4 sources have neutral source labels.

Optional `ANIVEXA_PROVIDERS` selects a comma-separated list from the providers documented by the API. Defaults: `anihq,reanime,anikoto,animedunya,anipm`. Video plays through the same-origin `/api/video` proxy, which forwards provider playback headers and rewrites HLS playlists and resource links. MP4 byte ranges and streamed responses support seeking without buffering entire files. DASH, embeds, inactive sources and streams requiring authorization headers are excluded. The player automatically tries untried sources after playback errors or a 20-second stall. Provider blocks and codecs may still prevent some sources from playing. The proxy uses `MEDIA_PROXY_SIGNING_KEY` when configured, otherwise the existing `SUBTITLE_SIGNING_KEY`. Video traffic counts toward your hosting bandwidth.

## Subtitles

IMDb-mapped OpenSubtitles candidates remain the first choice, ranked using available release information. Provider subtitle files and HLS tracks are fallback options. External subtitle files pass through `/api/subtitles`, which validates trusted hosts and converts SRT to WebVTT. Encrypted links expire after two hours. `SUBTITLE_SIGNING_KEY` is required for this endpoint; additional trusted CDN domains can be configured with `SUBTITLE_ALLOWED_HOSTS`.

The player remembers the subtitle language, saves watch progress locally, and supports subtitle timing adjustments from -10 to +10 seconds in 0.5-second steps.
