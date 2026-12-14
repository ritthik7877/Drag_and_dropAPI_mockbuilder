import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { TesterPanel } from '../../src/components/TesterPanel'
import { requestEndpoint } from '../../src/lib/swBridge'
import { useMockStore } from '../../src/store/mockStore'
import type { MockEndpoint } from '../../src/types'

vi.mock('../../src/lib/swBridge', () => ({
  requestEndpoint: vi.fn(),
}))

const endpoint: MockEndpoint = {
  id: 'e1',
  name: 'Users',
  method: 'GET',
  path: '/api/users',
  statusCode: 200,
  delayMs: 0,
  enabled: true,
  fields: [],
}

function mockResponse(body: string) {
  return {
    status: 200,
    statusText: 'OK',
    text: async () => body,
    headers: { entries: () => [['content-type', 'application/json']] },
  } as unknown as Response
}

describe('TesterPanel', () => {
  beforeEach(() => {
    useMockStore.setState({ endpoints: [endpoint], activeId: 'e1', logs: [], hydrated: true })
    vi.mocked(requestEndpoint).mockReset()
  })

  it('sends a request and renders the formatted response', async () => {
    vi.mocked(requestEndpoint).mockResolvedValue(mockResponse('{"ok":true,"user":{"id":1}}'))
    render(<TesterPanel />)

    fireEvent.click(screen.getByRole('button', { name: /Send/ }))

    await waitFor(() => expect(screen.getByText('200 OK')).toBeInTheDocument())
    expect(screen.getByText((_, element) => element?.tagName === 'PRE' && Boolean(element.textContent?.includes('"ok": true')))).toBeInTheDocument()
    expect(screen.getByText('content-type: application/json')).toBeInTheDocument()
    expect(requestEndpoint).toHaveBeenCalledWith(endpoint)
  })

  it('records every request in the log', async () => {
    vi.mocked(requestEndpoint).mockResolvedValue(mockResponse('{"ok":true}'))
    render(<TesterPanel />)

    fireEvent.click(screen.getByRole('button', { name: /Send/ }))

    await waitFor(() => expect(useMockStore.getState().logs).toHaveLength(1))
    expect(useMockStore.getState().logs[0]).toMatchObject({ method: 'GET', path: '/api/users', status: 200 })
  })

  it('shows a failure message when the request throws', async () => {
    vi.mocked(requestEndpoint).mockRejectedValue(new Error('Service Worker unavailable'))
    render(<TesterPanel />)

    fireEvent.click(screen.getByRole('button', { name: /Send/ }))

    await waitFor(() => expect(screen.getByText('Service Worker unavailable')).toBeInTheDocument())
    expect(screen.getByText('Request failed')).toBeInTheDocument()
  })

  it('sends the selected endpoint with Ctrl+Enter', async () => {
    vi.mocked(requestEndpoint).mockResolvedValue(mockResponse('{}'))
    render(<TesterPanel />)

    fireEvent.keyDown(window, { key: 'Enter', ctrlKey: true })

    await waitFor(() => expect(requestEndpoint).toHaveBeenCalledTimes(1))
  })
})
