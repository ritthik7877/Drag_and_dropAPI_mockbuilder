export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'DELETE'
export type FieldType = 'string' | 'number' | 'boolean' | 'null' | 'date' | 'email' | 'name' | 'uuid' | 'image' | 'object' | 'array'
export type FieldMode = 'fixed' | 'random'

export interface MockField {
  id: string
  key: string
  type: FieldType
  mode: FieldMode
  fixedValue: string
  repeatCount: number
  children: MockField[]
}

export interface MockEndpoint {
  id: string
  name: string
  method: HttpMethod
  path: string
  statusCode: number
  delayMs: number
  enabled: boolean
  fields: MockField[]
}

export interface RequestLog {
  id: string
  method: HttpMethod
  path: string
  status: number
  durationMs: number
  timestamp: string
}

export const FIELD_TYPES: FieldType[] = [
  'string', 'number', 'boolean', 'null', 'date', 'email', 'name', 'uuid', 'image', 'object', 'array',
]
