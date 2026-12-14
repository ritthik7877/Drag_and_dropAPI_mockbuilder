// @vitest-environment node
import { readFileSync } from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { beforeEach, describe, expect, it } from 'vitest'

const source = readFileSync(path.join(process.cwd(), 'public', 'sw.js'), 'utf8')
const ORIGIN = 'http://localhost:4173'

interface TestEndpoint {
  id: string
  name: string
  method: string
  path: string
  statusCode: number
  delayMs: number
  responseBody: unknown
}

function endpoint(overrides: Partial<TestEndpoint> = {}): TestEndpoint {
  return {
    id: 'e1',
    name: 'Users',
    method: 'GET',
    path: '/api/users',
    statusCode: 200,
    delayMs: 0,
    responseBody: { message: 'Hello' },
    ...overrides,
  }
}

function createWorker() {
  const listeners: Record<string, Array<(event: unknown) => void>> = {}

  const self = {
    location: { origin: ORIGIN },
    clients: { claim: async () => undefined },
    skipWaiting: () => undefined,
    addEventListener: (type: string, handler: (event: unknown) => void) => {
      ;(listeners[type] ??= []).push(handler)
    },
  }

  const context = vm.createContext({
    self,
    URL,
    Response,
    Headers,
    setTimeout,
    clearTimeout,
    console,
    structuredClone,
    Promise,
  })

  vm.runInContext(source, context, { filename: 'sw.js' })

  return {
    sync(endpoints: unknown[]) {
      for (const handler of listeners.message ?? []) {
        handler({ data: { type: 'SYNC_ENDPOINTS', endpoints } })
      }
    },
    syncRaw(data: unknown) {
      for (const handler of listeners.message ?? []) handler({ data })
    },
    async fetch(url: string, method = 'GET'): Promise<Response | null> {
      let intercepted: Promise<Response> | undefined
      const event = {
        request: { url, method },
        respondWith: (promise: Promise<Response>) => { intercepted = promise },
      }
      for (const handler of listeners.fetch ?? []) handler(event)
      return intercepted ? await intercepted : null
    },
  }
}

describe('Service Worker request interception', () => {
  let worker: ReturnType<typeof createWorker>

  beforeEach(() => {
    worker = createWorker()
  })

  it('ignores requests when no endpoints are registered', async () => {
    await expect(worker.fetch(`${ORIGIN}/api/users`)).resolves.toBeNull()
  })

  it('responds to a matching method and path with generated JSON', async () => {
    worker.sync([endpoint()])
    const response = await worker.fetch(`${ORIGIN}/api/users`)

    expect(response).not.toBeNull()
    expect(response?.status).toBe(200)
    expect(response?.headers.get('content-type')).toContain('application/json')
    expect(response?.headers.get('x-mock-endpoint')).toBe('Users')
    await expect(response?.json()).resolves.toEqual({ message: 'Hello' })
  })

  it('does not intercept a different HTTP method', async () => {
    worker.sync([endpoint()])
    await expect(worker.fetch(`${ORIGIN}/api/users`, 'POST')).resolves.toBeNull()
  })

  it('does not intercept unmatched paths or extra path segments', async () => {
    worker.sync([endpoint()])
    await expect(worker.fetch(`${ORIGIN}/api/products`)).resolves.toBeNull()
    await expect(worker.fetch(`${ORIGIN}/api/users/1/extra`)).resolves.toBeNull()
  })

  it('ignores cross-origin requests', async () => {
    worker.sync([endpoint()])
    await expect(worker.fetch('https://example.com/api/users')).resolves.toBeNull()
  })

  it('matches :params and interpolates them into the response body', async () => {
    worker.sync([endpoint({
      path: '/api/users/:id',
      responseBody: { id: '{{id}}', profile: { owner: '{{id}}' }, tags: ['{{id}}'] },
    })])

    const response = await worker.fetch(`${ORIGIN}/api/users/42`)
    await expect(response?.json()).resolves.toEqual({
      id: '42',
      profile: { owner: '42' },
      tags: ['42'],
    })
  })

  it('decodes URI-encoded path parameters', async () => {
    worker.sync([endpoint({ path: '/api/users/:name', responseBody: { name: '{{name}}' } })])
    const response = await worker.fetch(`${ORIGIN}/api/users/Ritthik%20R%20B`)
    await expect(response?.json()).resolves.toEqual({ name: 'Ritthik R B' })
  })

  it('prefers a static route over a parameterised route', async () => {
    worker.sync([
      endpoint({ id: 'param', name: 'User detail', path: '/api/users/:id', responseBody: { route: 'param' } }),
      endpoint({ id: 'static', name: 'Current user', path: '/api/users/me', responseBody: { route: 'static' } }),
    ])

    const response = await worker.fetch(`${ORIGIN}/api/users/me`)
    await expect(response?.json()).resolves.toEqual({ route: 'static' })
  })

  it('applies configured status codes', async () => {
    worker.sync([endpoint({ statusCode: 201, responseBody: { created: true } })])
    const response = await worker.fetch(`${ORIGIN}/api/users`)
    expect(response?.status).toBe(201)
  })

  it('omits the body for 204 responses', async () => {
    worker.sync([endpoint({ statusCode: 204, responseBody: { ignored: true } })])
    const response = await worker.fetch(`${ORIGIN}/api/users`)
    expect(response?.status).toBe(204)
    await expect(response?.text()).resolves.toBe('')
  })

  it('waits for the configured delay', async () => {
    worker.sync([endpoint({ delayMs: 60 })])
    const started = performance.now()
    await worker.fetch(`${ORIGIN}/api/users`)
    expect(performance.now() - started).toBeGreaterThanOrEqual(40)
  })

  it('replaces the registry when endpoints are re-synced', async () => {
    worker.sync([endpoint()])
    expect(await worker.fetch(`${ORIGIN}/api/users`)).not.toBeNull()
    worker.sync([])
    expect(await worker.fetch(`${ORIGIN}/api/users`)).toBeNull()
  })

  it('ignores malformed sync messages', async () => {
    worker.syncRaw({ type: 'SOMETHING_ELSE', endpoints: [endpoint()] })
    expect(await worker.fetch(`${ORIGIN}/api/users`)).toBeNull()
  })
})
