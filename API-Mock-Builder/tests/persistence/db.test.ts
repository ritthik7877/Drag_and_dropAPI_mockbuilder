// @vitest-environment node
import { IDBFactory } from 'fake-indexeddb'
import { beforeEach, describe, expect, it } from 'vitest'
import { loadEndpoints, saveEndpoints } from '../../src/lib/db'
import type { MockEndpoint } from '../../src/types'

function endpoint(id: string, name: string, path = `/api/${id}`): MockEndpoint {
  return {
    id,
    name,
    method: 'GET',
    path,
    statusCode: 200,
    delayMs: 0,
    enabled: true,
    fields: [],
  }
}

describe('IndexedDB persistence', () => {
  beforeEach(() => {
    globalThis.indexedDB = new IDBFactory()
  })

  it('returns an empty list when nothing has been saved', async () => {
    await expect(loadEndpoints()).resolves.toEqual([])
  })

  it('round-trips endpoints and strips persistence metadata', async () => {
    const endpoints = [endpoint('a', 'Users'), endpoint('b', 'Products')]
    await saveEndpoints(endpoints)

    const loaded = await loadEndpoints()
    expect(loaded).toEqual(endpoints)
    expect(loaded[0]).not.toHaveProperty('_order')
  })

  it('preserves the visual order of endpoints across reloads', async () => {
    await saveEndpoints([
      endpoint('zzz', 'Third'),
      endpoint('aaa', 'First'),
      endpoint('mmm', 'Second'),
    ])

    const loaded = await loadEndpoints()
    expect(loaded.map((item) => item.name)).toEqual(['Third', 'First', 'Second'])
  })

  it('replaces the previous snapshot instead of appending', async () => {
    await saveEndpoints([endpoint('a', 'Users'), endpoint('b', 'Products')])
    await saveEndpoints([endpoint('c', 'Orders')])

    const loaded = await loadEndpoints()
    expect(loaded).toHaveLength(1)
    expect(loaded[0].name).toBe('Orders')
  })

  it('persists nested field trees without losing children', async () => {
    const withFields = endpoint('a', 'Nested')
    withFields.fields = [{
      id: 'field-root',
      key: 'address',
      type: 'object',
      mode: 'fixed',
      fixedValue: '',
      repeatCount: 3,
      children: [{
        id: 'field-child',
        key: 'city',
        type: 'string',
        mode: 'fixed',
        fixedValue: 'Bengaluru',
        repeatCount: 3,
        children: [],
      }],
    }]

    await saveEndpoints([withFields])
    await expect(loadEndpoints()).resolves.toEqual([withFields])
  })
})
