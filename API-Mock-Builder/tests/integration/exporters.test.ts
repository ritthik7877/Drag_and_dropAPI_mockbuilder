import { describe, expect, it } from 'vitest'
import { exportExpressServer, exportOpenApi, importMockFile } from '../../src/lib/exporters'
import type { MockEndpoint, MockField } from '../../src/types'

const messageField: MockField = {
  id: 'f1',
  key: 'message',
  type: 'string',
  mode: 'fixed',
  fixedValue: 'Hello',
  repeatCount: 3,
  children: [],
}

function endpoint(overrides: Partial<MockEndpoint> = {}): MockEndpoint {
  return {
    id: 'e1',
    name: 'Users',
    method: 'GET',
    path: '/api/users',
    statusCode: 200,
    delayMs: 250,
    enabled: true,
    fields: [messageField],
    ...overrides,
  }
}

function jsonFile(value: unknown): File {
  return new File([JSON.stringify(value)], 'mock-api.json', { type: 'application/json' })
}

describe('OpenAPI export', () => {
  it('emits an OpenAPI 3 document with response examples', () => {
    const yaml = exportOpenApi([endpoint()])

    expect(yaml).toContain('openapi: 3.0.3')
    expect(yaml).toContain("  '/api/users':")
    expect(yaml).toContain('    get:')
    expect(yaml).toContain("        '200':")
    expect(yaml).toContain('example: {"message":"Hello"}')
    expect(yaml).toContain('x-mock-delay-ms: 250')
  })

  it('merges endpoints that share a path instead of duplicating the key', () => {
    const yaml = exportOpenApi([
      endpoint(),
      endpoint({ id: 'e2', name: 'Create user', method: 'POST', statusCode: 201 }),
    ])

    const pathOccurrences = yaml.split("  '/api/users':").length - 1
    expect(pathOccurrences).toBe(1)
    expect(yaml).toContain('    get:')
    expect(yaml).toContain('    post:')
    expect(yaml).toContain(`'201':`)
  })

  it('escapes single quotes in paths and summaries', () => {
    const yaml = exportOpenApi([endpoint({ name: "Ritthik's endpoint", path: "/api/it's" })])
    expect(yaml).toContain("'/api/it''s':")
    expect(yaml).toContain("'Ritthik''s endpoint'")
  })

  it('produces a valid empty paths block when there are no endpoints', () => {
    const yaml = exportOpenApi([])
    expect(yaml).toContain('paths:')
    expect(yaml.trimEnd().endsWith('paths:')).toBe(true)
  })
})

describe('Express export', () => {
  it('generates one route per endpoint with status and delay', () => {
    const server = exportExpressServer([
      endpoint(),
      endpoint({ id: 'e2', name: 'Delete user', method: 'DELETE', path: '/api/users/:id', statusCode: 204, delayMs: 0 }),
    ])

    expect(server).toContain("const express = require('express')")
    expect(server).toContain('app.get("/api/users", (_req, res) => {')
    expect(server).toContain('res.status(200).json({"message":"Hello"})')
    expect(server).toContain('app.delete("/api/users/:id"')
    expect(server).toContain('res.status(204)')
    expect(server).toContain('Mock server running on')
    expect(server).toContain('status(404)')
  })

  it('is deterministic for the same endpoint input', () => {
    expect(exportExpressServer([endpoint()])).toBe(exportExpressServer([endpoint()]))
  })
})

describe('mock file import', () => {
  it('accepts a previously exported endpoint array', async () => {
    const endpoints = [endpoint()]
    await expect(importMockFile(jsonFile(endpoints))).resolves.toEqual(endpoints)
  })

  it('rejects malformed JSON with a friendly message', async () => {
    const file = new File(['{ not json'], 'broken.json', { type: 'application/json' })
    await expect(importMockFile(file)).rejects.toThrow('not valid JSON')
  })

  it('rejects a payload that is not an array', async () => {
    await expect(importMockFile(jsonFile({ endpoints: [] }))).rejects.toThrow('Invalid mock file')
  })

  it('rejects unsupported HTTP methods', async () => {
    await expect(importMockFile(jsonFile([endpoint({ method: 'PATCH' as MockEndpoint['method'] })])))
      .rejects.toThrow('Invalid mock file')
  })

  it('rejects malformed field nodes', async () => {
    const broken = { ...endpoint(), fields: [{ key: 'missing-id', type: 'string' }] }
    await expect(importMockFile(jsonFile([broken]))).rejects.toThrow('Invalid mock file')
  })

  it('rejects unknown field types', async () => {
    const broken = { ...endpoint(), fields: [{ ...messageField, type: 'credit-card' }] }
    await expect(importMockFile(jsonFile([broken]))).rejects.toThrow('Invalid mock file')
  })
})
