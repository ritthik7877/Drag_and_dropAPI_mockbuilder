# Security Policy

## Supported versions

| Version | Supported |
| --- | --- |
| 1.x | ✅ |
| < 1.0 | ❌ |

## Reporting a vulnerability

Please **do not open a public issue** for security problems. Email
`ritthik7877@users.noreply.github.com` with:

- the affected version or commit,
- a description of the issue and its impact,
- reproduction steps or a proof of concept,
- any suggested mitigation.

You can expect an acknowledgement within 72 hours and a status update within
seven days. Confirmed issues are patched on `main` and documented in
`CHANGELOG.md`.

## Threat model

API Mock Builder is a **client-side developer tool**. There is no backend, no
account system, and no telemetry. The relevant trust boundaries are:

1. **The browser tab.** Endpoint definitions, logs, and generated JSON stay in
   IndexedDB and memory. Anything running in the same origin can read them —
   use a dedicated browser profile for sensitive API shapes.
2. **The Service Worker scope.** The worker is registered at `/sw.js` with
   `scope: '/'`. Once installed it can observe and answer any same-origin
   request that matches an enabled endpoint. Unmatched requests pass through.
3. **Imported files.** `mock-api.json` is parsed and validated before it
   replaces the workspace. Imported values are rendered as text, never as HTML.
4. **Exported code.** `server.js`, `openapi.yaml`, and `mock-api.json` are
   generated artifacts. Review them before running or committing them anywhere.
5. **Third-party dependencies.** React, Zustand, dnd-kit, Faker, Vite, and
   Lucide are installed from npm. Lockfile changes should be reviewed.

## Security design decisions

- No `eval`, `new Function`, or dynamic script injection.
- No `dangerouslySetInnerHTML`; JSON preview is tokenised into React elements.
- Service Worker responses are generated with `Response` and explicit
  `Content-Type` headers.
- Requests are only intercepted for the **same origin**. The worker ignores
  cross-origin URLs.
- Only endpoints marked `enabled` are posted to the worker; disabling an
  endpoint removes it from the registry on the next sync.
- The app never executes imported response bodies.

## Hardening recommendations

- Host the production build over HTTPS. Service Workers require a secure
  context (`localhost` is exempt).
- Deploy static assets only; there is no server runtime to harden.
- Set a restrictive Content-Security-Policy for deployments, for example:

  ```text
  default-src 'self';
  script-src 'self';
  style-src 'self' 'unsafe-inline';
  img-src 'self' data: blob:;
  connect-src 'self';
  worker-src 'self' blob:;
  frame-ancestors 'none';
  ```

- If the app is hosted under a sub-path, keep `sw.js` and the manifest at that
  root and adjust `VITE_SW_URL` and the Vite `base` together.
- Clear site data (IndexedDB + Service Worker) before sharing a device.

## Dependency updates

```bash
npm outdated
npm audit
npm test
npm run build
```

Run `npm audit` before every release. Dependabot or a scheduled audit is
recommended for long-lived forks.
