# Yoru anime catalog

Responsive anime discovery, search, local watchlist, and season/episode details.

## Private configuration
Copy `.env.example` to `.env.local` and set `TMDB_READ_ACCESS_TOKEN` to your TMDB API key or the API Read Access Token from your TMDB API settings. Never commit `.env.local`. Hosted deployments need the same variable configured as a runtime secret in Sites.

Without a token the app displays a labeled preview catalog with typographic placeholder posters. Live requests run through `/api/catalog`; the token is never sent to the browser. Anime discovery uses Japanese-language animation as a practical filter, which may omit some anime.

## Development
Install dependencies, then run `npm run dev`. Build with `npm run build`.

## Playback
Episode selection currently displays a connection placeholder. A streaming provider's documentation and identifier mapping are required to implement playback. No playable sources are bundled.

Windows development previews use Node for reliable outbound API connections. Production retains Cloudflare Workers.

