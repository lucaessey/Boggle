/**
 * Board solver: enumerate every valid dictionary word findable on a board.
 *
 * Pure and DOM-free. DFS from each cell, pruning branches that are not a live
 * trie prefix, never reusing a cell within one word's path. A "Qu" tile
 * contributes both letters ("qu") to the word and to the prefix walk.
 */
import balance from '../../balance.json'
import { containsProfanity } from '../profanity'
import { neighbours } from '../board/board'
import type { Board } from '../board/types'
import { getTrie } from './dictionary'
import type { Trie, TrieNode } from './trie'

const MIN_LEN = balance.minWordLength

/** Map of word -> one example path (ordered cell indices spelling it). */
export type SolveResult = Map<string, number[]>

export function solveBoard(board: Board): SolveResult {
  const trie: Trie = getTrie()
  const results: SolveResult = new Map()
  const visited = new Array<boolean>(board.cells.length).fill(false)
  const path: number[] = []

  // Lowercased face string per cell ("qu" for a Qu tile, single char otherwise).
  const faces = board.cells.map((c) => c.face.toLowerCase())

  const visit = (index: number, node: TrieNode, word: string) => {
    // Walk the trie across this cell's letters; prune if any edge is missing.
    let next: TrieNode | undefined = node
    for (const ch of faces[index]) {
      next = next.children.get(ch)
      if (!next) return
    }

    const nextWord = word + faces[index]
    visited[index] = true
    path.push(index)

    if (nextWord.length >= MIN_LEN && next.isWord && !results.has(nextWord) && !containsProfanity(nextWord)) {
      results.set(nextWord, [...path])
    }

    for (const nb of neighbours(index, board.size)) {
      if (!visited[nb]) visit(nb, next, nextWord)
    }

    visited[index] = false
    path.pop()
  }

  for (let i = 0; i < board.cells.length; i++) {
    visit(i, trie.root, '')
  }

  return results
}

/**
 * Find the first valid path that spells `word` on the board, or null if none.
 *
 * Same adjacency and no-reuse rules as drag input; a "Qu" tile consumes both
 * letters ("qu") of the word. DFS with early exit on the first path found — it
 * does NOT enumerate all paths. `word` need not be a dictionary word (this only
 * checks board reachability); dictionary validity is a separate check.
 */
export function hasPath(board: Board, word: string): number[] | null {
  const target = word.toLowerCase()
  if (target.length === 0) return null
  const faces = board.cells.map((c) => c.face.toLowerCase())
  const visited = new Array<boolean>(board.cells.length).fill(false)
  const path: number[] = []

  // Match `faces[index]` (1 or 2 chars) against `target` starting at `pos`.
  const visit = (index: number, pos: number): number[] | null => {
    const face = faces[index]
    if (!target.startsWith(face, pos)) return null
    const nextPos = pos + face.length

    visited[index] = true
    path.push(index)
    if (nextPos === target.length) return [...path]

    for (const nb of neighbours(index, board.size)) {
      if (!visited[nb]) {
        const found = visit(nb, nextPos)
        if (found) return found // early exit on first path
      }
    }

    visited[index] = false
    path.pop()
    return null
  }

  for (let i = 0; i < board.cells.length; i++) {
    const found = visit(i, 0)
    if (found) return found
  }
  return null
}
