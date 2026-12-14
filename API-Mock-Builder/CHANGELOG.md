# Changelog

All notable changes to **API Mock Builder** are documented here. The format is
based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
follows [Semantic Versioning](https://semver.org/).

## [1.0.0] — 2026-12-14

The first public, documented, tested release of API Mock Builder.

### Added

- Premium repository presentation: landing-page README, technical handbook,
  original anime-inspired SVG banners, architecture diagrams, and real app
  screenshots captured from the production build.
- Nineteen technical documents covering architecture, drag-and-drop, JSON
  generation, interception, persistence, exports, security, deployment, and
  troubleshooting.
- Vitest test suite spanning JSON generation, the Zustand store, IndexedDB
  persistence, OpenAPI/Express export, the Service Worker runtime, and React
  components.
- `npm run verify` structure checker and `npm run screenshots` capture script.
- PWA manifest, installable icons, social preview image, and environment
  configuration example.
- Interceptor status pill in the top bar.
- Random-value regeneration button in the JSON preview.
- Inline import error feedback.
- Theme persistence in `localStorage`.
- MIT License, contribution guide, security policy, and changelog.

### Changed

- The complete application now lives in the dedicated `API-Mock-Builder/`
  folder; the repository root is a landing page.
- Service Worker registration returns its registration, reports failures, and
  supports the `VITE_SW_URL` override.
- Route matching now prefers static paths over parameterised paths when both
  match a request.
- JSON arrays with multiple child fields generate an array of objects instead
  of silently using only the first child.
- Drag-and-drop reordering preserves the parent container for nested fields.
- Endpoint sidebar order is preserved across reloads with an insertion index.
- The request tester pretty-prints JSON responses and follows the active
  endpoint.
- OpenAPI export merges operations that share a path and adds operation IDs,
  summaries, and mock delay metadata.
- The settings form constrains status codes and delays and documents the
  `:param` path syntax.
- Endpoint rows, palette items, and icon buttons received keyboard and focus
  affordances.
- Persistence failures fall back to a default workspace instead of leaving the
  UI unhydrated.

### Fixed

- Nested field drag-and-drop no longer moves fields to the root level.
- Regenerating random values no longer requires editing an unrelated field.
- Importing the same mock file twice works because the file input is reset.
- Endpoint order no longer shuffles after a page reload.
- A failed Service Worker registration no longer produces an unhandled
  rejection.

### Security

- Documented the local-only threat model and the same-origin boundary of the
  interceptor.

## [0.0.0] — 2026

- Initial unreleased prototype: React + Vite shell, drag-and-drop JSON tree,
  Faker generation, IndexedDB persistence, Service Worker interception, request
  tester, and JSON/OpenAPI/Express export.
