import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { Canvas } from '../../src/components/Canvas'
import { useMockStore } from '../../src/store/mockStore'
import type { MockEndpoint, MockField } from '../../src/types'

function field(overrides: Partial<MockField> = {}): MockField {
  return {
    id: 'f1',
    key: 'users',
    type: 'array',
    mode: 'fixed',
    fixedValue: '',
    repeatCount: 3,
    children: [],
    ...overrides,
  }
}

function seed(fields: MockField[]) {
  const endpoint: MockEndpoint = {
    id: 'e1',
    name: 'Users',
    method: 'GET',
    path: '/api/users',
    statusCode: 200,
    delayMs: 0,
    enabled: true,
    fields,
  }
  useMockStore.setState({ endpoints: [endpoint], activeId: 'e1', logs: [], hydrated: true })
}

describe('Canvas', () => {
  beforeEach(() => {
    seed([])
  })

  it('shows an empty state when the endpoint has no fields', () => {
    render(<Canvas />)
    expect(screen.getByText('Drag a field here to begin')).toBeInTheDocument()
    expect(screen.getByText('0 fields')).toBeInTheDocument()
  })

  it('renders field rows with editable keys and type chips', () => {
    seed([field({ children: [field({ id: 'f2', key: 'id', type: 'uuid', mode: 'random' })] })])
    render(<Canvas />)

    expect(screen.getByDisplayValue('users')).toBeInTheDocument()
    expect(screen.getByDisplayValue('id')).toBeInTheDocument()
    expect(screen.getByText('1 fields')).toBeInTheDocument()
  })

  it('adds a string child to a container', () => {
    seed([field()])
    render(<Canvas />)

    fireEvent.click(screen.getByRole('button', { name: /Add child/i }))

    const children = useMockStore.getState().endpoints[0].fields[0].children
    expect(children).toHaveLength(1)
    expect(children[0].type).toBe('string')
  })

  it('updates a field key from the inline editor', () => {
    seed([field({ children: [] })])
    render(<Canvas />)

    fireEvent.change(screen.getByLabelText('Field key'), { target: { value: 'records' } })
    expect(useMockStore.getState().endpoints[0].fields[0].key).toBe('records')
  })

  it('deletes a field from the tree', () => {
    seed([field()])
    render(<Canvas />)

    fireEvent.click(screen.getByLabelText('Delete field'))
    expect(useMockStore.getState().endpoints[0].fields).toHaveLength(0)
  })
})
