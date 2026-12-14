import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { EndpointList } from '../../src/components/EndpointList'
import { useMockStore } from '../../src/store/mockStore'
import type { MockEndpoint } from '../../src/types'

function endpoint(id: string, name: string, path: string): MockEndpoint {
  return { id, name, method: 'GET', path, statusCode: 200, delayMs: 0, enabled: true, fields: [] }
}

describe('EndpointList', () => {
  beforeEach(() => {
    useMockStore.setState({
      endpoints: [endpoint('e1', 'Users', '/api/users'), endpoint('e2', 'Products', '/api/products')],
      activeId: 'e1',
      logs: [],
      hydrated: true,
    })
  })

  it('lists every endpoint with its method and path', () => {
    render(<EndpointList />)
    expect(screen.getByText('Users')).toBeInTheDocument()
    expect(screen.getByText('/api/products')).toBeInTheDocument()
    expect(screen.getAllByText('GET')).toHaveLength(2)
  })

  it('activates an endpoint when its row is clicked', () => {
    render(<EndpointList />)
    const row = screen.getByText('/api/products').closest('button')
    expect(row).not.toBeNull()
    fireEvent.click(row!)
    expect(useMockStore.getState().activeId).toBe('e2')
  })

  it('adds a new endpoint', () => {
    render(<EndpointList />)
    fireEvent.click(screen.getByLabelText('Add endpoint'))
    expect(useMockStore.getState().endpoints).toHaveLength(3)
  })

  it('duplicates an endpoint with a copy suffix', () => {
    render(<EndpointList />)
    fireEvent.click(screen.getByLabelText('Duplicate Users'))
    const endpoints = useMockStore.getState().endpoints
    expect(endpoints).toHaveLength(3)
    expect(endpoints.at(-1)?.name).toBe('Users Copy')
  })

  it('deletes an endpoint and selects the next one', () => {
    render(<EndpointList />)
    fireEvent.click(screen.getByLabelText('Delete Users'))
    const state = useMockStore.getState()
    expect(state.endpoints).toHaveLength(1)
    expect(state.activeId).toBe('e2')
  })
})
