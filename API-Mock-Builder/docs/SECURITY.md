# Security

This document expands the repository's [`SECURITY.md`](../SECURITY.md) with an
implementation-level threat model, browser-specific risks, and hardening
checklists.

## Security posture in one sentence

API Mock Builder is a **local, same-origin developer tool**: it stores data in
your browser, answers requests only on your origin, executes no imported code,
and ships no backend.

## Assets and trust boundaries

| Asset | Where it lives | Who can read it |
| --- | --- | --- |
| Endpoint definitions | IndexedDB | Any script on the same origin, any user of the device/profile |
| Generated responses | Service Worker memory | Same-origin scripts that can trigger a match |
| Request logs | Page memory | Same-origin scripts, DevTools |
| Theme | `localStorage` | Same-origin scripts |
| Exported files | Filesystem | Anyone with file access |

```mermaid
flowchart TB
  subgraph Origin["Your origin"]
    Page["React page"]
    Worker["Service Worker"]
    IDB[("IndexedDB")]
    LS[("localStorage")]
    Page --> IDB
    Page --> LS
    Page -- "SYNC_ENDPOINTS" --> Worker
    Page -- "fetch" --> Worker
  end
  subgraph Untrusted["Everything else"]
    OtherOrigin["Other origins"]
    Files["Imported files"]
    Net["Network"]
  end
  Worker -. "cross-origin ignored" .-> OtherOrigin
  Page -. "validated, never executed" .-> Files
  Worker -. "passthrough only" .-> Net
```

The Trust boundary is the **origin**, not the tab. Any script served from the
same origin (a third-party widget, a compromised dependency, a browser
extension with page access) can read or modify the workspace.

## Threats and mitigations

| Threat | Impact | Mitigation |
| --- | --- | --- |
| Malicious imported JSON | Corrupt workspace, UI errors | Shape validation; values rendered as text; no `eval`. |
| Stored XSS via field key | Script execution | Keys rendered through React text nodes; no `dangerouslySetInnerHTML`. |
| Cross-origin interception | Data exfiltration | Worker ignores any URL whose origin differs from `self.location.origin`. |
| Malicious workspace postMessage | Fake responses | Origin boundary only; a same-origin script can already read state. |
| Dependency compromise | Supply-chain code execution | Lockfile, `npm audit`, review upgrades, minimal dependency set. |
| Sensitive data in screenshots | Leak in issues/PRs | Use synthetic data; export before sharing a profile. |
| Service Worker persists after use | Unwanted interception | Disable endpoints or unregister the worker; clear site data. |
| Stale worker serving old code | Confusing behaviour | `skipWaiting`/`clients.claim`; DevTools “Update on reload”. |

## Rendering safety

React escapes text by default. The JSON preview tokenises the serialised string
and emits `<span>` elements:

```tsx
const tokens = json.split(/("(?:[^"\\]|\\.)*"|...)/g)
return tokens.map((token, index) => <span key={index} className={classify(token)}>{token}</span>)
```

No HTML is ever injected. A field key like:

```text
<img src=x onerror=alert(1)>
```

appears literally in the preview and in the generated JSON. The same is true for
imported names, paths, and values.

There is no Markdown renderer, no `innerHTML`, no template engine, and no
dynamic `import()` of user input.

## Service Worker boundaries

```js
const requestUrl = new URL(event.request.url)
if (requestUrl.origin !== self.location.origin) return
```

- Cross-origin requests are never intercepted or forwarded by custom code.
- The worker does not attach credentials, cookies, or headers to responses.
- It does not proxy requests; unmatched requests use the browser's normal fetch.
- It does not read IndexedDB, `localStorage`, or the DOM.
- The registry is in-memory and is replaced wholesale by any page that posts
  `SYNC_ENDPOINTS`.

### Scope risk

`register('/sw.js', { scope: '/' })` on a root deployment gives the worker
control over the whole origin. If the app is hosted alongside other applications
on the same origin,
those applications' requests can also be intercepted for paths you define. Use
a dedicated origin or subdomain for the mock builder, or deploy at a sub-path
and adjust the scope.

### Cleanup

```js
const registrations = await navigator.serviceWorker.getRegistrations()
await Promise.all(registrations.map((registration) => registration.unregister()))
```

Unregistering stops future interception but does not delete IndexedDB. Clear
site data for a full reset.

## Import security

`importMockFile`:

1. reads the file as text;
2. calls `JSON.parse` in a `try/catch`;
3. validates the endpoint shape and field types;
4. returns plain objects.

It never evaluates the file, never resolves `$ref`-like syntax, and never loads
remote resources. A field with `type: 'image'` and a fixed URL will render as
text; random image fields produce placeholder URLs that the browser may fetch.

Do not import workspace files from untrusted sources into a profile that holds
sensitive data. The file cannot execute code, but it can define routes that look
like real APIs and return misleading data.

## Exported code security

- `server.js` embeds response bodies with `JSON.stringify`, preventing string
  breakout.
- Endpoint **names** are inserted into comments. A crafted name containing a
  newline can inject a line of JavaScript into the generated file. Review
  exports before running them.
- The generated Express app has no authentication, no rate limiting, and no CORS
  policy. Run it on localhost only.
- `openapi.yaml` is data, but YAML aliases can cause parser resource exhaustion
  in some tools. Review generated files before feeding them to third-party
  services.

## Deployment hardening

| Control | Recommendation |
| --- | --- |
| HTTPS | Required for Service Workers; `localhost` is exempt. |
| CSP | `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob: https:; connect-src 'self'; worker-src 'self'; frame-ancestors 'none'` |
| Permissions-Policy | `camera=(), microphone=(), geolocation=()` |
| Referrer-Policy | `strict-origin-when-cross-origin` or stricter |
| X-Content-Type-Options | `nosniff` |
| Cache | `sw.js`: `no-cache`; hashed assets: immutable |
| SRI | Not applicable to bundled assets; rely on HTTPS and a locked origin. |

`img-src` must allow the placeholder host used by `faker.image.url()` if you use
random image fields, or those images will be blocked. `connect-src 'self'` is
enough because the worker answers requests locally; no external API is called by
the app.

## Dependency management

```bash
npm audit
npm outdated
npm ls --depth=0
```

- Keep `package-lock.json` committed.
- Upgrade in small batches; run `npm test` and `npm run build`.
- Treat a new transitive dependency as a code review item.
- The runtime dependency set is small on purpose: React, Zustand, dnd-kit,
  Faker, Lucide.

## Privacy

- No analytics, telemetry, or remote logging.
- No account, email, or identifier is collected.
- Faker runs locally.
- The only network requests are the app's own assets and any image URL you
  explicitly put in a response.
- Screenshots in this repository use synthetic data.

## Incident response

If you find a vulnerability:

1. Do not open a public issue.
2. Email `ritthik7877@users.noreply.github.com` with version, impact, and
   reproduction.
3. Expect acknowledgement within 72 hours.
4. A fix lands on `main` with a `CHANGELOG.md` entry and a credit if desired.

## Security checklist for contributors

- [ ] No `eval`, `new Function`, or string-based timers.
- [ ] No `dangerouslySetInnerHTML`.
- [ ] No secrets in `VITE_*` variables.
- [ ] New imports validated before entering the store.
- [ ] Worker changes keep the same-origin check.
- [ ] New dependencies justified and locked.
- [ ] Tests updated for security-relevant branches.

## Related documents

- [API mocking](./API_MOCKING.md)
- [Service Worker](./SERVICE_WORKER.md)
- [Import/export](./IMPORT_EXPORT.md)
- [Deployment](./DEPLOYMENT.md)
