# Troubleshooting

Symptom → cause → fix, in the order people usually hit them.

## Quick diagnostics

Run these in DevTools on the app origin:

```js
// 1. Is the page controlled by a worker?
navigator.serviceWorker.controller?.scriptURL

// 2. Is a worker active?
(await navigator.serviceWorker.ready).active?.state

// 3. What scopes are registered?
(await navigator.serviceWorker.getRegistrations()).map((r) => r.scope)

// 4. Is the mock answering?
await fetch('/api/users').then(async (r) => ({
  status: r.status,
  endpoint: r.headers.get('X-Mock-Endpoint'),
  body: await r.text(),
}))

// 5. What is persisted?
await new Promise((resolve) => {
  const request = indexedDB.open('api-mock-builder', 1)
  request.onsuccess = () => {
    const all = request.result.transaction('endpoints').objectStore('endpoints').getAll()
    all.onsuccess = () => { console.table(all.result.map(({ name, path }) => ({ name, path }))); resolve() }
  }
})
```

## Setup and tooling

| Symptom | Cause | Fix |
| --- | --- | --- |
| `npm` is not recognised | Node not installed / not on PATH | Install Node 20.19+ from nodejs.org and reopen the terminal. |
| PowerShell blocks `npm.ps1` | Execution policy | Use `npm.cmd ...` or `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`. |
| `npm install` fails on optional native deps | Network/proxy or platform mismatch | Delete `node_modules` + lockfile, retry with a supported Node version. |
| `vite: not found` | Dependencies not installed | `npm install` in `API-Mock-Builder/`. |
| Port 5173 in use | Another dev server | `npm run dev -- --port 5174`. |
| Changes not hot-reloading | File outside the Vite root | Edit files inside `API-Mock-Builder/`. |
| Build fails on `tsc -b` | Type error | Run `npm run typecheck` and fix the reported file. |
| `npm run verify` fails | Missing doc/image or broken relative link | Read the printed path; create the file or fix the link. |

## Service Worker and interception

### The pill says “Interceptor offline”

Causes, in order of likelihood:

1. **Insecure context** — the page is served over plain HTTP on a non-localhost
   host. Fix: HTTPS or `localhost`.
2. **`sw.js` is not at the app base** — sub-path deployment with the wrong
   `base`. Fix: set `base` in `vite.config.ts` and rebuild.
3. **`sw.js` returns HTML** — an SPA rewrite caught it. Fix: exclude `sw.js`
   from rewrites.
4. **Wrong MIME type** — some hosts serve it as `text/plain`. Fix: serve
   `application/javascript`.
5. **Registration threw** — check the console for
   `Service Worker registration failed`. A scope outside the script's directory
   throws `SecurityError`.

### `fetch('/api/users')` returns the host's 404

The worker is not controlling the page or has no registry.

- Check `navigator.serviceWorker.controller` — if `null`, reload once after the
  first registration.
- Check that the endpoint is **enabled**.
- Confirm the request path and method match exactly.
- Remember only same-origin requests are intercepted.

### The response is correct in the tester but stale in my app

`syncEndpoints` generates the body once per sync. If you changed random data,
the worker still serves the previous snapshot until the next store change.

Fix: edit any field, toggle the endpoint, or click the preview's regenerate
button (which updates the field values and therefore triggers a sync).

### `HEAD` / `PATCH` / `OPTIONS` returns the network response

Only `GET`, `POST`, `PUT`, and `DELETE` are modelled and matched exactly. `HEAD`
is not treated as `GET`.

### A static route loses to `:id`

It should not. The worker scores static segments and picks the highest. If it
does, confirm you are running the current `public/sw.js` (hard reload / DevTools
→ Update on reload) and that both endpoints are enabled.

### Parameter interpolation leaves `{{id}}` in the body

- The path must contain `:id`; otherwise there is no `id` param.
- Token syntax is exactly `{{id}}` with word characters only.
- Nested objects and arrays are interpolated; numbers/booleans are skipped.
- The Express and OpenAPI exports do **not** interpolate; only the worker does.

### Interception works in dev but not in production

Check, in order:

1. `base` in `vite.config.ts`.
2. `sw.js` actually exists in `dist/`.
3. The host serves it at the base URL with the right MIME type.
4. No rewrite maps `/sw.js` to `index.html`.
5. The browser is on HTTPS.
6. The scope shown in DevTools matches the base.

### Old responses survive a code change

Browsers update a worker only when the script bytes change. Add a comment or
bump the cache-busting version, then reload twice. In DevTools, enable **Update
on reload** while developing.

## Persistence

### Endpoints disappear after reload

- IndexedDB is unavailable (private mode, storage blocked, or hardened
  browser). The app still works for the session but cannot persist.
- The database was cleared by the browser under storage pressure.
- The app is opened on a different origin (for example `localhost` vs
  `127.0.0.1` — these are different origins with separate storage).

Fix: use a normal window, keep the same origin, and export JSON as a backup.

### Endpoint order changes after reload

This was a real bug fixed in v1.0 with the `_order` field. If you see it:

- Confirm you are running the current `src/lib/db.ts`.
- Clear the database once so old records are rewritten with `_order`.
- Check that no other tab is saving an older snapshot.

### “Failed to load endpoints from IndexedDB” in the console

The read threw. The store falls back to a default Users endpoint. Check:

- DevTools → Application → Storage for a quota or corruption warning.
- `indexedDB.deleteDatabase('api-mock-builder')` then reload.
- Whether another tab is blocking a version upgrade (close it).

### Import says “That file is not valid JSON”

The file is not strict JSON. Common causes: trailing comma, `//` comment, a YAML
file, or a BOM from a Windows editor. Re-export from the app or validate:

```bash
node -e "JSON.parse(require('fs').readFileSync('mock-api.json','utf8')); console.log('ok')"
```

### Import says “Invalid mock file…”

The root must be an array of endpoints. Check:

- `method` is exactly `GET`/`POST`/`PUT`/`DELETE`;
- `statusCode` and `delayMs` are numbers, not strings;
- `enabled` is a boolean;
- every field has `id`, `key`, a supported `type`, and a `children` array.

### Importing the same file twice does nothing

Fixed in v1.0: the file input resets after each selection. If you are on an older
build, choose a different file or reload.

## Drag and drop

### Dropping a field does nothing

- Drop on the canvas area, not on the palette.
- Drop on a container row to nest, or on `canvas-drop` for the root.
- If the active endpoint has no selection, add or select one first.
- Check the console for a React key warning (duplicate field IDs from import).

### A nested field jumps to the root when reordered

Fixed in v1.0. `moveField` detaches from any depth and inserts before the target
inside its parent. Update `src/store/mockStore.ts`.

### Nested rows animate strangely

Each container must wrap its children in its own `SortableContext`. Verify
`FieldNode` still does that after changes.

### Dragging a parent onto its own child

The parent is detached and appended at the root (the target vanished). Avoid
dropping a container on its descendants.

### Keyboard drag does nothing

Focus the drag handle first, press **Space** to lift, arrows to move, **Space**
to drop, **Escape** to cancel. The handle is the small grip button on a row.

## JSON generation

### Number fields show `null` or unexpected values

Fixed values parse with `Number()`. Non-numeric input becomes `0`. Empty input
is `0`. If you see `null`, you may be looking at a random number field in a
hand-edited file without `mode`.

### Boolean is always false

Only the string `"true"` (case-insensitive) is truthy. `"TRUE"` → true, `"yes"`
→ false, `"1"` → false.

### An array contains only the first child

Fixed in v1.0: multiple children produce an array of objects. One child produces
an array of that child's values. Zero children produce random words.

### Random values never change on reload

The worker body is generated at sync time and persisted only in memory.
Reloading regenerates it; simply calling the endpoint repeatedly does not. Use
the preview's regenerate button or edit a field.

### Images do not load

`faker.image.url()` points at an external placeholder service. A strict CSP,
offline environment, or blocked domain prevents loading. Use a fixed URL under
`img-src` that your policy allows.

## Tester and logs

### “Request failed”

`fetch` threw. Usually the worker is not controlling the page or the URL is
invalid. Check the console and the interceptor pill. A cross-origin absolute URL
would also bypass interception.

### The tester shows a network 404 instead of the mock

The endpoint is disabled, the method differs, or the worker is not active. The
network sees the real path and returns the host's 404.

### Logs are empty after reload

By design: logs are in-memory and reset on reload.

### Only 50 log entries

`addLog` slices to 50. Export or screenshot the log before exceeding it.

## UI and theme

### Flash of the wrong theme

The theme is read synchronously from `localStorage` in `initialTheme()`. If it
flashes, storage is unavailable and the app falls back to dark. Check
`localStorage.getItem('amb-theme')`.

### Theme does not persist

`localStorage.setItem` is wrapped in `try/catch` for private mode. In a normal
window, check that the value is `light` or `dark`.

### Ctrl+S does nothing visible

It calls `navigator.storage.persist()` to ask the browser not to evict storage.
There is no toast. Check `navigator.storage.persisted()` in the console.

### Layout breaks below ~900 px

The workspace collapses to a single column at narrow widths; the mobile
screenshot in `assets/screenshots/` shows the intended layout. If it does not,
check for a CSS override or a missing `index.css` import.

## Exports

### OpenAPI validation complains about `:id`

The exporter preserves the path verbatim and does not emit `parameters`.
Rewrite `{id}` and add the parameter block manually. See
[OpenAPI integration](./OPENAPI_INTEGRATION.md).

### Express server returns 404

- Did you copy `server.js` into a folder with `express` installed?
- Is the requested method/path exactly what the file defines?
- The catch-all returns JSON 404 for unknown paths by design.

### Express returns a body for 204

The generator uses `.json(body)` for every endpoint. Replace 204 handlers with
`res.status(204).end()`.

### Random values are frozen in the export

Expected. Generation happens at export time. Re-export after editing, or add
Faker to the exported server.

## Verification checklist

Before opening an issue, confirm:

- [ ] `npm test` passes (70 tests).
- [ ] `npm run build` succeeds.
- [ ] The interceptor pill is live.
- [ ] The issue reproduces after a hard reload.
- [ ] You cleared `api-mock-builder` IndexedDB and retried.
- [ ] You are on the latest `main`.

Include the browser, OS, Node version, the endpoint JSON, and console output.

## Related documents

- [Service Worker](./SERVICE_WORKER.md)
- [API mocking](./API_MOCKING.md)
- [Data persistence](./DATA_PERSISTENCE.md)
- [Deployment](./DEPLOYMENT.md)
