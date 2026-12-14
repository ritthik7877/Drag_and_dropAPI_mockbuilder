import { faker } from '@faker-js/faker'
import { describe, expect, it } from 'vitest'
import { generateJson } from '../../src/lib/generateJson'
import type { FieldType, MockField } from '../../src/types'

let counter = 0
function field(type: FieldType, key: string, extra: Partial<MockField> = {}): MockField {
  counter += 1
  return {
    id: `field-${counter}`,
    key,
    type,
    mode: 'fixed',
    fixedValue: '',
    repeatCount: 3,
    children: [],
    ...extra,
  }
}

describe('generateJson', () => {
  it('returns an empty object for an empty field tree', () => {
    expect(generateJson([])).toEqual({})
  })

  it('maps fixed primitive values to their JSON types', () => {
    const json = generateJson([
      field('string', 'title', { fixedValue: 'Hello' }),
      field('number', 'count', { fixedValue: '42' }),
      field('boolean', 'enabled', { fixedValue: 'true' }),
      field('null', 'empty'),
      field('email', 'contact', { fixedValue: 'dev@example.com' }),
    ])

    expect(json).toEqual({
      title: 'Hello',
      count: 42,
      enabled: true,
      empty: null,
      contact: 'dev@example.com',
    })
  })

  it('falls back to 0 when a fixed number cannot be parsed', () => {
    expect(generateJson([field('number', 'value', { fixedValue: 'not-a-number' })])).toEqual({ value: 0 })
  })

  it('treats any boolean value other than "true" as false', () => {
    expect(generateJson([field('boolean', 'flag', { fixedValue: 'TRUE' })])).toEqual({ flag: true })
    expect(generateJson([field('boolean', 'flag', { fixedValue: 'yes' })])).toEqual({ flag: false })
  })

  it('builds nested objects recursively', () => {
    const address = field('object', 'address', {
      children: [
        field('string', 'street', { fixedValue: '221B Baker Street' }),
        field('string', 'city', { fixedValue: 'London' }),
        field('object', 'geo', {
          children: [
            field('number', 'lat', { fixedValue: '51.523' }),
            field('number', 'lng', { fixedValue: '-0.158' }),
          ],
        }),
      ],
    })

    expect(generateJson([address])).toEqual({
      address: {
        street: '221B Baker Street',
        city: 'London',
        geo: { lat: 51.523, lng: -0.158 },
      },
    })
  })

  it('repeats a single array child as an array of primitives', () => {
    const tags = field('array', 'tags', {
      repeatCount: 3,
      children: [field('string', 'tag', { fixedValue: 'api' })],
    })

    expect(generateJson([tags])).toEqual({ tags: ['api', 'api', 'api'] })
  })

  it('expands multiple array children into an array of objects', () => {
    const users = field('array', 'users', {
      repeatCount: 2,
      children: [
        field('uuid', 'id', { fixedValue: 'user-1' }),
        field('name', 'name', { fixedValue: 'Ritthik' }),
      ],
    })

    expect(generateJson([users])).toEqual({
      users: [
        { id: 'user-1', name: 'Ritthik' },
        { id: 'user-1', name: 'Ritthik' },
      ],
    })
  })

  it('uses random strings for arrays without children', () => {
    faker.seed(7)
    const json = generateJson([field('array', 'items', { repeatCount: 2 })])
    expect(json.items).toHaveLength(2)
    expect((json.items as string[]).every((item) => typeof item === 'string')).toBe(true)
  })

  it('clamps repeat counts to the supported 1..50 range', () => {
    const low = generateJson([field('array', 'low', { repeatCount: 0 })])
    expect(low.low).toHaveLength(1)
    const high = generateJson([field('array', 'high', { repeatCount: 500 })])
    expect(high.high).toHaveLength(50)
  })

  it('generates Faker values in random mode', () => {
    faker.seed(123)
    const json = generateJson([
      field('email', 'email', { mode: 'random' }),
      field('uuid', 'id', { mode: 'random' }),
      field('number', 'score', { mode: 'random' }),
      field('boolean', 'active', { mode: 'random' }),
      field('date', 'createdAt', { mode: 'random' }),
      field('name', 'name', { mode: 'random' }),
      field('image', 'avatar', { mode: 'random' }),
    ])

    expect(json.email).toMatch(/@/)
    expect(json.id).toMatch(/^[0-9a-f-]{36}$/i)
    expect(typeof json.score).toBe('number')
    expect(json.score).toBeGreaterThanOrEqual(0)
    expect(json.score).toBeLessThanOrEqual(1000)
    expect(typeof json.active).toBe('boolean')
    expect(new Date(String(json.createdAt)).toString()).not.toBe('Invalid Date')
    expect(typeof json.name).toBe('string')
    expect(String(json.avatar)).toMatch(/^https?:\/\//)
  })

  it('randomises each array item independently', () => {
    const ids = field('array', 'ids', {
      repeatCount: 5,
      children: [field('uuid', 'id', { mode: 'random' })],
    })
    const json = generateJson([ids])
    expect(new Set(json.ids as string[]).size).toBe(5)
  })

  it('keeps literal interpolation tokens for the Service Worker to resolve', () => {
    expect(generateJson([field('string', 'id', { fixedValue: '{{id}}' })])).toEqual({ id: '{{id}}' })
  })
})
