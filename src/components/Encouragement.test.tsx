// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import balance from '../balance.json'
import { AchievementsProvider } from './AchievementsContext'
import { AchievementsScreen } from './AchievementsScreen'
import { Round } from './Round'

vi.mock('../core/board/generate', () => ({
  generateOptionsForMode: () => ({}),
  generateBoard: () => ({
    size: 4, seed: 'encouragement',
    cells: 'CATSDOGSSHITZZZZ'.split('').map((face, index) => ({
      face, index, row: Math.floor(index / 4), col: index % 4,
    })),
  }),
}))

function submit(word: string) {
  for (const key of word) fireEvent.keyDown(window, { key })
  fireEvent.keyDown(window, { key: 'Enter' })
}

function finishCountdown() {
  act(() => vi.advanceTimersByTime(balance.countdownSeconds * 1000))
  act(() => vi.advanceTimersByTime(700))
}

function SettingsAndRound() {
  const [settings, setSettings] = useState(true)
  return settings ? (
    <AchievementsScreen onBack={() => setSettings(false)} installControl={null} />
  ) : (
    <Round size={4} roundSeconds={60} gameMode="normal" onChangeSettings={() => setSettings(true)} />
  )
}

function start() {
  const view = render(
    <AchievementsProvider>
      <Round size={4} roundSeconds={60} gameMode="normal" onChangeSettings={() => {}} />
    </AchievementsProvider>,
  )
  finishCountdown()
  return { ...view, popup: () => view.container.querySelector('.encouragement') }
}

describe('word encouragement during a round', () => {
  beforeEach(() => {
    localStorage.clear()
    vi.useFakeTimers()
  })
  afterEach(() => {
    cleanup()
    vi.useRealTimers()
  })

  it('celebrates a new valid word for one second, but not duplicates or rejected words', () => {
    const { popup } = start()
    expect(popup()).toBeNull()
    submit('cat')
    expect(popup()?.textContent).toBe('Good job!')
    act(() => vi.advanceTimersByTime(999))
    expect(popup()).not.toBeNull()
    act(() => vi.advanceTimersByTime(1))
    expect(popup()).toBeNull()

    for (const word of ['CAT', 'at', 'zzz', 'queen', 'shit']) {
      submit(word)
      expect(popup()).toBeNull()
    }
    submit('dog')
    expect(popup()?.textContent).toBe('Yeah!')
  })

  it('gives a rapid second find its own full second without stale timers or layout changes', () => {
    const { popup, container } = start()
    const grid = container.querySelector('.grid')
    submit('cat')
    const first = popup()
    act(() => vi.advanceTimersByTime(600))
    submit('dog')
    expect(popup()).not.toBe(first)
    expect(popup()?.textContent).toBe('Yeah!')
    act(() => vi.advanceTimersByTime(400))
    expect(popup()?.textContent).toBe('Yeah!')
    expect(container.querySelector('.grid')).toBe(grid)
    act(() => vi.advanceTimersByTime(600))
    expect(popup()).toBeNull()
  })

  it('does not restart the popup when the same word is entered again', () => {
    const { popup } = start()
    submit('cat')
    act(() => vi.advanceTimersByTime(600))
    submit('cat')
    act(() => vi.advanceTimersByTime(400))
    expect(popup()).toBeNull()
  })

  it('remembers the Achievements switch, keeps scoring while off, and can turn cheers back on', () => {
    const session = () => render(<AchievementsProvider><SettingsAndRound /></AchievementsProvider>)
    let view = session()
    let toggle = view.getByRole('switch', { name: 'Encouragement popups' }) as HTMLInputElement
    expect(toggle.checked).toBe(true)
    fireEvent.click(toggle)
    expect(toggle.checked).toBe(false)
    view.unmount()

    view = session()
    toggle = view.getByRole('switch', { name: 'Encouragement popups' }) as HTMLInputElement
    expect(toggle.checked).toBe(false)
    fireEvent.click(view.getByRole('button', { name: /Back/ }))
    finishCountdown()
    submit('cat')
    expect(view.getByText('Score: 1')).toBeTruthy()
    expect(view.container.querySelector('.encouragement')).toBeNull()

    fireEvent.click(view.getByRole('button', { name: 'Change settings' }))
    fireEvent.click(view.getByRole('switch', { name: 'Encouragement popups' }))
    fireEvent.click(view.getByRole('button', { name: /Back/ }))
    finishCountdown()
    submit('cat')
    expect(view.container.querySelector('.encouragement')?.textContent).toBe('Good job!')

    fireEvent.click(view.getByRole('button', { name: 'Change settings' }))
    fireEvent.click(view.getByRole('switch', { name: 'Encouragement popups' }))
    expect(view.container.querySelector('.encouragement')).toBeNull()
  })
})
