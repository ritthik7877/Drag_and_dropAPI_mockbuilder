import { generateJson } from './generateJson'
import type { MockEndpoint } from '../types'

export function downloadFile(name: string, content: string, type: string): void {
  const url = URL.createObjectURL(new Blob([content], { type }))
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = name
  anchor.click()
  URL.revokeObjectURL(url)
}

function yamlString(value: string): string {
  return `'${value.replaceAll("'", "''")}'`
}

export function exportOpenApi(endpoints: MockEndpoint[]): string {
  const paths = endpoints.map((endpoint) => {
    const response = generateJson(endpoint.fields)
    return `  ${yamlString(endpoint.path)}:\n    ${endpoint.method.toLowerCase()}:\n      responses:\n        '${endpoint.statusCode}':\n          description: Mock response\n          content:\n            application/json:\n              schema:\n                example: ${JSON.stringify(response)}`
  })
  return `openapi: 3.0.0\ninfo:\n  title: API Mock Builder\n  version: 1.0.0\npaths:\n${paths.join('\n')}\n`
}

export function exportExpressServer(endpoints: MockEndpoint[]): string {
  const routes = endpoints.map((endpoint) => {
    const body = JSON.stringify(generateJson(endpoint.fields))
    return `app.${endpoint.method.toLowerCase()}(${JSON.stringify(endpoint.path)}, (_req, res) => {\n  setTimeout(() => res.status(${endpoint.statusCode}).json(${body}), ${endpoint.delayMs})\n})`
  })
  return `const express = require('express')\nconst app = express()\napp.use(express.json())\n${routes.join('\n\n')}\nconst port = process.env.PORT || 3000\napp.listen(port, () => console.log('Mock server running on port ' + port))\n`
}

function isEndpoint(value: unknown): value is MockEndpoint {
  if (!value || typeof value !== 'object') return false
  const candidate = value as Partial<MockEndpoint>
  return typeof candidate.id === 'string' && typeof candidate.name === 'string'
    && typeof candidate.path === 'string' && Array.isArray(candidate.fields)
}

export async function importMockFile(file: File): Promise<MockEndpoint[]> {
  const parsed: unknown = JSON.parse(await file.text())
  if (!Array.isArray(parsed) || !parsed.every(isEndpoint)) {
    throw new Error('Invalid mock file')
  }
  return parsed
}
