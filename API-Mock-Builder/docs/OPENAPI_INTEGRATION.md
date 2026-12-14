# OpenAPI Integration

API Mock Builder exports an **OpenAPI 3.0.3** document from the current
workspace. The export is one-way today: there is no OpenAPI importer.

## What the export does

`exportOpenApi(endpoints)` in `src/lib/exporters.ts`:

1. Groups endpoints by `path`.
2. Emits one path item per unique path, with one operation per method.
3. Generates a response example with `generateJson(endpoint.fields)` **at export
   time**.
4. Adds `summary`, `operationId`, `x-mock-delay-ms`, and a response per status
   code.

The file is downloaded as `openapi.yaml` (`application/yaml`).

## Document skeleton

```yaml
openapi: 3.0.3
info:
  title: API Mock Builder
  description: Mock endpoints exported from API Mock Builder.
  version: 1.0.0
servers:
  - url: http://localhost:3000
tags:
  - name: Mock endpoints
paths:
  '/api/users':
    get:
      summary: 'Users'
      operationId: 'get-users-0'
      x-mock-delay-ms: 250
      responses:
        '200':
          description: Mock response
          content:
            application/json:
              schema:
                type: object
              example: {"users":[{"id":"…","name":"…"}]}
```

Notes:

- `info`, `servers`, and `tags` are fixed; the export does not read them from
  the workspace.
- `servers[0].url` is `http://localhost:3000` to match the exported Express
  server. Change it if you host elsewhere.
- `operationId` is `${method}-${slug}-${index}` where `slug` comes from the
  endpoint name. The index keeps operations unique when names repeat.

## Path grouping

Two endpoints with the same path become one path item:

```ts
GET  /api/users  → 200 Users
POST /api/users  → 201 Create user
```

```yaml
paths:
  '/api/users':
    get:
      summary: 'Users'
      operationId: 'get-users-0'
      x-mock-delay-ms: 250
      responses:
        '200': { … }
    post:
      summary: 'Create user'
      operationId: 'post-create-user-1'
      x-mock-delay-ms: 320
      responses:
        '201': { … }
```

Without grouping, YAML would contain duplicate `'/api/users':` keys and most
parsers would silently keep only the last one. Grouping is covered by
`tests/integration/exporters.test.ts`.

### Duplicate methods on one path

The UI does not prevent two `GET` endpoints on `/api/users`. The export will
emit `get:` twice in the same path item, producing invalid YAML. Keep one
endpoint per method + path combination. (The worker itself resolves such
duplicates by registry order.)

## Dynamic paths

Parameter segments are preserved literally:

```yaml
'/api/users/{id}':
```

The exporter does **not** rewrite `:id` to `{id}`. This is important:

- `generateJson` output keeps `{{id}}` tokens.
- OpenAPI path templating expects `{id}`.
- Rename the path in the YAML after export if your tooling validates
  templating:

```yaml
paths:
  '/api/users/{id}':
    get:
      parameters:
        - name: id
          in: path
          required: true
          schema: { type: string }
```

A future enhancement would map `:param` → `{param}` and emit `parameters`
automatically; the current exporter is intentionally minimal.

## Response examples

The `example` value is compact JSON generated from the field tree:

```yaml
example: {"id":"{{id}}","name":"Ritthik R B","role":"Developer"}
```

Consequences:

- Random fields are materialised once at export time. Re-export for new values.
- `{{param}}` tokens remain, because the exporter does not know the request
  URL. Replace them with a representative value if the consumer does not
  understand the token.
- Arrays reflect `repeatCount` (clamped 1–50), so an example can be large. Edit
  the YAML if you need a compact example.
- The schema is always `type: object`, even when the real response is an array
  at the root (which cannot happen with the current field model — the root is
  always an object keyed by fields).
- There are no property schemas. The example is the documentation.

## Status codes and delays

Each endpoint contributes its own response status:

```yaml
responses:
  '201':
    description: Mock response
```

Delays are vendor extensions:

```yaml
x-mock-delay-ms: 320
```

This is not a standard OpenAPI field, but `x-` extensions are allowed and tools
ignore them gracefully. It preserves the latency information for reviewers.

## YAML escaping

Paths and summaries are single-quoted, and embedded single quotes are doubled:

```ts
function yamlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`
}
```

```yaml
'/api/it''s': {}
```

This is valid YAML. Paths containing `:` or `#` are safe because of the quoting.
JSON examples are emitted inline and do not need quoting; JSON is valid YAML
flow content.

## Validating the output

```bash
npx @redocly/cli lint openapi.yaml
# or
npx swagger-cli validate openapi.yaml
```

Common lint findings and their causes:

| Finding | Cause | Resolution |
| --- | --- | --- |
| Duplicate keys | Same method on the same path twice | Remove or rename one endpoint. |
| Path parameters not declared | `:id` not converted to `{id}` | Rewrite the path and add `parameters`. |
| Missing `responses` | Never — every operation emits one | — |
| No `requestBody` | The exporter does not model request bodies | Add manually. |
| `example` is not under `examples` | Inline `example` is valid, but style rules may differ | Adjust to your style guide. |

## Viewing the document

```bash
npx @redocly/cli preview-docs openapi.yaml
npx swagger-ui-watcher openapi.yaml
```

Or paste it into [editor.swagger.io](https://editor.swagger.io/).

## Using the document

- **Contract review** — commit `openapi.yaml` next to the frontend so reviewers
  see the agreed shape.
- **Client generation** — `openapi-generator` or `orval` can produce types from
  the operations, though the schemas are currently untyped.
- **Mock servers** — tools such as Prism can serve the examples.
- **Documentation portals** — Redoc or Scalar render the YAML.

## Round-trip limitation

There is no OpenAPI → workspace import. Importing an OpenAPI document would need:

1. a YAML parser in the browser;
2. path and operation iteration;
3. schema → `MockField` inference (types, arrays, nested objects);
4. handling of `$ref`, `oneOf`, formats, and examples;
5. a merge strategy for existing endpoints.

None of that is implemented. The workspace JSON format is the supported
round-trip format.

## Testing

`tests/integration/exporters.test.ts` asserts:

- the document starts with `openapi: 3.0.3`;
- a path item and operation are present;
- status codes and `x-mock-delay-ms` are emitted;
- same-path operations merge into one path item;
- single quotes are escaped;
- an empty workspace still produces a valid `paths:` block.

Extend those tests when changing the exporter.

## Related documents

- [Express export](./EXPRESS_EXPORT.md)
- [Import/export](./IMPORT_EXPORT.md)
- [API mocking](./API_MOCKING.md)
- [JSON generation](./JSON_GENERATION.md)
