<div align="center">

<img src="API-Mock-Builder/assets/banners/hero-banner.svg" alt="API Mock Builder — anime-inspired visual API development studio banner" width="100%" />

# API Mock Builder

### Design mock APIs visually. Intercept real requests. Ship without waiting.

**A frontend-only API workbench: drag JSON fields, generate realistic data with Faker,
serve same-origin routes from a Service Worker, test them in-app, and export OpenAPI or Express.**

[![MIT License](https://img.shields.io/badge/license-MIT-34d399?style=flat-square)](LICENSE)
[![React](https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=white)](API-Mock-Builder/package.json)
[![TypeScript](https://img.shields.io/badge/TypeScript-7-3178c6?style=flat-square&logo=typescript&logoColor=white)](API-Mock-Builder/package.json)
[![Vite](https://img.shields.io/badge/Vite-8-646cff?style=flat-square&logo=vite&logoColor=white)](API-Mock-Builder/package.json)
[![Tests](https://img.shields.io/badge/tests-70%20passing-34d399?style=flat-square)](API-Mock-Builder/docs/TESTING.md)
[![Docs](https://img.shields.io/badge/docs-19%20guides-38bdf8?style=flat-square)](API-Mock-Builder/docs/README.md)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-a78bfa?style=flat-square)](API-Mock-Builder/CONTRIBUTING.md)

[**Quick start**](#quick-start) · [**Features**](#features) · [**Screenshots**](#screenshots) · [**Architecture**](#architecture) · [**Documentation**](#documentation) · [**Author**](#author)

</div>

---

## The idea

Every frontend team has hit the same wall: the screen is designed, the state is
modelled, the fetch calls are written — and the API is not ready.

Static fixture files cannot express nested arrays, random values, path
parameters, delays, or error states. Hosted mock services add accounts, latency,
and someone else's uptime to your critical path. Spinning up a dev server for
every shape is ceremony you do not want.

**API Mock Builder makes a mock API a visual, disposable object.** Describe the
route, drag the response shape, call a real URL on your own origin, then export
the contract when the real API lands.

```http
GET /api/users/42  →  200 OK · application/json · 240 ms
```

No backend. No sign-up. No telemetry. Just a Service Worker, a JSON tree, and a
browser.

<div align="center">
  <img src="API-Mock-Builder/assets/screenshots/workspace-dark.png" alt="API Mock Builder workspace: endpoints, field palette, drag-and-drop response tree, live JSON preview, request tester, and request log" width="100%" />
  <sub><em>The workspace: endpoints, palette, response tree, live JSON, tester, and logs — all in one view.</em></sub>
</div>

---

## What makes it different

| | |
| --- | --- |
| **Visual, not textual** | Drag 11 field types into a recursive tree. Nest objects, repeat arrays, reorder siblings, edit inline. |
| **Real URLs, real status** | A Service Worker answers `fetch` with your status code, delay, and JSON. App code uses normal paths — no mocks in the component layer. |
| **Dynamic responses** | `/api/users/:id` plus `{{id}}` interpolation at any depth, including array items. |
| **Realistic data** | Faker names, emails, UUIDs, dates, numbers, booleans, and images; fixed values where you need determinism. |
| **Local by default** | Endpoints live in IndexedDB. Theme in `localStorage`. Nothing is uploaded. |
| **Inspectable** | Preview the JSON, copy it, re-roll random values, send a request, read the status, headers, body, and duration. |
| **Portable** | Export the workspace JSON, an OpenAPI 3.0.3 document, or a standalone Express server. |
| **Proven** | 70 tests, including the shipping Service Worker evaluated in a VM. |
| **Documented like a product** | 19 guides, Mermaid diagrams, real screenshots, brand assets, changelog, security policy. |

---

## Features

### Response designer

- 11 field types: string, number, boolean, null, date, email, name, UUID, image,
  object, array.
- **Fixed** or **Random** mode per primitive field.
- Nested objects and arrays of primitives, arrays of objects, or arrays of
  arrays.
- Repeat count clamped to 1–50.
- Drag from the palette or double-click to append.
- Keyboard-accessible drag handles (space to lift, arrows to move).

### Mock server behaviour

- `GET`, `POST`, `PUT`, `DELETE`.
- Status codes from 100–599; 204/205/304 correctly omit the body.
- Configurable artificial delay, capped at 30 seconds in the worker.
- Static routes win over `:param` routes by specificity.
- `{{param}}` interpolation in strings, nested objects, and arrays.
- Same-origin only; everything else passes through.
- Response headers identify mocks in DevTools (`X-Mock-Endpoint`, `X-Mock-Delay`).

### Workspace

- Create, select, duplicate, and delete endpoints.
- Sidebar order survives reloads.
- Last 50 requests logged in-app.
- Theme persists across reloads.
- First visit seeds a working `GET /api/users` endpoint.
- Templates: Users, Products, Blog Posts, Todos.

### Testing & exports

- Built-in request tester with pretty-printed JSON and headers.
- `Ctrl+Enter` sends the selected endpoint.
- `mock-api.json` backup and validated import.
- `openapi.yaml` with merged path items, operation IDs, examples, and delay
  metadata.
- `server.js` Express replica with status codes, delays, and a JSON 404.

---

## Screenshots

<div align="center">

| Dark workspace | Light workspace |
| --- | --- |
| <img src="API-Mock-Builder/assets/screenshots/workspace-dark.png" alt="Dark theme workspace" width="100%" /> | <img src="API-Mock-Builder/assets/screenshots/workspace-light.png" alt="Light theme workspace" width="100%" /> |

| Live JSON preview | Request tester |
| --- | --- |
| <img src="API-Mock-Builder/assets/screenshots/json-preview-dark.png" alt="Live JSON preview with generated data" width="100%" /> | <img src="API-Mock-Builder/assets/screenshots/request-tester.png" alt="Request tester showing status, timing, headers, and body" width="100%" /> |

<img src="API-Mock-Builder/assets/screenshots/workspace-mobile.png" alt="API Mock Builder on a narrow viewport" width="320" />

<sub>Real captures of the production build, generated with <code>npm run screenshots</code>.</sub>

</div>

---

## Quick start

**Requirements:** Node.js 20.19+ and npm 10+.

```bash
git clone https://github.com/ritthik7877/Drag_and_dropAPI_mockbuilder.git
cd Drag_and_dropAPI_mockbuilder/API-Mock-Builder
npm install
npm run dev
```

Open **http://localhost:5173** and try the seeded endpoint:

```js
// DevTools console, same origin
await fetch('/api/users').then((response) => response.json())
```

```json
{ "message": "Hello from API Mock Builder" }
```

### Build and preview

```bash
npm run build
npm run preview
```

### Verify the repository

```bash
npm test          # 70 tests
npm run lint
npm run typecheck
npm run build
npm run verify    # structure, metadata, docs links
```

> **Windows note:** if PowerShell blocks `npm.ps1`, use `npm.cmd run <script>`.

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Browser tab — same origin"]
    UI["React 19 UI<br/>palette · canvas · preview · tester"]
    Store["Zustand store<br/>endpoints · active · logs"]
    IDB[("IndexedDB<br/>api-mock-builder")]
    Gen["generateJson()<br/>Faker + field tree"]
    Bridge["swBridge<br/>register · sync · fetch"]
    UI --> Store
    UI --> Gen
    Store --> IDB
    Store --> Bridge
    Gen --> Bridge
    Bridge -- "SYNC_ENDPOINTS" --> SW["Service Worker<br/>public/sw.js"]
    UI -- "fetch()" --> SW
    SW -- "matched JSON" --> UI
  end
  SW -. "unmatched / cross-origin" .-> Net[("Network")]
  Export["Exports<br/>JSON · OpenAPI · Express"] --> Store
```

The page is the source of truth. It generates each response body once per sync
and posts the enabled endpoints to the worker. The worker matches the method and
path, prefers static routes, applies the delay, interpolates parameters, and
returns JSON. It never reads storage and never touches cross-origin traffic.

Deep dives: [System architecture](API-Mock-Builder/docs/SYSTEM_ARCHITECTURE.md) ·
[Service Worker](API-Mock-Builder/docs/SERVICE_WORKER.md) ·
[Data flow](API-Mock-Builder/docs/TECHNICAL_ARCHITECTURE.md).

---

## Tech stack

| Layer | Technology |
| --- | --- |
| UI | React 19, TypeScript 7 |
| Build | Vite 8, `@vitejs/plugin-react` |
| State | Zustand 5 |
| Drag & drop | dnd-kit core / sortable / utilities |
| Fake data | Faker 10 |
| Styling | CSS custom properties, Tailwind Vite plugin |
| Icons | Lucide React |
| Storage | IndexedDB, `localStorage` |
| Interception | Service Worker (native) |
| Tests | Vitest 5, Testing Library, jsdom, fake-indexeddb |
| Lint | oxlint |

No router. No UI kit. No backend runtime. The dependency set is deliberately
small and locked.

---

## Repository layout

```text
Drag_and_dropAPI_mockbuilder/
├── README.md                 ← this landing page
├── LICENSE                   ← MIT
├── .gitignore
└── API-Mock-Builder/         ← the complete application
    ├── README.md             ← developer handbook
    ├── src/                  ← React app, store, libs
    ├── public/               ← sw.js, manifest, icons, images
    ├── tests/                ← 5 suites, 70 tests
    ├── docs/                 ← 19 technical documents
    ├── assets/               ← banners, branding, diagrams, screenshots
    ├── scripts/              ← screenshots + structure verification
    ├── package.json
    └── LICENSE
```

The application is intentionally nested. The repository root stays a showcase;
the app builds and deploys from `API-Mock-Builder/`.

---

## Documentation

<div align="center">

[![Documentation](https://img.shields.io/badge/read-the%20handbook-38bdf8?style=for-the-badge&logo=readthedocs&logoColor=white)](API-Mock-Builder/README.md)
[![Docs index](https://img.shields.io/badge/browse-19%20guides-a78bfa?style=for-the-badge)](API-Mock-Builder/docs/README.md)

</div>

| Start here | Go deeper | Ship it |
| --- | --- | --- |
| [Project overview](API-Mock-Builder/docs/PROJECT_OVERVIEW.md) | [JSON generation](API-Mock-Builder/docs/JSON_GENERATION.md) | [OpenAPI export](API-Mock-Builder/docs/OPENAPI_INTEGRATION.md) |
| [Developer handbook](API-Mock-Builder/README.md) | [Service Worker](API-Mock-Builder/docs/SERVICE_WORKER.md) | [Express export](API-Mock-Builder/docs/EXPRESS_EXPORT.md) |
| [System architecture](API-Mock-Builder/docs/SYSTEM_ARCHITECTURE.md) | [Drag and drop](API-Mock-Builder/docs/DRAG_AND_DROP.md) | [Deployment](API-Mock-Builder/docs/DEPLOYMENT.md) |
| [Technical architecture](API-Mock-Builder/docs/TECHNICAL_ARCHITECTURE.md) | [State management](API-Mock-Builder/docs/STATE_MANAGEMENT.md) | [Security](API-Mock-Builder/docs/SECURITY.md) |
| [API mocking](API-Mock-Builder/docs/API_MOCKING.md) | [Database design](API-Mock-Builder/docs/DATABASE_DESIGN.md) | [Testing](API-Mock-Builder/docs/TESTING.md) |
| [Import/export](API-Mock-Builder/docs/IMPORT_EXPORT.md) | [Data persistence](API-Mock-Builder/docs/DATA_PERSISTENCE.md) | [Troubleshooting](API-Mock-Builder/docs/TROUBLESHOOTING.md) |

---

## Design language

The visual identity is original and built for this project:

- **Palette** — midnight and navy surfaces, electric blue and cyan highlights,
  violet and purple accents, slate text, pearl and silver details.
- **Inspired, not derivative** — the banner features an original anime-inspired
  developer with a holographic visor and headset. No copyrighted characters,
  logos, or artwork are used.
- **Assets** — hand-authored SVG banners, app icon, branding logo, Mermaid
  diagrams, and real PNG screenshots rendered from the running build.

<div align="center">
  <img src="API-Mock-Builder/assets/banners/og-banner.svg" alt="API Mock Builder social preview banner" width="80%" />
</div>

---

## Deployment

The build is static and host-agnostic:

```bash
cd API-Mock-Builder
npm ci
npm run build
# serve dist/ over HTTPS
```

- Keep `sw.js` at the app base and exclude it from SPA rewrites.
- Set Vite `base` when deploying under a sub-path; the worker scope follows it.
- Long-cache hashed assets; never cache `sw.js`.

Recipes for GitHub Pages, Netlify, Vercel, Cloudflare Pages, Nginx, and Docker
are in the [deployment guide](API-Mock-Builder/docs/DEPLOYMENT.md).

---

## Project status

**v1.0.0** — stable, documented, and tested.

| Area | Status |
| --- | --- |
| Visual response design | ✅ |
| Faker generation | ✅ |
| Service Worker interception | ✅ |
| Dynamic path parameters | ✅ |
| IndexedDB persistence | ✅ |
| Request tester + logs | ✅ |
| JSON / OpenAPI / Express export | ✅ |
| Import with validation | ✅ |
| Test suite | ✅ 70 tests |
| Docs + diagrams + screenshots | ✅ |
| OpenAPI import | 📋 planned |
| Custom response headers | 📋 planned |
| Request-body-aware handlers | 📋 planned |

See [CHANGELOG.md](API-Mock-Builder/CHANGELOG.md) for the full history and
[CONTRIBUTING.md](API-Mock-Builder/CONTRIBUTING.md) for how to help.

---

## Author

<div align="center">

**Ritthik R B**

[![GitHub](https://img.shields.io/badge/GitHub-ritthik7877-181717?style=for-the-badge&logo=github)](https://github.com/ritthik7877)
[![Repository](https://img.shields.io/badge/Repository-Drag__and__dropAPI__mockbuilder-38bdf8?style=for-the-badge&logo=github)](https://github.com/ritthik7877/Drag_and_dropAPI_mockbuilder)

<sub>Designed and built as a complete portfolio project: product, engineering, tests, documentation, and visual identity.</sub>

</div>

---

## License

MIT © 2026 [Ritthik R B](https://github.com/ritthik7877). See [LICENSE](LICENSE).

<div align="center">
  <sub>If this saves you a backend dependency, consider starring the repository.</sub>
</div>
