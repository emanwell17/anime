# Deploy Yoru on Pxxl

Import the GitHub repository as a Next.js / Node.js web service, with the repository root as the application directory.

- Node: 22.13+ (Node 24 recommended)
- Install: `npm ci`
- Build: `npm run build`
- Start: `npm start`
- Keep the server running; do not use static-only hosting.

Configure server environment variables in Pxxl before deployment:

- `TMDB_READ_ACCESS_TOKEN`: your TMDB credential
- `STREMIO_ADDON_URL`: your private configured addon manifest URL
- `SUBTITLE_SIGNING_KEY`: a long random secret; retain it across deployments

Never commit `.env.local` or paste credentials into build commands. The server uses Pxxl's `PORT` environment variable (default 3000).

After deploying, test the catalog, one episode, subtitle selection and delay controls. Browser access restrictions from video providers can vary between local and hosted use.

Local development remains `npm run dev`. The original Sites build is available with `npm run build:sites`.
