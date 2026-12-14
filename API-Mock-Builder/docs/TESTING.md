# Testing

API Mock Builder ships with **70 tests across 10 files**, run by
[Vitest](https://vitest.dev/). The suite covers pure generation logic, the
Zustand store, IndexedDB persistence, exporters, the real Service Worker source,
and React components.

## Commands

| Command | What it does |
| --- | --- |
| `npm test` | Runs every test once (`vitest run`). |
| `npm run test:watch` | Watch mode for local development. |
| `npm run test:sw` | Runs only the Service Worker harness. |
| `npm run typecheck` | `tsc -b --pretty false`. |
| `npm run lint` | oxlint over the repository. |
| `npm run verify` | Structure, metadata, and documentation link check. |

Baseline at v1.0:

```text
Test Files  10 passed (10)
     Tests  70 passed (70)
  Duration  ~18 s
```

## Configuration

`vitest.config.ts`:

```ts
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  plugins: [react()],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./tests/setup.ts'],
    include: ['tests/**/*.test.{ts,tsx}'],
    restoreMocks: true,
    testTimeout: 15000,
  },
})
```

- **jsdom** is the default environment so React components and IndexedDB mocks
  work.
- Tests that need Node primitives (the worker VM, fake IndexedDB isolation) use
  the per-file pragma `// @vitest-environment node`.
- `globals: true` provides `describe`/`it`/`expect` without imports; files still
  import them explicitly for clarity.
- `restoreMocks: true` resets spies between tests.

## Setup file

`tests/setup.ts`:

```ts
import '@testing-library/jest-dom/vitest'
import 'fake-indexeddb/auto'
import { randomUUID } from 'node:crypto'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

afterEach(() => {
  cleanup()
})

if (!globalThis.crypto) {
  Object.defineProperty(globalThis, 'crypto', { value: {}, configurable: true })
}
if (typeof globalThis.crypto.randomUUID !== 'function') {
  Object.defineProperty(globalThis.crypto, 'randomUUID', { value: randomUUID, configurable: true })
}
```

- `fake-indexeddb/auto` installs a complete in-memory IndexedDB.
- `cleanup()` unmounts React trees between tests.
- jsdom 31 exposes `crypto` without `randomUUID`; the shim keeps the store and
  fixtures working.
- `ResizeObserver` is stubbed because dnd-kit measures containers and jsdom does
  not implement it.

## Test inventory

| Folder | File | Tests | Focus |
| --- | --- | --- | --- |
| `tests/json-generation` | `generateJson.test.ts` | 12 | Types, nesting, arrays, Faker, clamping, tokens. |
| `tests/persistence` | `db.test.ts` | 5 | IndexedDB round-trip, order, replacement, nesting. |
| `tests/service-worker` | `sw.test.ts` | 13 | Real `public/sw.js` in a VM: matching, priority, headers, delay, 204. |
| `tests/integration` | `mockStore.test.ts` | 9 | Tree operations, endpoint lifecycle, log cap. |
| `tests/integration` | `exporters.test.ts` | 12 | OpenAPI merging/escaping, Express routes, import validation. |
| `tests/components` | `Canvas.test.tsx` | 5 | Empty state, rows, add child, key edit, delete. |
| `tests/components` | `EndpointList.test.tsx` | 5 | Render, select, add, duplicate, delete. |
| `tests/components` | `JsonPreview.test.tsx` | 3 | Render, copy, re-roll. |
| `tests/components` | `Palette.test.tsx` | 2 | All types render, double-click insert. |
| `tests/components` | `TesterPanel.test.tsx` | 4 | Fetch, pretty-print, logging, failure, shortcut. |

## Unit tests: JSON generation

`tests/json-generation/generateJson.test.ts` builds fields with a counter-based
ID helper and asserts exact output:

```ts
expect(generateJson([
  field('string', 'title', { fixedValue: 'Hello' }),
  field('number', 'count', { fixedValue: '42' }),
  field('boolean', 'enabled', { fixedValue: 'true' }),
  field('null', 'empty'),
])).toEqual({ title: 'Hello', count: 42, enabled: true, empty: null })
```

Covered edge cases:

- invalid numeric input → `0`;
- `"TRUE"` → `true`, `"yes"` → `false`;
- nested objects three levels deep;
- single-child arrays (primitives), multi-child arrays (objects), childless
  arrays (random words);
- `repeatCount` clamp at both ends;
- Faker formats (email contains `@`, UUID shape, date parses, image is a URL);
- unique random values per item;
- `{{param}}` tokens preserved.

Faker is seeded per test (`faker.seed(123)`) where determinism matters. The
app itself never seeds it.

## Persistence tests

`tests/persistence/db.test.ts` runs in Node and replaces the global factory
before each test:

```ts
// @vitest-environment node
import { IDBFactory } from 'fake-indexeddb'

beforeEach(() => {
  globalThis.indexedDB = new IDBFactory()
})
```

Asserts:

1. empty database → `[]`;
2. `saveEndpoints` → `loadEndpoints` equality;
3. `_order` is stripped from results;
4. sidebar order survives a save/load cycle with non-alphabetical UUIDs;
5. a second save replaces the first snapshot;
6. nested children survive intact.

Each test gets a fresh `IDBFactory`, so database state cannot leak.

## Service Worker harness

This is the most interesting test file. It does **not** import a mocked worker —
it evaluates the real file:

```ts
const source = readFileSync(path.join(process.cwd(), 'public', 'sw.js'), 'utf8')

const self = {
  location: { origin: ORIGIN },
  clients: { claim: async () => undefined },
  skipWaiting: () => undefined,
  addEventListener: (type, handler) => { (listeners[type] ??= []).push(handler) },
}

const context = vm.createContext({
  self, URL, Response, Headers, setTimeout, clearTimeout,
  console, structuredClone, Promise,
})

vm.runInContext(source, context, { filename: 'sw.js' })
```

The harness exposes:

| Helper | Purpose |
| --- | --- |
| `sync(endpoints)` | Dispatches `SYNC_ENDPOINTS` to the worker. |
| `syncRaw(data)` | Dispatches an arbitrary message (malformed cases). |
| `fetch(url, method)` | Invokes the `fetch` handler and returns the intercepted promise or `null`. |

```ts
async fetch(url, method = 'GET') {
  let intercepted: Promise<Response> | undefined
  const event = {
    request: { url, method },
    respondWith: (promise) => { intercepted = promise },
  }
  for (const handler of listeners.fetch ?? []) handler(event)
  return intercepted ? await intercepted : null
}
```

`null` means the worker passed the request through, which is exactly what the
passthrough assertions check.

Covered behaviour:

- no registry → passthrough;
- method + path match → JSON response with headers;
- wrong method → passthrough;
- unmatched path or extra segments → passthrough;
- cross-origin → passthrough;
- `:param` extraction and `{{param}}` interpolation (nested objects and arrays);
- URI decoding (`Ritthik%20R%20B` → `Ritthik R B`);
- static route beats parameterised route;
- status codes, 204 without body;
- delay timing (60 ms configured, ≥40 ms observed);
- re-sync replaces the registry;
- malformed messages are ignored.

Because the test evaluates the shipping file, a syntax error or a missing
handler in `public/sw.js` fails the suite immediately.

## Component tests

Components are rendered with Testing Library and a seeded store:

```ts
useMockStore.setState({
  endpoints: [endpoint],
  activeId: 'e1',
  logs: [],
  hydrated: true,
})
```

Notable assertions:

- `JsonPreview` copies with `navigator.clipboard.writeText` (stubbed) and
  re-rolls on the refresh button.
- `TesterPanel` mocks `requestEndpoint`, checks the formatted body, logs the
  request, and renders failures. A `Ctrl+Enter` keyboard event sends without
  clicking.
- `Canvas` exercises the recursive `FieldNode` and the **Add child** button.
- `EndpointList` clicks the row found via its path text, avoiding ambiguity with
  the “Duplicate …” and “Delete …” buttons.
- `Palette` asserts every `FIELD_TYPES` entry renders; the accessible name
  includes the icon glyph (`@ email`), so queries use a suffix regex.

dnd-kit drag gestures are **not** simulated. jsdom lacks layout and pointer
capture, so drag tests would assert dnd-kit internals rather than app behaviour.
The store tests cover the logic that `onDragEnd` calls (`addField`,
`moveField`), which is the valuable boundary.

## Writing a new test

1. Pick the lowest layer that can prove the behaviour.
2. Reuse the domain types from `src/types.ts`; do not redefine them.
3. Seed store state with `setState` rather than clicking through the UI.
4. Use `waitFor` for async UI, never fixed sleeps.
5. Keep tests deterministic: seed Faker, stub clipboard, avoid real timers where
   possible.
6. Run `npm test` and `npm run typecheck`.

Example:

```ts
import { describe, expect, it } from 'vitest'
import { generateJson } from '../../src/lib/generateJson'

it('keeps unknown params as tokens', () => {
  expect(generateJson([{
    id: '1', key: 'id', type: 'string', mode: 'fixed',
    fixedValue: '{{slug}}', repeatCount: 1, children: [],
  }])).toEqual({ id: '{{slug}}' })
})
```

## CI pipeline

A minimal GitHub Actions workflow:

```yaml
name: CI
on:
  push:
    branches: [main]
  pull_request:

jobs:
  verify:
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
      - run: npm run lint
      - run: npm test
      - run: npm run build
      - run: npm run verify
```

Screenshots are not regenerated in CI because they need a preview server and a
Chrome binary. Commit them instead.

## Coverage gaps

The suite deliberately does not cover:

- real pointer/keyboard drag gestures;
- browser Service Worker registration and lifecycle;
- clipboard behaviour in every browser;
- visual regression of CSS;
- imported fields nested deeper than one level in the validator;
- 205/304 body handling (the 204 path is tested);
- `downloadFile` (it depends on anchor downloads).

Manual checks for those are listed in the pull request checklist.

## Related documents

- [Technical architecture](./TECHNICAL_ARCHITECTURE.md)
- [Service Worker](./SERVICE_WORKER.md)
- [Security](./SECURITY.md)
- [Deployment](./DEPLOYMENT.md)
