import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { JsonPreview } from '../../src/components/JsonPreview'
import { useMockStore } from '../../src/store/mockStore'
import type { MockEndpoint } from '../../src/types'

const endpoint: MockEndpoint = {
  id: 'e1',
  name: 'Users',
  method: 'GET',
  path: '/api/users',
  statusCode: 200,
  delayMs: 0,
  enabled: true,
  fields: [
    { id: 'f1', key: 'message', type: 'string', mode: 'fixed', fixedValue: 'Hello', repeatCount: 3, children: [] },
    { id: 'f2', key: 'id', type: 'uuid', mode: 'random', fixedValue: '', repeatCount: 3, children: [] },
  ],
}

describe('JsonPreview', () => {
  beforeEach(() => {
    useMockStore.setState({ endpoints: [endpoint], activeId: 'e1', logs: [], hydrated: true })
  })

  it('renders the generated response for the active endpoint', () => {
    render(<JsonPreview />)
    const preview = document.querySelector('.preview pre')
    expect(preview?.textContent).toContain('"message": "Hello"')
    expect(preview?.textContent).toContain('"id"')
  })

  it('copies the JSON payload to the clipboard', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })

    render(<JsonPreview />)
    fireEvent.click(screen.getByLabelText('Copy JSON'))

    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1))
    expect(writeText.mock.calls[0][0]).toContain('"message": "Hello"')
  })

  it('re-rolls random fields when the refresh button is used', () => {
    render(<JsonPreview />)
    const before = document.querySelector('.preview pre')?.textContent
    fireEvent.click(screen.getByLabelText('Regenerate random values'))
    const after = document.querySelector('.preview pre')?.textContent
    expect(after).not.toBe(before)
  })
})
