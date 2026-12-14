# JSON Generation

`src/lib/generateJson.ts` converts the visual field tree into the object that is
shown in the preview and returned by the Service Worker. It is the single
implementation used by the preview, the worker bridge, OpenAPI export, and
Express export — they cannot drift.

## Field model

```ts
interface MockField {
  id: string
  key: string        // property name, or array item key
  type: FieldType
  mode: 'fixed' | 'random'
  fixedValue: string // always a string in the UI
  repeatCount: number
  children: MockField[]
}
```

`key` becomes an object property. For arrays, the key of the array field is the
root property; child keys only matter when there is more than one child
(array of objects).

## Supported types

| Type | Fixed output | Random output (Faker) |
| --- | --- | --- |
| `string` | The entered string | `faker.lorem.word()` |
| `number` | `Number(fixedValue)` or `0` | Integer 0–1000 |
| `boolean` | `true` only when value is `true` (case-insensitive) | Random boolean |
| `null` | `null` (value ignored) | `null` |
| `date` | The entered string | ISO string from `faker.date.past()` |
| `email` | The entered string | `faker.internet.email()` |
| `name` | The entered string | `faker.person.fullName()` |
| `uuid` | The entered string | `faker.string.uuid()` |
| `image` | The entered string | `faker.image.url()` |
| `object` | Object of children | Object of children |
| `array` | Array of generated children | Array of generated children |

`null`, `object`, and `array` do not expose a mode selector because a mode would
be meaningless: their shape is structural.

## Generation algorithm

```mermaid
flowchart TD
  Gen["generateJson(fields)"] --> Root["Object.fromEntries(fields.map(...))"]
  Root --> Build["buildField(field)"]
  Build --> Obj{"type === 'object'?"}
  Obj -- yes --> Object["Object.fromEntries(children.map(buildField))"]
  Obj -- no --> Arr{"type === 'array'?"}
  Arr -- yes --> Array["buildArrayItems(field)"]
  Arr -- no --> Mode{"mode === 'random'?"}
  Mode -- yes --> Faker["randomValue(type)"]
  Mode -- no --> Fixed["parseFixedValue(field)"]

  Array --> Count["count = clamp(repeatCount, 1, 50)"]
  Count --> Zero{"children.length"}
  Zero -- "0" --> Word["randomValue('string')"]
  Zero -- "1" --> One["buildField(child)"]
  Zero -- ">1" --> Many["object of every child"]
```

The function is pure apart from Faker's internal random state. It never mutates
the tree.

## Fixed value parsing

```ts
function parseFixedValue(field) {
  if (field.type === 'number') {
    const parsed = Number(field.fixedValue)
    return Number.isFinite(parsed) ? parsed : 0
  }
  if (field.type === 'boolean') return field.fixedValue.toLowerCase() === 'true'
  if (field.type === 'null') return null
  return field.fixedValue
}
```

- Empty number input → `0` (not `NaN`, which would serialise as `null`).
- `"TRUE"` → `true`; `"yes"` → `false`.
- `date`, `email`, `uuid`, and `image` fixed values stay strings. They are labels,
  not validated formats.
- `object` and `array` never reach this branch.

## Nested structures

```json
{
  "user": {
    "name": "Ritthik",
    "address": {
      "city": "Bengaluru",
      "geo": { "lat": 12.97, "lng": 77.59 }
    }
  }
}
```

Built from:

```text
object user
├── string name = "Ritthik"
└── object address
    ├── string city = "Bengaluru"
    └── object geo
        ├── number lat = 12.97
        └── number lng = 77.59
```

Depth is limited only by the UI and browser stack. Keep trees under ~20 levels
for readability.

## Arrays

There are two behaviours, chosen by the number of children:

### One child — array of values

```text
array tags (repeat 3)
└── string tag = "api"
```

```json
{ "tags": ["api", "api", "api"] }
```

An object child produces an array of objects:

```text
array users (repeat 2)
└── object user
    ├── string name = "A"
    └── string role = "dev"
```

```json
{ "users": [{ "name": "A", "role": "dev" }, { "name": "A", "role": "dev" }] }
```

### Multiple children — array of objects

```text
array users (repeat 4)
├── uuid id (random)
├── name name (random)
├── email email (random)
└── boolean active (random)
```

```json
{
  "users": [
    { "id": "…", "name": "…", "email": "…", "active": true }
  ]
}
```

Each item is generated independently, so random fields differ per item.

### No children — array of random words

```json
{ "items": ["voluptas", "quia", "rerum"] }
```

The repeat count is clamped to **1–50**, both in the UI and in the generator.

## Faker integration

```ts
import { faker } from '@faker-js/faker'
```

| Field | Faker call |
| --- | --- |
| string | `faker.lorem.word()` |
| number | `faker.number.int({ min: 0, max: 1000 })` |
| boolean | `faker.datatype.boolean()` |
| date | `faker.date.past().toISOString()` |
| email | `faker.internet.email()` |
| name | `faker.person.fullName()` |
| uuid | `faker.string.uuid()` |
| image | `faker.image.url()` |

Faker is bundled into the client. It does not call a network service; image URLs
point at an external placeholder host, which may be blocked by a CSP or offline
environment. Use a fixed URL when that matters.

### Determinism in tests

Import Faker directly and seed it:

```ts
import { faker } from '@faker-js/faker'
faker.seed(123)
```

The app does not seed Faker in production; each generation is fresh, which is
why the preview has a **Regenerate random values** button.

## Response interpolation

The generator leaves `{{param}}` tokens untouched. The Service Worker replaces
them after route matching:

```json
{ "id": "{{id}}", "owner": { "id": "{{id}}" } }
```

This separation is intentional:

- The page does not know which URL will be requested.
- The preview shows the template, making it clear where dynamic data comes from.
- One endpoint can serve many parameter values.

The OpenAPI and Express exports use the generated body **without**
interpolation. Document path parameters in the OpenAPI path template; the
Express example uses the literal `{{id}}` string unless you edit it.

## JSON serialisation

`JSON.stringify(value, null, 2)` is used for the preview and downloads. The
worker calls `JSON.stringify` without indentation for the HTTP body.

Edge cases:

- `undefined` never appears; every branch returns a concrete value.
- `NaN` is avoided by the number parser.
- Faker's date returns a `Date`, converted to ISO before stringification.
- Duplicate object keys collapse to the last value, as in JavaScript.

## Preview syntax highlighting

`JsonPreview` splits the serialised string with a regex that identifies keys,
strings, numbers, booleans, and nulls, then wraps each token in a span. It does
not use `dangerouslySetInnerHTML`, so a field key like `<img onerror=…>` is
rendered as text.

## Performance

- Generation is linear in the number of nodes × repeat counts.
- The preview memoises on the active endpoint object and a `nonce` (re-roll).
- A 50-item array of 10 fields generates 500 values per render; still well under
  a frame on modern hardware.
- Every save serialises the full workspace. If trees become very large, debounce
  or batch `saveEndpoints` — the current store writes on each action.

## Testing

`tests/json-generation/generateJson.test.ts` covers:

- fixed numbers, booleans, nulls, and strings;
- invalid number fallback;
- nested objects;
- arrays with one, many, and zero children;
- repeat clamping;
- Faker value formats;
- random values per array item;
- preservation of `{{param}}` tokens.

Add a test for every new `FieldType` or generator branch.

## Related documents

- [API mocking](./API_MOCKING.md)
- [Drag and drop](./DRAG_AND_DROP.md)
- [Import/export](./IMPORT_EXPORT.md)
- [Testing](./TESTING.md)
