import { faker } from '@faker-js/faker'
import type { MockField } from '../types'

function parseFixedValue(field: MockField): unknown {
  if (field.type === 'number') {
    const parsed = Number(field.fixedValue)
    return Number.isFinite(parsed) ? parsed : 0
  }
  if (field.type === 'boolean') return field.fixedValue.toLowerCase() === 'true'
  if (field.type === 'null') return null
  return field.fixedValue
}

function randomValue(type: MockField['type']): unknown {
  switch (type) {
    case 'string': return faker.lorem.word()
    case 'number': return faker.number.int({ min: 0, max: 1000 })
    case 'boolean': return faker.datatype.boolean()
    case 'null': return null
    case 'date': return faker.date.past().toISOString()
    case 'email': return faker.internet.email()
    case 'name': return faker.person.fullName()
    case 'uuid': return faker.string.uuid()
    case 'image': return faker.image.url()
    default: return null
  }
}

function buildArrayItems(field: MockField): unknown[] {
  const children = field.children
  const count = Math.min(50, Math.max(1, Math.trunc(field.repeatCount) || 1))
  return Array.from({ length: count }, () => {
    if (!children.length) return randomValue('string')
    // One child yields an array of primitives (or of that child's shape);
    // multiple children yield an array of objects with one property per child.
    if (children.length === 1) return buildField(children[0])
    return Object.fromEntries(children.map((child) => [child.key, buildField(child)]))
  })
}

function buildField(field: MockField): unknown {
  if (field.type === 'object') {
    return Object.fromEntries(field.children.map((child) => [child.key, buildField(child)]))
  }
  if (field.type === 'array') return buildArrayItems(field)
  return field.mode === 'random' ? randomValue(field.type) : parseFixedValue(field)
}

/** Converts a visual field tree into the JSON document returned by a mock route. */
export function generateJson(fields: MockField[]): Record<string, unknown> {
  return Object.fromEntries(fields.map((field) => [field.key, buildField(field)]))
}
