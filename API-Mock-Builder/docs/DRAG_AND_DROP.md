# Drag-and-Drop Architecture

## Why dnd-kit

The response tree is nested, editable, and reorderable. dnd-kit was chosen over
the HTML5 Drag and Drop API because it:

- works with pointer, touch, and keyboard sensors;
- supports a custom drag overlay;
- exposes sortable transforms without moving DOM nodes;
- allows nested `SortableContext`s;
- keeps accessibility attributes (`attributes`, `listeners`) explicit.

The application uses three packages:

| Package | Use |
| --- | --- |
| `@dnd-kit/core` | `DndContext`, `useDraggable`, `useDroppable`, `DragOverlay` |
| `@dnd-kit/sortable` | `SortableContext`, `useSortable`, `verticalListSortingStrategy` |
| `@dnd-kit/utilities` | `CSS.Transform.toString` |

## Interaction model

There are two drag sources and one drop surface:

| Source | Identifier | Payload |
| --- | --- | --- |
| Palette item | `palette-${type}` | `data.current.type` |
| Existing field | field UUID | no `type` in `data` |
| Canvas | droppable `canvas-drop` | root-level drop |
| Container field | field UUID | child drop target |

A drop on `canvas-drop` appends to the root. A drop on a field UUID appends to
that field's children (palette source) or reorders before that field (existing
source).

## Field palette workflow

```mermaid
flowchart LR
  Palette["Palette item<br/>useDraggable"] --> Drag["DragOverlay shows type"]
  Drag --> Canvas["Canvas droppable"]
  Canvas -->|"over canvas-drop"| Root["addField(type) at root"]
  Canvas -->|"over container id"| Child["addField(type, parentId)"]
  Palette -->|"double-click"| Root
```

Every palette item is also a button. Double-clicking it appends a field to the
root of the active endpoint, which is the keyboard/touch-friendly alternative to
precise dragging.

## Field creation workflow

```mermaid
sequenceDiagram
  participant P as Palette
  participant C as Canvas
  participant S as Store
  participant T as Tree

  P->>C: onDragStart (data.type)
  C->>C: setDragged(preview field)
  P->>C: onDragEnd over target
  C->>S: addField(type, parentId?)
  S->>S: createField(type)
  alt parentId provided
    S->>T: insertField(fields, parentId, field)
  else root drop
    S->>T: [...active.fields, field]
  end
  S-->>C: updated endpoint
  C->>C: setDragged(null)
```

A palette drag never mutates state on `onDragStart`; the preview exists only in
`DragOverlay`. State changes once, on drop.

## Field reordering workflow

```mermaid
flowchart TD
  Start["onDragEnd"] --> HasType{"palette type?"}
  HasType -- yes --> Create["create field (see above)"]
  HasType -- no --> Same{"active.id === over.id?"}
  Same -- yes --> Stop["stop"]
  Same -- no --> Exists{"both ids exist?"}
  Exists -- no --> Stop
  Exists -- yes --> Detach["detachField(activeId)"]
  Detach --> Insert["insertBefore(overId, detached)"]
  Insert --> Found{"target found?"}
  Found -- yes --> Save["updateEndpoint(new tree)"]
  Found -- no --> Append["append at root"]
  Append --> Save
```

`moveField` used to splice at the root, which silently promoted nested fields.
The current implementation detaches from any depth and inserts before the
target **inside the target's parent**, so nested siblings stay nested.

### Sortable contexts

`Canvas` wraps top-level fields in a `SortableContext`. `FieldNode` wraps the
children of every object/array in another `SortableContext`. Nested contexts
are required for dnd-kit to measure and animate siblings correctly; without
them, dragging a nested row can produce unstable transforms.

## Nested JSON field workflow

```mermaid
flowchart LR
  Drop["Drop palette type on an object/array row"] --> Store["addField(type, parentId)"]
  Store --> Insert["insertField recurses to parent"]
  Insert --> Node["New child appended"]
  Node --> Render["FieldNode renders at depth + 1"]
  Render --> Preview["generateJson nests the value"]
```

Objects and arrays both render a **Add child** button. Clicking it adds a
`string` child directly, which is faster than a second drag.

Recommended shapes:

| Goal | Structure |
| --- | --- |
| Object with two properties | `object` → children `name`, `email` |
| Array of strings | `array` → one `string` child |
| Array of objects | `array` → two or more children |
| Array of arrays | `array` → one `array` child |

## Array generation workflow

```mermaid
flowchart TD
  Array["Field type = array"] --> Count["repeatCount clamped 1..50"]
  Count --> Children{"children.length"}
  Children -- "0" --> Random["Faker random string per item"]
  Children -- "1" --> Single["buildField(child) per item"]
  Children -- ">1" --> Multi["Object.fromEntries(children) per item"]
  Random --> Out["JSON array"]
  Single --> Out
  Multi --> Out
```

The repeat count is edited inline on the row. The input enforces `min=1`,
`max=50`, and the generator clamps again, so imported or hand-edited data
cannot produce an unbounded array.

## Drag overlay

While dragging a palette item, `Canvas` stores a synthetic preview field in
component state and renders its type inside `<DragOverlay>`. Existing fields are
dragged without an overlay; dnd-kit moves the sortable node itself.

## Accessibility

- The drag handle is a real `<button>` with `aria-label="Drag field"` and
  receives dnd-kit's `attributes` and `listeners`.
- Palette items are buttons and support double-click insertion.
- Keyboard dragging is provided by dnd-kit's default keyboard sensor when the
  handle is focused (space to lift, arrows to move, space to drop).
- Delete and endpoint actions are labelled buttons with visible focus rings.

## Known limitations

| Limitation | Workaround |
| --- | --- |
| Dragging an existing field *into* a container is not supported; drops reorder before the target. | Use the container's **Add child** button or drag a new field from the palette. |
| Dragging a parent onto its own descendant detaches the parent and appends it at root. | Avoid dropping a container on its children. |
| Reordering is vertical-only. | This matches the list UI; no cross-axis sorting is needed. |
| No multi-select drag. | Move fields individually. |
| The canvas does not auto-scroll on very long trees. | Collapse by deleting or use the JSON export for bulk edits. |

These limits are deliberate: the tree is a response designer, not a general
node editor.

## Debugging tips

1. Add a temporary `console.log(event.active.id, event.over?.id)` in
   `Canvas.onDragEnd`.
2. Confirm both IDs are UUIDs or `canvas-drop`.
3. Verify a container's children are wrapped in a `SortableContext` if nested
   animation is wrong.
4. Check that you are not reusing a field `id` in imported data. Duplicate IDs
   break sorting and React keys.

## Related documents

- [JSON generation](./JSON_GENERATION.md)
- [State management](./STATE_MANAGEMENT.md)
- [Technical architecture](./TECHNICAL_ARCHITECTURE.md)
