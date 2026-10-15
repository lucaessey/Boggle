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

const speech = {
  getVoices: vi.fn<() => SpeechSynthesisVoice[]>(),
  speak: vi.fn<(utterance: SpeechSynthesisUtterance) => void>(),
  cancel: vi.fn(),
}

class TestUtterance {
  text: string
  constructor(text: string) { this.text = text }
}

function voice(name: string, lang: string, localService = true): SpeechSynthesisVoice {
  return { name, lang, localService, default: false, voiceURI: name }
}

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
    speech.getVoices.mockReset().mockReturnValue([])
    speech.speak.mockReset()
    speech.cancel.mockReset()
    vi.stubGlobal('speechSynthesis', speech)
    vi.stubGlobal('SpeechSynthesisUtterance', TestUtterance)
  })
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('celebrates a new valid word for one second, but not duplicates or rejected words', () => {
    const { popup } = start()
    expect(popup()).toBeNull()
    submit('cat')
    expect(popup()?.textContent).toBe('Good job!')
    expect(speech.speak).toHaveBeenCalledOnce()
    expect(speech.speak.mock.calls[0][0].text).toBe('Good job!')
    act(() => vi.advanceTimersByTime(999))
    expect(popup()).not.toBeNull()
    act(() => vi.advanceTimersByTime(1))
    expect(popup()).toBeNull()
    // Hiding the popup must not cut a spoken phrase off mid-word.
    expect(speech.cancel).not.toHaveBeenCalled()

    for (const word of ['CAT', 'at', 'zzz', 'queen', 'shit']) {
      submit(word)
      expect(popup()).toBeNull()
    }
    expect(speech.speak).toHaveBeenCalledOnce()
    submit('dog')
    expect(popup()?.textContent).toBe('Yeah!')
    expect(speech.speak).toHaveBeenCalledTimes(2)
    expect(speech.speak.mock.calls[1][0].text).toBe('Yeah!')
  })

  it('gives a rapid second find its own full second without stale timers or layout changes', () => {
    const { popup, container } = start()
    const grid = container.querySelector('.grid')
    submit('cat')
    const first = popup()
    act(() => vi.advanceTimersByTime(600))
    submit('dog')
    expect(speech.cancel).toHaveBeenCalledOnce()
    expect(speech.cancel.mock.invocationCallOrder[0]).toBeLessThan(speech.speak.mock.invocationCallOrder[1])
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
    expect(speech.speak).toHaveBeenCalledOnce()
  })

  it('remembers the Achievements switch, keeps scoring while off, and can turn cheers back on', () => {
    const session = () => render(<AchievementsProvider><SettingsAndRound /></AchievementsProvider>)
    let view = session()
    let toggle = view.getByRole('switch', { name: 'Encouragement' }) as HTMLInputElement
    expect(toggle.checked).toBe(true)
    fireEvent.click(toggle)
    expect(toggle.checked).toBe(false)
    view.unmount()

    view = session()
    toggle = view.getByRole('switch', { name: 'Encouragement' }) as HTMLInputElement
    expect(toggle.checked).toBe(false)
    fireEvent.click(view.getByRole('button', { name: /Back/ }))
    finishCountdown()
    submit('cat')
    expect(view.getByText('Score: 1')).toBeTruthy()
    expect(view.container.querySelector('.encouragement')).toBeNull()
    expect(speech.speak).not.toHaveBeenCalled()

    fireEvent.click(view.getByRole('button', { name: 'Change settings' }))
    fireEvent.click(view.getByRole('switch', { name: 'Encouragement' }))
    fireEvent.click(view.getByRole('button', { name: /Back/ }))
    finishCountdown()
    submit('cat')
    expect(view.container.querySelector('.encouragement')?.textContent).toBe('Good job!')
    expect(speech.speak).toHaveBeenCalledOnce()

    fireEvent.click(view.getByRole('button', { name: 'Change settings' }))
    fireEvent.click(view.getByRole('switch', { name: 'Encouragement' }))
    expect(view.container.querySelector('.encouragement')).toBeNull()
    expect(speech.cancel).toHaveBeenCalledOnce()
  })

  it('picks up voices loaded later and prefers an enhanced installed English voice', () => {
    start()
    submit('cat')
    expect(speech.speak.mock.calls[0][0].voice).toBeUndefined()
    const preferred = voice('Ava (Enhanced)', 'en-US')
    speech.getVoices.mockReturnValue([
      voice('French Premium', 'fr-FR'),
      voice('Online Natural', 'en-US', false),
      voice('Generic English', 'en-US'),
      preferred,
    ])
    submit('dog')
    expect(speech.speak.mock.calls[1][0]).toMatchObject({
      voice: preferred, ...balance.encouragement.voice,
    })
  })

  it.each(['missing', 'throws'] as const)('keeps scoring and showing popups when speech %s', (failure) => {
    if (failure === 'missing') vi.stubGlobal('speechSynthesis', undefined)
    else speech.speak.mockImplementation(() => { throw new Error('Audio unavailable') })
    const { popup, getByText } = start()
    submit('cat')
    expect(popup()?.textContent).toBe('Good job!')
    expect(getByText('Score: 1')).toBeTruthy()
  })

  it('stops when hidden and never queues background cheers for later', () => {
    start()
    submit('cat')
    const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
    fireEvent(document, new Event('visibilitychange'))
    expect(speech.cancel).toHaveBeenCalledOnce()
    submit('dog')
    expect(speech.speak).toHaveBeenCalledOnce()
    hidden.mockReturnValue(false)
    fireEvent(document, new Event('visibilitychange'))
    expect(speech.speak).toHaveBeenCalledOnce()
  })

  it('ignores a cancelled phrase ending late and still stops the current voice on unmount', () => {
    const { unmount } = start()
    submit('cat')
    const first = speech.speak.mock.calls[0][0]
    submit('dog')
    first.onend?.call(first, new Event('end') as SpeechSynthesisEvent)
    unmount()
    expect(speech.cancel).toHaveBeenCalledTimes(2)
  })
})
