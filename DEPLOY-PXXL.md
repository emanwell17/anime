# Deploy Yoru on Pxxl

Import the GitHub repository as a Next.js / Node.js web service, with the repository root as the application directory.

- Node: 22.13+ (Node 24 recommended)
- Install: `npm ci`
- Build: `npm run build`
- Start: `npm start`
- Keep the server running; do not use static-only hosting.

Configure server environment variables in Pxxl before deployment:

- `TMDB_READ_ACCESS_TOKEN`: your TMDB credential
- `ANIVEXA_API_BASE_URL`: `https://anivexa-api.pxxl.pro/` (optional; this is the default)
- `SUBTITLE_SIGNING_KEY`: a long random secret; retain it across deployments

The former `STREMIO_ADDON_URL` secret is no longer used and can be removed. The streaming API needs no authentication. TMDB remains the catalog provider. Playback uses season-aware TMDB-to-AniList mappings, then the API's episode and watch endpoints. Unknown or ambiguous episode mappings fail rather than play a different installment.

Optional `ANIVEXA_PROVIDERS` is a comma-separated provider list. The default is `anihq,reanime,anikoto,animedunya,anipm`. DASH, embeds and sources requiring authorization headers are excluded. The player automatically tries untried sources after playback errors or a 20-second stall.

Video is served through `/api/video` on your Pxxl app. Signed, encrypted links expire after six hours. HLS playlists are rewritten so nested playlists, video/audio/subtitle segments, keys and initialization files use the proxy. Referer, Origin, User-Agent and Accept headers from the provider are forwarded; browser cookies and authorization headers are not. MP4 and HLS byte ranges support seeking, and media bytes are streamed with backpressure rather than buffered in full. Provider blocks can still require trying another source.

The proxy reuses `SUBTITLE_SIGNING_KEY`, so no new secret is required. Optionally set a separate `MEDIA_PROXY_SIGNING_KEY`. Video bandwidth now runs through your Pxxl hosting plan; select a service suitable for long streaming responses.

Never commit `.env.local` or paste credentials into build commands. The server uses Pxxl's `PORT` environment variable (default 3000).

After deploying, test the catalog, one episode, subtitle selection and delay controls. Browser access restrictions from video providers can vary between local and hosted use.

Local development remains `npm run dev`. The original Sites build is available with `npm run build:sites`.
