# API Mock Builder

A frontend-only visual JSON API mock builder powered by Vite, React, TypeScript, dnd-kit, Zustand, Tailwind CSS, Faker, IndexedDB, and a Service Worker.

## System architecture

The application is a single-page frontend with no backend:

- **React + TypeScript UI:** Components in `src/components` provide endpoint editing, drag-and-drop field design, live JSON preview, request testing, import/export, and request logs.
- **Zustand state layer:** `src/store/mockStore.ts` owns endpoint, field, active endpoint, and request-log state.
- **IndexedDB persistence:** `src/lib/db.ts` stores all endpoint definitions locally so they survive browser reloads.
- **JSON generation:** `src/lib/generateJson.ts` converts the visual field tree into JSON. Fixed fields use configured values, while random fields use Faker.
- **Service Worker bridge:** `src/lib/swBridge.ts` registers `public/sw.js` and sends enabled endpoint definitions to it.
- **Service Worker runtime:** `public/sw.js` intercepts matching same-origin fetch requests, applies path parameters, delays, status codes, and response interpolation.
- **Export layer:** `src/lib/exporters.ts` generates JSON mock files, OpenAPI 3 YAML, and an Express `server.js`.
- **Drag-and-drop:** dnd-kit handles palette dragging, field reorder, and nesting.
- **Styling:** Tailwind CSS and the application stylesheet provide responsive dark/light layouts.

## System workflow

1. The app loads endpoint definitions from IndexedDB.
2. The user creates or selects an endpoint and configures its method, path, status code, delay, and enabled state.
3. The user drags field types from the palette into the response tree, edits keys and values, chooses fixed/random mode, and configures array repeat counts.
4. The Zustand store updates the endpoint. `generateJson.ts` immediately creates the live JSON preview.
5. The app registers `/sw.js` and sends all enabled endpoint definitions to the active Service Worker.
6. A browser `fetch()` request is intercepted only when its method and path match an enabled endpoint.
7. The Service Worker matches static paths or path parameters such as `/api/users/:id`, applies the configured delay and status, interpolates `{{id}}`, and returns JSON.
8. Unmatched requests pass through to the network.
9. The tester panel displays status, duration, headers, and body, while the request log retains the latest 50 calls.
10. The user can persist locally, import/export JSON, export OpenAPI YAML, or export a ready-to-run Express server.

## Setup

```bash
npm install
npm run dev
```

Open the local URL shown by Vite. The app registers `/sw.js` automatically. Use the built-in tester or call `fetch('/api/users')` from the browser console.

## Build

```bash
npm run build
npm run preview
```

Endpoints persist in IndexedDB. JSON mock files can be imported from the top bar, and OpenAPI or Express exports are downloadable from the export menu.
