import { DndContext } from '@dnd-kit/core'
import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { Palette } from '../../src/components/Palette'
import { useMockStore } from '../../src/store/mockStore'
import { FIELD_TYPES, type MockEndpoint } from '../../src/types'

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

describe('Palette', () => {
  beforeEach(() => {
    useMockStore.setState({ endpoints: [endpoint], activeId: 'e1', logs: [], hydrated: true })
  })

  it('renders every supported field type', () => {
    render(<DndContext><Palette /></DndContext>)
    for (const type of FIELD_TYPES) {
      expect(screen.getByRole('button', { name: new RegExp(`${type}$`) })).toBeInTheDocument()
    }
  })

  it('adds a field on double click', () => {
    render(<DndContext><Palette /></DndContext>)
    fireEvent.doubleClick(screen.getByRole('button', { name: /email$/ }))

    const fields = useMockStore.getState().endpoints[0].fields
    expect(fields).toHaveLength(1)
    expect(fields[0].type).toBe('email')
  })
})
