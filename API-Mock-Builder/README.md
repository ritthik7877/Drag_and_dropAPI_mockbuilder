# API Mock Builder

<p align="center">
  <img src="assets/banners/handbook-banner.svg" alt="API Mock Builder — Inside the Mock Engine" width="100%" />
</p>

<p align="center">
  <strong>A frontend-only visual studio for designing, intercepting, testing, and exporting mock APIs.</strong><br/>
  Drag JSON fields. Generate realistic data. Serve real URLs from your own origin.
</p>

<p align="center">
  <a href="https://github.com/ritthik7877/Drag_and_dropAPI_mockbuilder/stargazers"><img src="https://img.shields.io/github/stars/ritthik7877/Drag_and_dropAPI_mockbuilder?style=flat-square&color=38bdf8" alt="Stars" /></a>
  <a href="https://github.com/ritthik7877/Drag_and_dropAPI_mockbuilder/network/members"><img src="https://img.shields.io/github/forks/ritthik7877/Drag_and_dropAPI_mockbuilder?style=flat-square&color=a78bfa" alt="Forks" /></a>
  <a href="https://github.com/ritthik7877/Drag_and_dropAPI_mockbuilder/issues"><img src="https://img.shields.io/github/issues/ritthik7877/Drag_and_dropAPI_mockbuilder?style=flat-square&color=22d3ee" alt="Issues" /></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-34d399?style=flat-square" alt="MIT License" /></a>
  <img src="https://img.shields.io/badge/React-19-61dafb?style=flat-square&logo=react&logoColor=white" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript-7-3178c6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript 7" />
  <img src="https://img.shields.io/badge/Vite-8-646cff?style=flat-square&logo=vite&logoColor=white" alt="Vite 8" />
  <img src="https://img.shields.io/badge/tests-70%20passing-34d399?style=flat-square" alt="70 tests passing" />
  <img src="https://img.shields.io/badge/PRs-welcome-a78bfa?style=flat-square" alt="PRs welcome" />
</p>

---

## Why this exists

Frontend work should not wait for a backend. API Mock Builder turns a mock
contract into a visual object: describe a route, drag the response shape, and
call a real same-origin URL from your application. No server process, no account,
no upload.

```text
GET /api/users  →  200 OK · application/json · 240 ms
```

The interceptor is a Service Worker. It answers matching `fetch` calls inside
your browser, leaves every other request untouched, and disappears when you
disable the endpoint or unregister the worker.

> **Repository note:** this handbook lives inside `API-Mock-Builder/`. The
> repository root is a landing page. Nothing here is deployed at the root.

<p align="center">
  <img src="assets/screenshots/workspace-dark.png" alt="API Mock Builder dark workspace: endpoint list, field palette, drag-and-drop canvas, JSON preview, request tester, and logs" width="100%" />
</p>

---

## Table of contents

- [Highlights](#highlights)
- [Quick start](#quick-start)
- [How it works](#how-it-works)
- [The workspace](#the-workspace)
- [Designing a response](#designing-a-response)
- [Interception](#interception)
- [Templates](#templates)
- [Exports](#exports)
- [Tech stack](#tech-stack)
- [Project structure](#project-structure)
- [Scripts](#scripts)
- [Testing](#testing)
- [Documentation](#documentation)
- [Deployment](#deployment)
- [Configuration](#configuration)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)

---

## Highlights

| Capability | Detail |
| --- | --- |
| **Visual response design** | Drag 11 field types into a recursive JSON tree. Nest objects, collect arrays, reorder siblings. |
| **Realistic data** | Faker-backed random names, emails, UUIDs, dates, numbers, booleans, and image URLs. |
| **Real HTTP behaviour** | A Service Worker answers `fetch` on your origin with the configured status, delay, and headers. |
| **Dynamic routes** | `GET /api/users/:id` with `{{id}}` interpolation at any depth of the response. |
| **Live tester** | Send a request, inspect status, duration, headers, and pretty-printed JSON; keep the last 50 calls. |
| **Local-first** | Endpoints persist in IndexedDB. Theme persists in `localStorage`. Nothing leaves the browser. |
| **Portable contracts** | Export `mock-api.json`, `openapi.yaml`, or a standalone Express `server.js`. |
| **Tested** | 70 Vitest tests, including the real `sw.js` evaluated in a VM. |
| **Deployable anywhere** | Static build; works on GitHub Pages, Netlify, Vercel, Cloudflare Pages, or any HTTPS host. |
| **Documented** | 19 technical documents, Mermaid diagrams, and real screenshots. |

---

## Quick start

**Requirements:** Node.js 20.19+ and npm 10+. A Chromium browser is recommended.

```bash
git clone https://github.com/ritthik7877/Drag_and_dropAPI_mockbuilder.git
cd Drag_and_dropAPI_mockbuilder/API-Mock-Builder
npm install
npm run dev
```

Open <http://localhost:5173>. The default workspace contains one endpoint:

```http
GET /api/users → 200
{ "message": "Hello from API Mock Builder" }
```

Call it from the DevTools console:

```js
await fetch('/api/users').then((response) => response.json())
```

```json
{ "message": "Hello from API Mock Builder" }
```

### First five minutes

1. Drag `array` from the **Field palette** onto the canvas.
2. Name it `users`, set **Repeat** to `4`.
3. Click **Add child** on the array four times: `id`, `name`, `email`, `active`.
4. Set `id` to type `uuid`, `name` to `name`, `email` to `email`; switch each to
   **Random**.
5. Watch the JSON preview update, then click **Send** in the tester.

<p align="center">
  <img src="assets/screenshots/json-preview-dark.png" alt="Live JSON preview with generated values" width="80%" />
</p>

---

## How it works

```mermaid
flowchart LR
  subgraph Tab["Browser tab — same origin"]
    UI["React UI"] --> Store["Zustand store"]
    Store --> DB[("IndexedDB")]
    Store --> Gen["generateJson()"]
    Gen --> Preview["JSON preview"]
    Gen --> Bridge["swBridge"]
    Bridge -- "postMessage(SYNC_ENDPOINTS)" --> SW["Service Worker /sw.js"]
    Tester["Request tester"] -- "fetch()" --> SW
    SW -- "matched JSON" --> Tester
  end
  SW -. "passthrough" .-> Net[("Network")]
```

The page generates each response body **once per sync** and posts the enabled
endpoint registry to the worker. The worker matches method + path, prefers
static routes over parameterised ones, applies the delay, interpolates
`{{param}}` tokens, and returns a `Response`. Unmatched and cross-origin
requests go to the network untouched.

Full detail: [System architecture](docs/SYSTEM_ARCHITECTURE.md) ·
[Service Worker](docs/SERVICE_WORKER.md) · [State management](docs/STATE_MANAGEMENT.md).

---

## The workspace

| Region | What you do there |
| --- | --- |
| **Top bar** | Apply a template, export/import, toggle theme, request persistent storage. The pill shows the interceptor status. |
| **Endpoint form** | Name, method, path, status code, delay, enabled flag. |
| **Endpoints** | Create, select, duplicate, and delete endpoints; drag order is preserved. |
| **Field palette** | Drag a type to the canvas, or double-click to append at the root. |
| **Canvas** | The response tree. Edit keys and fixed values inline; nest and reorder. |
| **JSON preview** | Live generated response, copy button, and regenerate-random button. |
| **Tester** | Sends a real request to the selected endpoint; shows status, timing, headers, body. |
| **Request log** | The last 50 tester calls, newest first. |

<p align="center">
  <img src="assets/screenshots/workspace-light.png" alt="API Mock Builder light theme" width="100%" />
</p>

<details>
<summary><strong>Light and mobile views</strong></summary>

<p align="center">
  <img src="assets/screenshots/workspace-mobile.png" alt="API Mock Builder on a narrow viewport" width="360" />
</p>

</details>

---

## Designing a response

### Field types

| Type | Fixed example | Random mode |
| --- | --- | --- |
| `string` | `"hello"` | `faker.lorem.word()` |
| `number` | `42` | integer `0–1000` |
| `boolean` | `true` | random boolean |
| `null` | `null` | `null` |
| `date` | `"2026-01-01"` | ISO date in the past |
| `email` | `"dev@example.com"` | `faker.internet.email()` |
| `name` | `"Ritthik R B"` | `faker.person.fullName()` |
| `uuid` | `"…"` | `faker.string.uuid()` |
| `image` | a URL | `faker.image.url()` |
| `object` | `{…}` | structural |
| `array` | `[…]` | structural |

### Nesting and arrays

```text
array users (repeat 4)
├── uuid id (random)
├── name name (random)
├── email email (random)
├── boolean active (random)
└── object address
    ├── string city = "Bengaluru"
    └── number zip = 560001
```

```json
{
  "users": [
    {
      "id": "2c1f…",
      "name": "Aarav Sharma",
      "email": "aarav@example.com",
      "active": true,
      "address": { "city": "Bengaluru", "zip": 560001 }
    }
  ]
}
```

- **One child** → array of that child's values.
- **Multiple children** → array of objects, one property per child.
- **No children** → array of random words.
- Repeat count is clamped to **1–50**.

### Dynamic paths

```http
GET /api/users/:id
```

Keep a field fixed to `{{id}}`:

```json
{ "id": "{{id}}", "profile": { "owner": "{{id}}" }, "links": ["/api/users/{{id}}/posts"] }
```

```js
await fetch('/api/users/42').then((response) => response.json())
// { "id": "42", "profile": { "owner": "42" }, "links": ["/api/users/42/posts"] }
```

Tokens are resolved by the worker, not the page, so one endpoint serves every
parameter value. See [JSON generation](docs/JSON_GENERATION.md) and
[API mocking](docs/API_MOCKING.md).

---

## Interception

| Header | Value |
| --- | --- |
| `Content-Type` | `application/json; charset=utf-8` |
| `Cache-Control` | `no-store` |
| `X-Mock-Endpoint` | The endpoint name |
| `X-Mock-Delay` | The applied delay in milliseconds |

```mermaid
sequenceDiagram
  participant App as Your app
  participant SW as Service Worker
  participant Net as Network

  App->>SW: fetch('/api/users/42')
  SW->>SW: same-origin? method? path?
  alt match
    SW->>SW: await delay
    SW->>SW: interpolate {{id}}
    SW-->>App: 200 application/json
  else no match
    SW->>Net: passthrough
    Net-->>App: real response
  end
```

Only enabled endpoints are synced. Disabling every endpoint effectively stops
interception. The worker is registered at the app base with a matching scope,
so the same build works at `/` and `/repo/`.

<p align="center">
  <img src="assets/screenshots/request-tester.png" alt="Request tester sending a GET to the mock endpoint and showing status, timing, headers, and JSON" width="100%" />
</p>

---

## Templates

The **Templates** menu appends a ready-made endpoint. Each is an array with a
short delay; add children to shape it.

| Template | Route | Delay |
| --- | --- | --- |
| Users | `GET /api/users` | 250 ms |
| Products | `GET /api/products` | 300 ms |
| Blog Posts | `GET /api/posts` | 200 ms |
| Todos | `GET /api/todos` | 150 ms |

Templates append rather than replace, so you can build a multi-route workspace
quickly.

---

## Exports

| Export | File | Use it for |
| --- | --- | --- |
| JSON | `mock-api.json` | Backup, review, re-import, commit as a fixture. |
| OpenAPI | `openapi.yaml` | OpenAPI 3.0.3 contract, merged per path, with examples and `x-mock-delay-ms`. |
| Express | `server.js` | A standalone Express replica for teammates or CI. |

```bash
# Run the exported Express server
npm install express
node server.js
# → Mock server running on http://localhost:3000
```

Details: [Import/export](docs/IMPORT_EXPORT.md) ·
[OpenAPI](docs/OPENAPI_INTEGRATION.md) · [Express](docs/EXPRESS_EXPORT.md).

---

## Tech stack

| Layer | Choice |
| --- | --- |
| UI | React 19 + TypeScript 7 |
| Build | Vite 8 + `@vitejs/plugin-react` |
| Styling | Hand-written CSS variables, Tailwind Vite plugin |
| State | Zustand 5 |
| Drag & drop | dnd-kit core / sortable / utilities |
| Fake data | Faker 10 |
| Icons | Lucide React |
| Persistence | IndexedDB (native) |
| Interception | Service Worker (native) |
| Tests | Vitest 5, Testing Library, jsdom, fake-indexeddb |
| Lint | oxlint |

---

## Project structure

```text
API-Mock-Builder/
├── public/
│   ├── sw.js                     # interception runtime
│   ├── manifest.webmanifest
│   ├── favicon.svg
│   ├── icons/                    # SVG + generated PNG icons
│   └── images/                   # generated social preview
├── src/
│   ├── App.tsx                   # shell, theme, templates, worker sync
│   ├── main.tsx
│   ├── types.ts                  # domain types + FIELD_TYPES
│   ├── components/
│   │   ├── Canvas.tsx            # DndContext + sortable tree
│   │   ├── FieldNode.tsx         # recursive field row
│   │   ├── Palette.tsx           # draggable field types
│   │   ├── EndpointForm.tsx
│   │   ├── EndpointList.tsx
│   │   ├── JsonPreview.tsx
│   │   ├── TesterPanel.tsx
│   │   └── ExportMenu.tsx
│   ├── lib/
│   │   ├── generateJson.ts
│   │   ├── db.ts
│   │   ├── swBridge.ts
│   │   └── exporters.ts
│   ├── store/mockStore.ts
│   └── index.css
├── tests/
│   ├── components/  integration/  json-generation/
│   ├── persistence/ service-worker/
│   └── setup.ts
├── scripts/
│   ├── capture-screenshots.mjs
│   └── verify-project.mjs
├── docs/                         # 19 technical documents
├── assets/
│   ├── banners/  branding/  diagrams/  images/  screenshots/
├── index.html
├── vite.config.ts
├── vitest.config.ts
├── package.json
├── LICENSE
├── CHANGELOG.md
├── CONTRIBUTING.md
├── SECURITY.md
└── .env.example
```

---

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite at `http://localhost:5173`. |
| `npm run build` | Type-check (`tsc -b`) and build `dist/`. |
| `npm run preview` | Serve the production build. |
| `npm run lint` | Run oxlint. |
| `npm run typecheck` | Type-check without emitting. |
| `npm test` | Run all 70 Vitest tests. |
| `npm run test:watch` | Watch mode. |
| `npm run test:sw` | Only the Service Worker harness. |
| `npm run verify` | Check structure, metadata, and relative links. |
| `npm run screenshots` | Re-capture screenshots and PNG assets (needs preview + Chrome). |

`npm run screenshots` expects `npm run preview -- --port 4173` in another
terminal. It uses `puppeteer-core` with an installed Chrome or Edge; set
`CHROME_PATH` and `BASE_URL` to override detection.

---

## Testing

```bash
npm test
```

```text
Test Files  10 passed (10)
     Tests  70 passed (70)
  Duration  ~18 s
```

| Suite | Covers |
| --- | --- |
| JSON generation | Every field type, nesting, arrays, clamping, Faker, tokens. |
| Store | Tree updates, nested reorder, endpoint lifecycle, log cap. |
| Persistence | IndexedDB round-trip, ordering, replacement, nesting. |
| Exporters | OpenAPI merging/escaping, Express generation, import validation. |
| Service Worker | The real `public/sw.js` in a Node VM: matching, priority, headers, 204, delay. |
| Components | Canvas, palette, endpoint list, JSON preview, tester. |

The worker test is the important one: it reads the shipping file and evaluates
it, so the interception path is never a mock. See
[Testing](docs/TESTING.md).

---

## Documentation

| Document | What it answers |
| --- | --- |
| [Documentation index](docs/README.md) | Map of every guide. |
| [Project overview](docs/PROJECT_OVERVIEW.md) | Problem, vision, objectives, non-goals. |
| [System architecture](docs/SYSTEM_ARCHITECTURE.md) | Runtimes, boundaries, data flow, deployment. |
| [Technical architecture](docs/TECHNICAL_ARCHITECTURE.md) | Files, types, algorithms, build pipeline. |
| [Drag and drop](docs/DRAG_AND_DROP.md) | dnd-kit contexts, nesting, limitations. |
| [API mocking](docs/API_MOCKING.md) | Matching, priority, status, delays, interpolation. |
| [JSON generation](docs/JSON_GENERATION.md) | Types, fixed/random, arrays, Faker. |
| [Service Worker](docs/SERVICE_WORKER.md) | Lifecycle, protocol, debugging. |
| [State management](docs/STATE_MANAGEMENT.md) | Store shape, actions, selectors. |
| [Database design](docs/DATABASE_DESIGN.md) | IndexedDB schema, ordering, migrations. |
| [API documentation](docs/API_DOCUMENTATION.md) | Module and worker API reference. |
| [Data persistence](docs/DATA_PERSISTENCE.md) | What survives what, reset, backup. |
| [Import/export](docs/IMPORT_EXPORT.md) | File schema, validation, round-trips. |
| [OpenAPI](docs/OPENAPI_INTEGRATION.md) | Generation, path merging, limits. |
| [Express export](docs/EXPRESS_EXPORT.md) | Running and extending the server. |
| [Testing](docs/TESTING.md) | Layout, harness, CI, coverage gaps. |
| [Security](docs/SECURITY.md) | Threat model, CSP, disclosure. |
| [Deployment](docs/DEPLOYMENT.md) | Static hosts, base paths, caching. |
| [Troubleshooting](docs/TROUBLESHOOTING.md) | Symptom → cause → fix. |

---

## Deployment

```bash
npm run build
npm run preview
```

The build is static. Serve `dist/` over HTTPS, keep `sw.js` at the app base, and
exclude it from SPA rewrites.

| Host | Notes |
| --- | --- |
| GitHub Pages | Set `base: '/Drag_and_dropAPI_mockbuilder/'`; publish `dist/`. |
| Netlify | Publish `dist/`; add a `sw.js` no-cache header. |
| Vercel | Rewrite everything except `sw.js` and static assets. |
| Cloudflare Pages | Build `npm run build`, output `dist/`. |
| Docker + Nginx | `location = /sw.js` before the SPA fallback. |

Full recipes: [Deployment](docs/DEPLOYMENT.md).

---

## Configuration

The app needs no environment variables. `.env.example` documents optional
overrides:

```dotenv
VITE_APP_NAME=API Mock Builder
VITE_SW_URL=/sw.js        # defaults to ${BASE_URL}sw.js
```

- `VITE_APP_NAME` changes the top-bar label.
- `VITE_SW_URL` relocates the worker; it must remain compatible with its scope.
- Tooling variables (`BASE_URL`, `CHROME_PATH`, `PORT`) are used by scripts and
  the exported Express server, not the client.

---

## Roadmap

- [ ] Import an OpenAPI document into the visual tree.
- [ ] Custom response headers per endpoint.
- [ ] Request-body-aware handlers and matching rules.
- [ ] `PATCH`, `HEAD`, and `OPTIONS` support.
- [ ] Drag an existing field into a different container.
- [ ] Named workspace profiles.
- [ ] Response schema inference in the OpenAPI export.
- [ ] Visual regression tests for the workspace.

Have a better idea? Open an issue with the use case, not just the feature.

---

## Contributing

Contributions are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first.

```bash
git switch -c feat/your-change
npm install
npm test
npm run lint
npm run build
```

- Keep the app frontend-only; server generation stays an export.
- Add tests for behaviour changes.
- Update the relevant doc and `CHANGELOG.md`.
- Include screenshots for visual changes.

Security issues: follow [SECURITY.md](SECURITY.md), not a public issue.

---

## License

MIT © 2026 [Ritthik R B](https://github.com/ritthik7877). See [LICENSE](LICENSE).

<p align="center">
  <sub>Built with React, dnd-kit, Faker, Zustand, and a Service Worker.</sub><br/>
  <sub>Middleware for ideas that do not have an API yet.</sub>
</p>
