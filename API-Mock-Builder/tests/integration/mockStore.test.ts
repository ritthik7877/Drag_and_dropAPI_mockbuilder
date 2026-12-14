import { beforeEach, describe, expect, it } from 'vitest'
import { useMockStore } from '../../src/store/mockStore'
import type { FieldType, MockEndpoint, MockField } from '../../src/types'

function field(type: FieldType, key: string, children: MockField[] = []): MockField {
  return {
    id: `id-${key}`,
    key,
    type,
    mode: 'fixed',
    fixedValue: '',
    repeatCount: 2,
    children,
  }
}

function endpoint(fields: MockField[]): MockEndpoint {
  return {
    id: 'endpoint-1',
    name: 'Users',
    method: 'GET',
    path: '/api/users',
    statusCode: 200,
    delayMs: 0,
    enabled: true,
    fields,
  }
}

function seed(fields: MockField[]) {
  const value = endpoint(fields)
  useMockStore.setState({ endpoints: [value], activeId: value.id, logs: [], hydrated: true })
  return value
}

describe('Zustand store field operations', () => {
  beforeEach(() => {
    useMockStore.setState({ endpoints: [], activeId: null, logs: [], hydrated: false })
  })

  it('reorders top-level fields', () => {
    seed([field('string', 'a'), field('string', 'b'), field('string', 'c')])
    useMockStore.getState().moveField('id-c', 'id-a')

    expect(useMockStore.getState().endpoints[0].fields.map((item) => item.key)).toEqual(['c', 'a', 'b'])
  })

  it('reorders nested siblings without moving them to the root', () => {
    seed([field('object', 'root', [field('string', 'one'), field('string', 'two')]), field('string', 'other')])
    useMockStore.getState().moveField('id-two', 'id-one')

    const [root, other] = useMockStore.getState().endpoints[0].fields
    expect(other.key).toBe('other')
    expect(root.children.map((item) => item.key)).toEqual(['two', 'one'])
    expect(useMockStore.getState().endpoints[0].fields).toHaveLength(2)
  })

  it('moves a nested field out next to a root target', () => {
    seed([field('object', 'root', [field('string', 'nested')]), field('string', 'target')])
    useMockStore.getState().moveField('id-nested', 'id-target')

    const [root, nested, target] = useMockStore.getState().endpoints[0].fields
    expect(root.children).toEqual([])
    expect(nested.key).toBe('nested')
    expect(target.key).toBe('target')
  })

  it('updates nested fields by id', () => {
    seed([field('object', 'root', [field('string', 'city')])])
    useMockStore.getState().updateField('id-city', { fixedValue: 'Bengaluru' })

    expect(useMockStore.getState().endpoints[0].fields[0].children[0].fixedValue).toBe('Bengaluru')
  })

  it('adds a field into a nested container', () => {
    seed([field('object', 'root')])
    useMockStore.getState().addField('email', 'id-root')

    const added = useMockStore.getState().endpoints[0].fields[0].children[0]
    expect(added.type).toBe('email')
    expect(added.key).toBe('field')
  })

  it('deletes nested fields recursively', () => {
    seed([field('object', 'root', [field('string', 'nested')])])
    useMockStore.getState().deleteField('id-nested')

    expect(useMockStore.getState().endpoints[0].fields[0].children).toEqual([])
  })
})

describe('Zustand store endpoint and log operations', () => {
  beforeEach(() => {
    useMockStore.setState({ endpoints: [], activeId: null, logs: [], hydrated: false })
  })

  it('imports endpoints and activates the first one', () => {
    const first = endpoint([])
    const second = { ...endpoint([]), id: 'endpoint-2', name: 'Products' }
    useMockStore.getState().importEndpoints([first, second])

    expect(useMockStore.getState().endpoints).toHaveLength(2)
    expect(useMockStore.getState().activeId).toBe('endpoint-1')
  })

  it('creates, duplicates, and deletes endpoints', () => {
    seed([])
    useMockStore.getState().addEndpoint()
    expect(useMockStore.getState().endpoints).toHaveLength(2)

    useMockStore.getState().duplicateEndpoint('endpoint-1')
    expect(useMockStore.getState().endpoints).toHaveLength(3)
    expect(useMockStore.getState().endpoints.at(-1)?.name).toBe('Users Copy')

    useMockStore.getState().deleteEndpoint('endpoint-1')
    expect(useMockStore.getState().endpoints.some((item) => item.id === 'endpoint-1')).toBe(false)
  })

  it('keeps only the 50 most recent request logs', () => {
    for (let index = 0; index < 55; index += 1) {
      useMockStore.getState().addLog({
        id: String(index),
        method: 'GET',
        path: '/api/users',
        status: 200,
        durationMs: index,
        timestamp: new Date().toISOString(),
      })
    }

    const logs = useMockStore.getState().logs
    expect(logs).toHaveLength(50)
    expect(logs[0].id).toBe('54')
    expect(logs.at(-1)?.id).toBe('5')
  })
})
