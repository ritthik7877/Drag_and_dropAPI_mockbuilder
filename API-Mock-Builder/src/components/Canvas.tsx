import { DndContext, DragOverlay, useDroppable, type DragEndEvent, type DragStartEvent } from '@dnd-kit/core'
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { useState } from 'react'
import type { FieldType, MockField } from '../types'
import { useMockStore } from '../store/mockStore'
import { FieldNode } from './FieldNode'

export function Canvas() {
  const activeId = useMockStore((state) => state.activeId)
  const endpoint = useMockStore((state) => state.endpoints.find((item) => item.id === activeId))
  const addField = useMockStore((state) => state.addField)
  const moveField = useMockStore((state) => state.moveField)
  const [dragged, setDragged] = useState<MockField | null>(null)
  const { setNodeRef, isOver } = useDroppable({ id: 'canvas-drop' })

  const onDragStart = (event: DragStartEvent) => {
    const type = event.active.data.current?.type as FieldType | undefined
    if (type) setDragged({ id: 'drag-preview', key: type, type, mode: 'fixed', fixedValue: '', repeatCount: 3, children: [] })
  }

  const onDragEnd = (event: DragEndEvent) => {
    setDragged(null)
    const type = event.active.data.current?.type as FieldType | undefined
    if (type && event.over) {
      const parentId = event.over.id === 'canvas-drop' ? undefined : String(event.over.id)
      addField(type, parentId)
      return
    }
    if (event.over && event.active.id !== event.over.id) {
      moveField(String(event.active.id), String(event.over.id))
    }
  }

  return (
    <main className="panel canvas">
      <div className="canvas-heading">
        <h2>Response tree</h2>
        <span>{endpoint?.fields.length ?? 0} fields</span>
      </div>
      <DndContext onDragStart={onDragStart} onDragEnd={onDragEnd}>
        <div ref={setNodeRef} className={`canvas-drop ${isOver ? 'is-over' : ''}`}>
          <SortableContext items={endpoint?.fields.map((field) => field.id) ?? []} strategy={verticalListSortingStrategy}>
            {endpoint?.fields.map((field) => <FieldNode key={field.id} field={field} />)}
          </SortableContext>
          {!endpoint?.fields.length && <p className="empty-state">Drag a field here to begin</p>}
        </div>
        <DragOverlay>{dragged && <div className="drag-preview">{dragged.type}</div>}</DragOverlay>
      </DndContext>
    </main>
  )
}
