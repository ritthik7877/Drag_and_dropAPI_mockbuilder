import { create } from 'zustand'
import type { FieldType, MockEndpoint, MockField, RequestLog } from '../types'
import { loadEndpoints, saveEndpoints } from '../lib/db'

const makeId = (): string => crypto.randomUUID()

export function createField(type: FieldType, key = 'field'): MockField {
  return {
    id: makeId(),
    key,
    type,
    mode: 'fixed',
    fixedValue: type === 'boolean' ? 'true' : type === 'number' ? '0' : '',
    repeatCount: 3,
    children: [],
  }
}

const defaultEndpoint = (): MockEndpoint => ({
  id: makeId(),
  name: 'Users',
  method: 'GET',
  path: '/api/users',
  statusCode: 200,
  delayMs: 0,
  enabled: true,
  fields: [
    { ...createField('string', 'message'), fixedValue: 'Hello from API Mock Builder' },
  ],
})

interface MockStore {
  endpoints: MockEndpoint[]
  activeId: string | null
  logs: RequestLog[]
  hydrated: boolean
  hydrate: () => Promise<void>
  addEndpoint: () => void
  duplicateEndpoint: (id: string) => void
  deleteEndpoint: (id: string) => void
  updateEndpoint: (id: string, patch: Partial<MockEndpoint>) => void
  setActive: (id: string) => void
  addField: (type: FieldType, parentId?: string) => void
  updateField: (id: string, patch: Partial<MockField>) => void
  deleteField: (id: string) => void
  moveField: (activeId: string, overId: string) => void
  addLog: (log: RequestLog) => void
  importEndpoints: (endpoints: MockEndpoint[]) => void
}

function updateFields(fields: MockField[], id: string, patch: Partial<MockField>): MockField[] {
  return fields.map((field) => field.id === id
    ? { ...field, ...patch }
    : { ...field, children: updateFields(field.children, id, patch) })
}

function removeField(fields: MockField[], id: string): MockField[] {
  return fields.filter((field) => field.id !== id).map((field) => ({
    ...field,
    children: removeField(field.children, id),
  }))
}

function findField(fields: MockField[], id: string): MockField | undefined {
  for (const field of fields) {
    if (field.id === id) return field
    const child = findField(field.children, id)
    if (child) return child
  }
  return undefined
}

function insertField(fields: MockField[], parentId: string, field: MockField): MockField[] {
  return fields.map((item) => item.id === parentId
    ? { ...item, children: [...item.children, field] }
    : { ...item, children: insertField(item.children, parentId, field) })
}

/** Removes a field from any depth of the tree and returns the detached node. */
function detachField(fields: MockField[], id: string): { fields: MockField[]; detached?: MockField } {
  const next: MockField[] = []
  let detached: MockField | undefined
  for (const field of fields) {
    if (field.id === id) {
      detached = field
      continue
    }
    const childResult = detachField(field.children, id)
    if (childResult.detached) detached = childResult.detached
    next.push(childResult.detached ? { ...field, children: childResult.fields } : field)
  }
  return { fields: next, detached }
}

/** Inserts a field immediately before the target, preserving the target's parent. */
function insertBefore(fields: MockField[], targetId: string, field: MockField): { fields: MockField[]; inserted: boolean } {
  const index = fields.findIndex((item) => item.id === targetId)
  if (index >= 0) {
    const next = [...fields]
    next.splice(index, 0, field)
    return { fields: next, inserted: true }
  }
  let inserted = false
  const next = fields.map((item) => {
    if (inserted) return item
    const childResult = insertBefore(item.children, targetId, field)
    if (!childResult.inserted) return item
    inserted = true
    return { ...item, children: childResult.fields }
  })
  return { fields: next, inserted }
}

function persist(endpoints: MockEndpoint[]): void {
  void saveEndpoints(endpoints)
}

export const useMockStore = create<MockStore>((set, get) => ({
  endpoints: [],
  activeId: null,
  logs: [],
  hydrated: false,
  hydrate: async () => {
    try {
      const endpoints = await loadEndpoints()
      const resolved = endpoints.length ? endpoints : [defaultEndpoint()]
      set({ endpoints: resolved, activeId: resolved[0].id, hydrated: true })
      persist(resolved)
    } catch (error) {
      console.error('Failed to load endpoints from IndexedDB', error)
      const fallback = [defaultEndpoint()]
      set({ endpoints: fallback, activeId: fallback[0].id, hydrated: true })
    }
  },
  addEndpoint: () => {
    const endpoint = defaultEndpoint()
    endpoint.name = 'New Endpoint'
    endpoint.path = '/api/new'
    endpoint.fields = []
    const endpoints = [...get().endpoints, endpoint]
    set({ endpoints, activeId: endpoint.id })
    persist(endpoints)
  },
  duplicateEndpoint: (id) => {
    const source = get().endpoints.find((endpoint) => endpoint.id === id)
    if (!source) return
    const copy = structuredClone(source)
    copy.id = makeId()
    copy.name = `${source.name} Copy`
    const endpoints = [...get().endpoints, copy]
    set({ endpoints, activeId: copy.id })
    persist(endpoints)
  },
  deleteEndpoint: (id) => {
    const endpoints = get().endpoints.filter((endpoint) => endpoint.id !== id)
    set({ endpoints, activeId: endpoints[0]?.id ?? null })
    persist(endpoints)
  },
  updateEndpoint: (id, patch) => {
    const endpoints = get().endpoints.map((endpoint) => endpoint.id === id ? { ...endpoint, ...patch } : endpoint)
    set({ endpoints })
    persist(endpoints)
  },
  setActive: (id) => set({ activeId: id }),
  addField: (type, parentId) => {
    const active = get().endpoints.find((endpoint) => endpoint.id === get().activeId)
    if (!active) return
    const field = createField(type)
    const fields = parentId
      ? insertField(active.fields, parentId, field)
      : [...active.fields, field]
    get().updateEndpoint(active.id, { fields })
  },
  updateField: (id, patch) => {
    const active = get().endpoints.find((endpoint) => endpoint.id === get().activeId)
    if (!active) return
    get().updateEndpoint(active.id, { fields: updateFields(active.fields, id, patch) })
  },
  deleteField: (id) => {
    const active = get().endpoints.find((endpoint) => endpoint.id === get().activeId)
    if (!active) return
    get().updateEndpoint(active.id, { fields: removeField(active.fields, id) })
  },
  moveField: (activeId, overId) => {
    const active = get().endpoints.find((endpoint) => endpoint.id === get().activeId)
    if (!active || activeId === overId) return
    if (!findField(active.fields, activeId) || !findField(active.fields, overId)) return
    const { fields: withoutSource, detached } = detachField(active.fields, activeId)
    if (!detached) return
    const { fields: moved, inserted } = insertBefore(withoutSource, overId, detached)
    get().updateEndpoint(active.id, { fields: inserted ? moved : [...withoutSource, detached] })
  },
  addLog: (log) => set({ logs: [log, ...get().logs].slice(0, 50) }),
  importEndpoints: (endpoints) => {
    set({ endpoints, activeId: endpoints[0]?.id ?? null })
    persist(endpoints)
  },
}))
