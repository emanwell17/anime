# Yoru anime catalog

Responsive anime discovery, search, local watchlist, and season/episode details.

## Private configuration
Copy `.env.example` to `.env.local` and set `TMDB_READ_ACCESS_TOKEN` to your TMDB API key or the API Read Access Token from your TMDB API settings. Never commit `.env.local`. Hosted deployments need the same variable configured as a server environment variable.

Without a token the app displays a labeled preview catalog with typographic placeholder posters. Live requests run through `/api/catalog`; the token is never sent to the browser. Anime discovery uses Japanese-language animation as a practical filter, which may omit some anime.

## Development
Install dependencies, then run `npm run dev`. Build with `npm run build`.

## Playback
Episode selection loads sources from the configured Stremio addon and opens an HTML video player with HLS support. No media files are bundled.

Windows development previews use Node for reliable outbound API connections. Production uses a Next.js Node.js server. See [Pxxl deployment](DEPLOY-PXXL.md).


## Stremio addon
Set STREMIO_ADDON_URL to your private HTTPS manifest URL in .env.local. Restart development after changing environment values. Episode selection resolves the TMDB series to an IMDb episode ID and requests addon sources server-side. Direct HTTP(S) video and HLS sources can play in the browser; torrents and sources needing custom headers are reported as unavailable. Cross-origin restrictions and codec support depend on the provider and browser. Watch progress is saved locally. Production needs both credentials configured as server environment variables.




Subtitle selection prioritizes IMDb-mapped OpenSubtitles candidates with embedded stream tracks as fallback, loading external files through the same-origin subtitle endpoint. English is selected when available; Off and language preferences are saved locally. Playback and subtitle downloads depend on the provider's browser support and CORS headers.


## Subtitle backend
The app serves provider subtitle files through /api/subtitles as WebVTT and converts SubRip timestamps. Subtitle links are encrypted and expire after two hours. Set SUBTITLE_SIGNING_KEY privately on the server. Default supported CDN domains are pengu.uk, broforgotsave.online, and rundowncdn.top; additional trusted domains can be listed in SUBTITLE_ALLOWED_HOSTS. Video sources remain direct provider URLs. No standalone proxy process is needed.


