import { useDraggable } from '@dnd-kit/core'
import { FIELD_TYPES, type FieldType } from '../types'
import { useMockStore } from '../store/mockStore'

const icons: Record<FieldType, string> = {
  string: 'Aa', number: '#', boolean: '0/1', null: '∅', date: 'D',
  email: '@', name: 'N', uuid: 'U', image: 'IMG', object: '{}', array: '[]',
}

function PaletteItem({ type }: { type: FieldType }) {
  const { attributes, listeners, setNodeRef } = useDraggable({ id: `palette-${type}`, data: { type } })
  const addField = useMockStore((state) => state.addField)
  return (
    <button
      ref={setNodeRef}
      type="button"
      {...listeners}
      {...attributes}
      onDoubleClick={() => addField(type)}
      className="palette-item"
      title="Drag to canvas or double-click"
    >
      <span>{icons[type]}</span>{type}
    </button>
  )
}

export function Palette() {
  return (
    <aside className="panel palette">
      <h2>Field palette</h2>
      <p>Drag fields to the canvas</p>
      <div className="palette-grid">
        {FIELD_TYPES.map((type) => <PaletteItem key={type} type={type} />)}
      </div>
    </aside>
  )
}
