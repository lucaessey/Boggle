// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import type { Board } from '../core/board/types'
import { useGamePlay } from './useGamePlay'

afterEach(cleanup)

it('awards no points or found words for offensive typed or traced submissions', () => {
  const board: Board = {
    size: 4, seed: 'filter',
    cells: 'SHITCATSGRAPDOGE'.split('').map((face, index) => ({
      face, index, row: Math.floor(index / 4), col: index % 4,
    })),
  }
  const { result } = renderHook(() => useGamePlay(board))
  for (const path of [null, [0, 1, 2, 3]]) {
    act(() => {
      expect(result.current.submit('SHIT', path)).toEqual({ outcome: 'not-allowed', points: 0 })
    })
    expect(result.current.score).toBe(0)
    expect(result.current.found).toEqual([])
    expect(result.current.foundCount.current).toBe(0)
    expect(result.current.feedback?.message).toBe('That word is not allowed')
  }
  act(() => { result.current.submit('CAT', [4, 5, 6]) })
  expect(result.current.score).toBe(1)
  expect(result.current.foundCount.current).toBe(1)
})
