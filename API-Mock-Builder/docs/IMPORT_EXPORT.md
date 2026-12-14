# Import & Export

The export menu offers four operations: three downloads and one upload.

| Button | Produces | MIME type | Purpose |
| --- | --- | --- | --- |
| **JSON** | `mock-api.json` | `application/json` | Full workspace backup and re-import. |
| **OpenAPI** | `openapi.yaml` | `application/yaml` | Contract documentation and API tooling. |
| **Express** | `server.js` | `text/javascript` | Standalone mock server for environments without the app. |
| **Import** | — | — | Replaces the workspace from a JSON file. |

All four run entirely in the browser. No file is uploaded; downloads are created
with `Blob` + `URL.createObjectURL`.

## Workspace file (`mock-api.json`)

### Schema

```json
[
  {
    "id": "0f8fad5b-d9cb-469f-a165-70867728950e",
    "name": "Users",
    "method": "GET",
    "path": "/api/users",
    "statusCode": 200,
    "delayMs": 240,
    "enabled": true,
    "fields": [
      {
        "id": "6f1c2a0e-4f4f-4b3f-9d0d-6c0b6f0a9d11",
        "key": "users",
        "type": "array",
        "mode": "fixed",
        "fixedValue": "",
        "repeatCount": 4,
        "children": [
          {
            "id": "a1d2…",
            "key": "id",
            "type": "uuid",
            "mode": "random",
            "fixedValue": "",
            "repeatCount": 3,
            "children": []
          }
        ]
      }
    ]
  }
]
```

A file is an **array of endpoints**. There is no wrapper object, version field,
or metadata block.

### Field reference

| Property | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | string | ✅ | UUID, unique within the workspace. |
| `name` | string | ✅ | Shown in the sidebar and worker headers. |
| `method` | `GET` \| `POST` \| `PUT` \| `DELETE` | ✅ | `PATCH`/`HEAD`/`OPTIONS` rejected. |
| `path` | string | ✅ | Leading `/`; `:param` segments allowed. |
| `statusCode` | number | ✅ | Passed to `Response`; UI restricts 100–599. |
| `delayMs` | number | ✅ | Clamped to 0–30000 by the worker. |
| `enabled` | boolean | ✅ | Only enabled endpoints are synced. |
| `fields` | `MockField[]` | ✅ | May be empty (`{}` response). |

Field object:

| Property | Type | Required | Notes |
| --- | --- | --- | --- |
| `id` | string | ✅ | Used as the React key and drag identifier. |
| `key` | string | ✅ | JSON property name. Duplicates collapse. |
| `type` | `FieldType` | ✅ | Must be in `FIELD_TYPES`. |
| `mode` | `fixed` \| `random` | ❌ in validation | Defaults to fixed behaviour when absent? No — generation reads it; import does not default it. Include it. |
| `fixedValue` | string | ❌ in validation | Missing values become `undefined` in output. Include it. |
| `repeatCount` | number | ❌ in validation | Missing counts to 1; values clamp 1–50. |
| `children` | `MockField[]` | ✅ | Empty for primitives. |

> The validator checks the required keys but is deliberately shallow: it does
> not recurse into `children` beyond verifying each top-level field. A malformed
> nested node can load and will surface as a missing branch in the preview.
> Validate hand-written files against the schema above.

## Download implementation

```ts
export function downloadFile(name: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
```

- Filenames are fixed. Browsers append `(1)` for duplicates.
- The object URL is revoked after a second so the download can start.
- Content is UTF-8.

### JSON export

```ts
downloadFile('mock-api.json', JSON.stringify(endpoints, null, 2), 'application/json')
```

Pretty-printed with two spaces. Round-trips exactly through import.

### OpenAPI export

`downloadFile('openapi.yaml', exportOpenApi(endpoints), 'application/yaml')`.
See [OpenAPI integration](./OPENAPI_INTEGRATION.md).

### Express export

`downloadFile('server.js', exportExpressServer(endpoints), 'text/javascript')`.
See [Express export](./EXPRESS_EXPORT.md).

## Import workflow

```mermaid
flowchart TD
  Click["Import button"] --> Input["hidden file input<br/>accept='.json,application/json'"]
  Input --> Read["file.text()"]
  Read --> Parse{"JSON.parse"}
  Parse -- error --> Err1["'That file is not valid JSON'"]
  Parse -- ok --> Shape{"array of valid endpoints?"}
  Shape -- no --> Err2["'Invalid mock file: expected an array of endpoint definitions'"]
  Shape -- yes --> Replace["importEndpoints(parsed)"]
  Replace --> Persist["saveEndpoints(parsed)"]
  Replace --> Select["activeId = parsed[0]?.id ?? null"]
  Err1 --> Show["inline role='alert' message"]
  Err2 --> Show
```

### Validation rules

`importMockFile()` accepts a file when **all** of the following hold:

1. `JSON.parse` succeeds.
2. The root is an array.
3. Every item is an endpoint:
   - `id`, `name`, `path` are strings;
   - `method` is in `['GET', 'POST', 'PUT', 'DELETE']`;
   - `statusCode` and `delayMs` are numbers;
   - `enabled` is a boolean;
   - `fields` is an array.
4. Every field has `id` and `key` strings, `type` in `FIELD_TYPES`, and
   `children` as an array.

Anything else produces one of the two errors above. The previous workspace is
not modified until validation passes.

### UX details

- The file input is hidden and triggered by the **Import** button.
- `event.target.value = ''` after selection allows importing the same filename
  again.
- Errors render inline in the export menu with `role="alert"` and a `title`
  tooltip containing the full message.
- Successful import clears any previous error.

## Round-trip guarantees

| Property | Preserved? | Notes |
| --- | --- | --- |
| Endpoint order | ✅ | Array order → IndexedDB `_order` → sidebar. |
| Endpoint IDs | ✅ | Used as-is. |
| Field IDs | ✅ | Used as-is; duplicates can break drag-and-drop. |
| Nested children | ✅ | Deep structures survive. |
| Field mode | ✅ | `fixed` / `random`. |
| Fixed values | ✅ | Strings, including `{{param}}`. |
| Status and delay | ✅ | Numbers. |
| Enabled flag | ✅ | Boolean. |
| Active endpoint | ❌ | First imported endpoint becomes active. |
| Request logs | ❌ | Memory only. |
| Theme | ❌ | Stored separately. |

## Hand-editing a workspace file

The JSON format is stable and readable. A minimal valid file:

```json
[
  {
    "id": "11111111-1111-4111-8111-111111111111",
    "name": "Health",
    "method": "GET",
    "path": "/api/health",
    "statusCode": 200,
    "delayMs": 0,
    "enabled": true,
    "fields": [
      {
        "id": "22222222-2222-4222-8222-222222222222",
        "key": "status",
        "type": "string",
        "mode": "fixed",
        "fixedValue": "ok",
        "repeatCount": 1,
        "children": []
      }
    ]
  }
]
```

Rules of thumb:

- Generate UUIDs (`crypto.randomUUID()`) for every `id`.
- Keep IDs unique across the whole file, not per endpoint.
- Always include `mode`, `fixedValue`, `repeatCount`, and `children` — the
  generator tolerates omissions, but exports are complete.
- Use `{{name}}` only when the path declares `:name`.

### Bulk-generating a fixture

```js
// Node 20+
import { randomUUID } from 'node:crypto'

const field = (key, type, fixedValue = '') => ({
  id: randomUUID(), key, type, mode: 'fixed', fixedValue,
  repeatCount: 1, children: [],
})

const workspace = [{
  id: randomUUID(),
  name: 'Health',
  method: 'GET',
  path: '/api/health',
  statusCode: 200,
  delayMs: 0,
  enabled: true,
  fields: [field('status', 'string', 'ok')],
}]

console.log(JSON.stringify(workspace, null, 2))
```

## Common errors

| Message | Cause | Fix |
| --- | --- | --- |
| `That file is not valid JSON` | Trailing comma, comments, or a YAML file. | Export from the app or validate with `node -e "JSON.parse(...)"`. |
| `Invalid mock file…` | Root object, missing key, unsupported method, unknown type. | Compare against the schema; check `method` and `type`. |
| Nothing happens on import | Wrong file picker filter. | Choose a `.json` file. |
| Fields appear without values | Missing `mode`/`fixedValue` in a hand-written file. | Include all field properties. |
| Drag breaks after import | Duplicate field IDs. | Regenerate IDs. |
| Imported route returns 404 | Endpoint `enabled: false` or worker not active. | Enable it and check the interceptor pill. |

## Security

- Imported strings are rendered as text; nothing is `eval`’d.
- A response body is never executed.
- Imported paths are used in `fetch` only when you click **Send**, and only
  same-origin paths are intercepted.
- A malicious file can only do what the UI already does: define routes and
  values. Review a file before importing it into a shared profile.

## Related documents

- [Data persistence](./DATA_PERSISTENCE.md)
- [OpenAPI integration](./OPENAPI_INTEGRATION.md)
- [Express export](./EXPRESS_EXPORT.md)
- [API documentation](./API_DOCUMENTATION.md)
