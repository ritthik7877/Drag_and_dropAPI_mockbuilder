import { useSortable, SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Plus, Trash2 } from 'lucide-react'
import type { MockField } from '../types'
import { useMockStore } from '../store/mockStore'

interface Props {
  field: MockField
  depth?: number
}

export function FieldNode({ field, depth = 0 }: Props) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: field.id })
  const updateField = useMockStore((state) => state.updateField)
  const deleteField = useMockStore((state) => state.deleteField)
  const addField = useMockStore((state) => state.addField)
  const style = { transform: CSS.Transform.toString(transform), transition, marginLeft: depth * 18 }
  const container = field.type === 'object' || field.type === 'array'

  return (
    <div ref={setNodeRef} style={style} className="field-node">
      <div className="field-row">
        <button type="button" className="icon-button" aria-label="Drag field" {...attributes} {...listeners}>
          <GripVertical size={16} />
        </button>
        <input
          aria-label="Field key"
          value={field.key}
          onChange={(event) => updateField(field.id, { key: event.target.value })}
          className="key-input"
        />
        <span className="type-chip">{field.type}</span>
        {field.type !== 'object' && field.type !== 'array' && (
          <select
            value={field.mode}
            onChange={(event) => updateField(field.id, { mode: event.target.value as MockField['mode'] })}
          >
            <option value="fixed">Fixed</option>
            <option value="random">Random</option>
          </select>
        )}
        {field.mode === 'fixed' && field.type !== 'object' && field.type !== 'array' && field.type !== 'null' && (
          <input
            aria-label="Fixed value"
            value={field.fixedValue}
            onChange={(event) => updateField(field.id, { fixedValue: event.target.value })}
            className="value-input"
          />
        )}
        {field.type === 'array' && (
          <label className="repeat-label">
            Repeat
            <input
              type="number"
              min="1"
              max="50"
              value={field.repeatCount}
              onChange={(event) => updateField(field.id, { repeatCount: Math.min(50, Math.max(1, Number(event.target.value))) })}
            />
          </label>
        )}
        <button type="button" className="icon-button danger" aria-label="Delete field" onClick={() => deleteField(field.id)}>
          <Trash2 size={16} />
        </button>
      </div>
      {container && (
        <div className="field-children">
          <SortableContext items={field.children.map((child) => child.id)} strategy={verticalListSortingStrategy}>
            {field.children.map((child) => <FieldNode key={child.id} field={child} depth={depth + 1} />)}
          </SortableContext>
          <button type="button" className="add-child" onClick={() => addField('string', field.id)}>
            <Plus size={14} /> Add child
          </button>
        </div>
      )}
    </div>
  )
}
