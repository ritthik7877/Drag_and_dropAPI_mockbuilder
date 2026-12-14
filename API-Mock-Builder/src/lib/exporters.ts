import { generateJson } from './generateJson'
import { FIELD_TYPES, type FieldType, type HttpMethod, type MockEndpoint, type MockField } from '../types'

const METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'DELETE']

export function downloadFile(name: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function yamlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`
}

function operationId(endpoint: MockEndpoint, index: number): string {
  const slug = endpoint.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'endpoint'
  return `${endpoint.method.toLowerCase()}-${slug}-${index}`
}

/**
 * Produces an OpenAPI 3.0.3 document. Endpoints that share a path are merged
 * into a single path item so the generated YAML never contains duplicate keys.
 */
export function exportOpenApi(endpoints: MockEndpoint[]): string {
  const byPath = new Map<string, MockEndpoint[]>()
  endpoints.forEach((endpoint) => {
    const list = byPath.get(endpoint.path) ?? []
    list.push(endpoint)
    byPath.set(endpoint.path, list)
  })

  const paths = [...byPath.entries()].map(([path, operations]) => {
    const methods = operations.map((endpoint, index) => {
      const response = generateJson(endpoint.fields)
      return [
        `    ${endpoint.method.toLowerCase()}:`,
        `      summary: ${yamlString(endpoint.name)}`,
        `      operationId: ${yamlString(operationId(endpoint, index))}`,
        `      x-mock-delay-ms: ${endpoint.delayMs}`,
        `      responses:`,
        `        '${endpoint.statusCode}':`,
        `          description: Mock response`,
        `          content:`,
        `            application/json:`,
        `              schema:`,
        `                type: object`,
        `              example: ${JSON.stringify(response)}`,
      ].join('\n')
    })
    return [`  ${yamlString(path)}:`, ...methods].join('\n')
  })

  return [
    'openapi: 3.0.3',
    'info:',
    '  title: API Mock Builder',
    '  description: Mock endpoints exported from API Mock Builder.',
    '  version: 1.0.0',
    'servers:',
    '  - url: http://localhost:3000',
    'tags:',
    '  - name: Mock endpoints',
    'paths:',
    paths.join('\n'),
    '',
  ].join('\n')
}

/** Generates a standalone Express server that replays every endpoint. */
export function exportExpressServer(endpoints: MockEndpoint[]): string {
  const routes = endpoints.map((endpoint) => {
    const body = JSON.stringify(generateJson(endpoint.fields))
    return [
      `// ${endpoint.method} ${endpoint.path} — ${endpoint.name}`,
      `app.${endpoint.method.toLowerCase()}(${JSON.stringify(endpoint.path)}, (_req, res) => {`,
      `  setTimeout(() => res.status(${endpoint.statusCode}).json(${body}), ${endpoint.delayMs})`,
      `})`,
    ].join('\n')
  })

  return [
    "const express = require('express')",
    '',
    'const app = express()',
    'app.use(express.json())',
    '',
    routes.join('\n\n'),
    '',
    'app.use((_req, res) => res.status(404).json({ error: "Mock endpoint not found" }))',
    '',
    'const port = process.env.PORT || 3000',
    "app.listen(port, () => console.log(`Mock server running on http://localhost:${port}`))",
    '',
  ].join('\n')
}

function isField(value: unknown): value is MockField {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<MockField>
  return typeof candidate.id === 'string'
    && typeof candidate.key === 'string'
    && typeof candidate.type === 'string'
    && FIELD_TYPES.includes(candidate.type as FieldType)
    && Array.isArray(candidate.children)
}

function isEndpoint(value: unknown): value is MockEndpoint {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<MockEndpoint>
  return typeof candidate.id === 'string'
    && typeof candidate.name === 'string'
    && typeof candidate.path === 'string'
    && typeof candidate.method === 'string'
    && METHODS.includes(candidate.method as HttpMethod)
    && typeof candidate.statusCode === 'number'
    && typeof candidate.delayMs === 'number'
    && typeof candidate.enabled === 'boolean'
    && Array.isArray(candidate.fields)
    && candidate.fields.every(isField)
}

/** Reads a previously exported `mock-api.json` file and validates its shape. */
export async function importMockFile(file: File): Promise<MockEndpoint[]> {
  let parsed: unknown
  try {
    parsed = JSON.parse(await file.text())
  } catch {
    throw new Error('That file is not valid JSON')
  }
  if (!Array.isArray(parsed) || !parsed.every(isEndpoint)) {
    throw new Error('Invalid mock file: expected an array of endpoint definitions')
  }
  return parsed
}
