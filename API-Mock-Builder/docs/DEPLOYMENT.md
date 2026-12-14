# Deployment

API Mock Builder is a static single-page application. Deployment means serving
the contents of `dist/` over HTTPS, with `sw.js` reachable at the app base so the
Service Worker can register and control the page.

## Build

```bash
cd API-Mock-Builder
npm ci
npm run build
```

Output:

```text
dist/
├── index.html
├── assets/
│   ├── index-<hash>.js
│   └── index-<hash>.css
├── favicon.svg
├── manifest.webmanifest
├── sw.js
├── icons/
│   ├── app-icon.svg
│   ├── icon-192.png
│   └── icon-512.png
└── images/
    └── og-banner.png
```

Preview locally:

```bash
npm run preview -- --port 4173
```

## Hosting requirements

| Requirement | Why |
| --- | --- |
| HTTPS (or `localhost`) | Service Workers are restricted to secure contexts. |
| `sw.js` served as JavaScript | Must not be HTML-rewritten or have a wrong MIME type. |
| `sw.js` at the app base | Scope is limited to the worker's directory and below. |
| SPA fallback to `index.html` | Deep links and unknown paths render the app. |
| No caching of `sw.js` | Avoids a stale interceptor; assets are hashed and safe to cache. |
| Static hosting only | No Node runtime is needed. |

### Important: SPA rewrites and `sw.js`

A catch-all rewrite such as `/* → /index.html 200` can also catch `/sw.js`.
When that happens, the browser receives HTML where it expects JavaScript,
registration fails, and the interceptor pill stays offline.

Exclude `sw.js`, `manifest.webmanifest`, `assets/*`, `icons/*`, and `images/*`
from rewrites. Most hosts do this automatically when the files exist, but Vercel
and Netlify rewrites are easy to misconfigure.

## Base paths (sub-directory deployments)

Vite's `base` controls asset URLs. The app derives the worker URL and scope from
`import.meta.env.BASE_URL`:

```ts
const base = import.meta.env.BASE_URL || '/'
const swUrl = import.meta.env.VITE_SW_URL || `${base}sw.js`
await navigator.serviceWorker.register(swUrl, { scope: base })
```

Manifest and HTML asset links are relative (`./icons/...`), so they also follow
the base.

### GitHub Pages project site

For `https://ritthik7877.github.io/Drag_and_dropAPI_mockbuilder/`:

```ts
// vite.config.ts
export default defineConfig({
  base: '/Drag_and_dropAPI_mockbuilder/',
  plugins: [react(), tailwindcss()],
})
```

```bash
npm run build
npx gh-pages -d dist
```

The worker is deployed to
`/Drag_and_dropAPI_mockbuilder/sw.js` and registers with the matching scope.
Requests to `/Drag_and_dropAPI_mockbuilder/api/users` are intercepted; requests
outside that scope are not.

> The repository root is a landing page. If you publish this app with GitHub
> Pages, publish `dist/` (not the repository root) so `index.html` sits at the
> base path.

### Root-domain deployment

Leave `base` at the default `/`. The worker registers at `/sw.js` with scope
`/` and controls the whole origin. Use a dedicated origin when other apps share
it, because any matching path can be intercepted.

## Platform recipes

### Netlify

`netlify.toml`:

```toml
[build]
  base = "API-Mock-Builder"
  command = "npm run build"
  publish = "dist"

[[headers]]
  for = "/sw.js"
  [headers.values]
    Cache-Control = "no-cache"

[[headers]]
  for = "/manifest.webmanifest"
  [headers.values]
    Content-Type = "application/manifest+json"

[[redirects]]
  from = "/*"
  to = "/index.html"
  status = 200
```

The static file takes precedence over the redirect, so `/sw.js` is served
normally.

### Vercel

`vercel.json` (project root set to `API-Mock-Builder`):

```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "rewrites": [{ "source": "/((?!sw\\.js|manifest\\.webmanifest|assets/|icons/|images/).*)", "destination": "/index.html" }],
  "headers": [
    {
      "source": "/sw.js",
      "headers": [{ "key": "Cache-Control", "value": "no-cache" }]
    }
  ]
}
```

### Cloudflare Pages

- Build command: `npm run build`
- Output directory: `dist`
- Root directory: `API-Mock-Builder`
- Add a `_headers` file:

```text
/sw.js
  Cache-Control: no-cache
```

### GitHub Actions → Pages

```yaml
name: Deploy

on:
  push:
    branches: [main]

permissions:
  contents: read
  pages: write
  id-token: write

jobs:
  build:
    runs-on: ubuntu-latest
    defaults:
      run:
        working-directory: API-Mock-Builder
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm
          cache-dependency-path: API-Mock-Builder/package-lock.json
      - run: npm ci
      - run: npm run build
        env:
          VITE_SW_URL: /Drag_and_dropAPI_mockbuilder/sw.js
      - uses: actions/upload-pages-artifact@v3
        with:
          path: API-Mock-Builder/dist

  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
    steps:
      - uses: actions/deploy-pages@v4
```

Set `base` in `vite.config.ts` for this target, or pass `--base` to the build.

## Docker (static)

```dockerfile
FROM node:22-alpine AS build
WORKDIR /app
COPY API-Mock-Builder/package*.json ./
RUN npm ci
COPY API-Mock-Builder/ ./
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
```

```nginx
server {
  listen 80;
  root /usr/share/nginx/html;
  index index.html;

  location = /sw.js {
    add_header Cache-Control "no-cache";
    types { } default_type application/javascript;
  }

  location / {
    try_files $uri $uri/ /index.html;
  }
}
```

The `location = /sw.js` block takes precedence over the SPA fallback.

## Caching

| Asset | Header |
| --- | --- |
| `index.html` | `Cache-Control: no-cache` |
| `assets/index-<hash>.*` | `Cache-Control: public, max-age=31536000, immutable` |
| `sw.js` | `Cache-Control: no-cache` |
| `manifest.webmanifest` | `Content-Type: application/manifest+json`, short cache |
| `icons/*`, `images/*` | Long cache; filenames are stable, so version them if they change |

The app does not precache assets. The worker only intercepts mock routes; it
does not implement offline mode.

## Security headers

```text
Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; worker-src 'self'; frame-ancestors 'none'
X-Content-Type-Options: nosniff
Referrer-Policy: strict-origin-when-cross-origin
Permissions-Policy: camera=(), microphone=(), geolocation=()
```

See [Security](./SECURITY.md) for the reasoning behind each directive.

## Post-deploy verification

1. Open the deployed URL.
2. The top bar shows **Interceptor live**.
3. DevTools → Application → Service Workers shows `sw.js` **activated and
   running** with the expected scope.
4. Run in the console:

   ```js
   await fetch('/api/users').then((r) => r.json())
   ```

   The default workspace answers with `{ "message": "Hello from API Mock
   Builder" }` after seeding.
5. DevTools → Network: the response is `(ServiceWorker)`, status 200,
   `X-Mock-Endpoint: Users`.
6. Reload: endpoints persist (IndexedDB), sidebar order is stable.
7. Export JSON, OpenAPI, and Express; confirm downloads are non-empty.
8. Import the JSON back; confirm the workspace is restored.

If step 2 fails, see [Troubleshooting](./TROUBLESHOOTING.md).

## Rollback

Static deployments are atomic on most hosts. To roll back:

1. Redeploy the previous `dist/` artifact or revert the commit.
2. Bump `sw.js` or add a comment to force a byte change; browsers only update a
   worker when the script changes.
3. Users with an old worker may need one reload after the new one calls
   `skipWaiting`.

## What not to deploy

- `node_modules/`, `tests/`, `scripts/`, `docs/`, `assets/screenshots/` are not
  needed at runtime. Only `dist/` is.
- Do not deploy repository source with `.env.local` files.
- Do not expose the exported Express server publicly; it has no auth.

## Related documents

- [Security](./SECURITY.md)
- [Service Worker](./SERVICE_WORKER.md)
- [Troubleshooting](./TROUBLESHOOTING.md)
- [Testing](./TESTING.md)
