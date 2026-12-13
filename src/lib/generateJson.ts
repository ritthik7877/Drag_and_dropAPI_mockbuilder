import { faker } from '@faker-js/faker'
import type { MockField } from '../types'

function parseFixedValue(field: MockField): unknown {
  if (field.type === 'number') return Number(field.fixedValue)
  if (field.type === 'boolean') return field.fixedValue.toLowerCase() === 'true'
  if (field.type === 'null') return null
  if (field.type === 'object') return {}
  if (field.type === 'array') return []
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

function buildField(field: MockField): unknown {
  if (field.type === 'object') {
    return Object.fromEntries(field.children.map((child) => [child.key, buildField(child)]))
  }
  if (field.type === 'array') {
    const item = field.children[0]
    return Array.from({ length: field.repeatCount }, () => item ? buildField(item) : randomValue('string'))
  }
  return field.mode === 'random' ? randomValue(field.type) : parseFixedValue(field)
}

export function generateJson(fields: MockField[]): Record<string, unknown> {
  return Object.fromEntries(fields.map((field) => [field.key, buildField(field)]))
}
