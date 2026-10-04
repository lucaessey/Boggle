// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { MultiplayerMenu } from './MultiplayerMenu'

afterEach(cleanup)
const props = () => ({ nickname: '', busy: false, error: null, notice: null, onCreate: vi.fn(), onJoin: vi.fn(), onExit: vi.fn() })

it('blocks a saved offensive nickname before creating or joining a room', () => {
  const handlers = props()
  render(<MultiplayerMenu {...handlers} nickname="sh1t" />)
  expect(screen.getByRole('alert').textContent).toBe('Please choose a different name.')
  const create = screen.getByRole('button', { name: 'Create room' }) as HTMLButtonElement
  const join = screen.getByRole('button', { name: 'Join with code' }) as HTMLButtonElement
  expect(create.disabled).toBe(true)
  expect(join.disabled).toBe(true)
  fireEvent.click(create)
  expect(handlers.onCreate).not.toHaveBeenCalled()
  fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: '  Ace  ' } })
  fireEvent.click(create)
  expect(handlers.onCreate).toHaveBeenCalledWith('Ace')
})

it('rechecks the nickname after the player opens the join form', () => {
  const handlers = props()
  render(<MultiplayerMenu {...handlers} nickname="Ace" />)
  fireEvent.click(screen.getByRole('button', { name: 'Join with code' }))
  fireEvent.change(screen.getByPlaceholderText('CODE'), { target: { value: 'ABCDE' } })
  fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'f.u.c.k' } })
  const join = screen.getByRole('button', { name: 'Join' }) as HTMLButtonElement
  expect(join.disabled).toBe(true)
  fireEvent.click(join)
  expect(handlers.onJoin).not.toHaveBeenCalled()
  fireEvent.change(screen.getByLabelText('Nickname'), { target: { value: 'Grape' } })
  fireEvent.click(join)
  expect(handlers.onJoin).toHaveBeenCalledWith('Grape', 'ABCDE')
})
