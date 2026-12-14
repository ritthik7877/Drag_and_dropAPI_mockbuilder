# Contributing to API Mock Builder

Thanks for taking the time to improve the project. API Mock Builder is a
frontend-only visual API studio; contributions that keep it fast, local-first,
and dependency-light are especially welcome.

## Code of conduct

Be respectful, assume good intent, and keep feedback specific to the code.
Harassment or discrimination is not tolerated.

## Ways to contribute

- Report bugs with a minimal reproduction (endpoint tree + request + expected
  response).
- Suggest features that reduce the steps between "I need a mock API" and "I have
  one".
- Improve documentation, diagrams, or accessibility.
- Add tests for edge cases in JSON generation, persistence, or interception.
- Fix a `good first issue` from the issue tracker.

## Development setup

Requirements: **Node.js 20.19+**, npm 10+, and a Chromium-based browser for the
screenshot script (optional).

```bash
git clone https://github.com/ritthik7877/Drag_and_dropAPI_mockbuilder.git
cd Drag_and_dropAPI_mockbuilder/API-Mock-Builder
npm install
npm run dev
```

The app is served at `http://localhost:5173`. Endpoints are stored in IndexedDB
under the key `api-mock-builder`.

## Project conventions

- **TypeScript only.** No `any` unless it is contained at a browser boundary.
- Import types with `import type`.
- Keep components small and colocate browser APIs in `src/lib`.
- Zustand actions own state transitions; components call actions instead of
  mutating endpoint objects directly.
- Use the existing CSS custom properties in `src/index.css` instead of new
  hard-coded colors.
- Preserve the Service Worker message contract: `SYNC_ENDPOINTS` with
  `{ endpoints: [...] }`.
- Do not add a backend. Server generation is an export feature only.

## Adding a field type

1. Add the literal to `FieldType` and `FIELD_TYPES` in `src/types.ts`.
2. Map it to Faker in `src/lib/generateJson.ts` (`randomValue`).
3. Add an icon label in `src/components/Palette.tsx`.
4. Cover fixed and random behaviour in `tests/json-generation/generateJson.test.ts`.
5. Document the type in `docs/JSON_GENERATION.md`.

## Running checks

```bash
npm run lint        # oxlint
npm run typecheck   # tsc project references
npm test            # vitest (unit + component + Service Worker)
npm run build       # production build
npm run verify      # structure and documentation links
```

`npm run screenshots` regenerates the README screenshots and PNG brand assets.
It expects `npm run preview -- --port 4173` to be running.

## Commit style

Use imperative, scoped messages:

```text
feat(interceptor): prefer static routes over :params
fix(store): keep nested fields in their parent when reordered
docs(openapi): document merged path items
test(persistence): cover endpoint ordering
```

## Pull requests

- Keep a PR focused on one concern.
- Explain the user-visible change and the trade-offs.
- Include tests for behaviour changes.
- Update `CHANGELOG.md` under `Unreleased` for user-facing changes.
- Confirm `npm test`, `npm run lint`, and `npm run build` pass.
- Screenshots are required for visual changes.

## Reporting security issues

Do not open a public issue for a vulnerability. Follow `SECURITY.md`.

## License

By contributing, you agree that your contribution is licensed under the MIT
License and that the project retains the copyright notice of Ritthik R B.
