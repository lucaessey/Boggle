import { beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchLeaderboard, submitLeaderboardScore } from './leaderboard'
import { createRoom, joinRoom, submitResults, subscribeRoom } from './room'

const { mockFb } = vi.hoisted(() => ({ mockFb: vi.fn() }))
vi.mock('./firebase', () => ({ fb: mockFb, ensureAuth: vi.fn(), currentUid: vi.fn() }))
beforeEach(() => vi.resetAllMocks())

function firebaseStub() {
  const rt = {
    ref: (_db: unknown, path: string) => path,
    child: (room: string, path: string) => room + '/' + path,
    increment: (delta: number) => delta,
    get: vi.fn().mockResolvedValue({ exists: () => false, val: () => null }),
    set: vi.fn().mockResolvedValue(undefined),
    update: vi.fn().mockResolvedValue(undefined),
    serverTimestamp: () => 42,
    onDisconnect: () => ({ set: async () => {}, remove: async () => {} }),
    onValue: vi.fn(),
    query: (ref: string) => ref,
    orderByChild: () => null,
    limitToLast: () => null,
  }
  mockFb.mockResolvedValue({ db: {}, uid: 'me', rt })
  return rt
}

describe('profanity checks at the network boundary', () => {
  it('rejects bad names and words before connecting to Firebase', async () => {
    await expect(createRoom('sh1t', { size: 4, seconds: 60 })).rejects.toThrow('different name')
    await expect(joinRoom('ABCDE', 'f.u.c.k')).rejects.toThrow('different name')
    await expect(submitLeaderboardScore(4, 60, 'b!tch', { score: 10, words: 3 })).rejects.toThrow('different name')
    await expect(submitResults('ABCDE', 1234, ['cat', 'SHIT'], 20)).rejects.toThrow('not allowed')
    expect(mockFb).not.toHaveBeenCalled()
  })

  it('writes a trimmed valid name when creating a room', async () => {
    const rt = firebaseStub()
    await createRoom('  Wordsmith  ', { size: 4, seconds: 60 })
    expect(rt.set).toHaveBeenCalledWith(expect.stringMatching(/^rooms\//), expect.objectContaining({
      players: { me: { name: 'Wordsmith', joinedAt: 42, connected: true } },
    }))
  })

  it('still permits valid joins, leaderboard submissions, and round results', async () => {
    const rt = firebaseStub()
    rt.get.mockResolvedValueOnce({ exists: () => true, val: () => 'lobby' })
      .mockResolvedValueOnce({ val: () => 1 })
    await expect(joinRoom('ABCDE', '  Ace  ')).resolves.toBe('ok')
    expect(rt.update).toHaveBeenCalledWith('rooms/ABCDE', {
      'players/me': expect.objectContaining({ name: 'Ace' }), memberCount: 1,
    })
    expect(rt.get).not.toHaveBeenCalledWith('rooms/ABCDE')
    await expect(submitLeaderboardScore(4, 60, '  Ace  ', { score: 5, words: 2 })).resolves.toBe('written')
    expect(rt.update).toHaveBeenCalledWith('leaderboards/4x60/me', expect.objectContaining({ name: 'Ace' }))
    await submitResults('ABCDE', 1234, ['cat', 'grape'], 5)
    expect(rt.set).toHaveBeenCalledWith('rooms/ABCDE/results/me', expect.objectContaining({ words: ['cat', 'grape'] }))
  })

  it('hides an unsafe name in an existing leaderboard record', async () => {
    const rt = firebaseStub()
    rt.get.mockResolvedValue({
      forEach: (cb: (child: unknown) => void) => cb({ key: 'old', val: () => ({ name: 'shit', score: 4, words: 2 }) }),
    })
    const entries = await fetchLeaderboard(4, 60, 'score')
    expect(entries[0].name).toBe('Player')
    expect(entries[0].score).toBe(4)
  })

  it('hides unsafe names from an older multiplayer client without changing the record', async () => {
    const rt = firebaseStub()
    const room = { status: 'lobby', players: { old: { name: 'sh1t', connected: true, joinedAt: 1 } } }
    rt.onValue.mockImplementation((_ref, cb) => { cb({ val: () => room }); return () => {} })
    const callback = vi.fn()
    const unsubscribe = subscribeRoom('ABCDE', callback)
    await vi.waitFor(() => expect(callback).toHaveBeenCalled())
    expect(callback.mock.calls[0][0].players.old.name).toBe('Player')
    expect(room.players.old.name).toBe('sh1t')
    unsubscribe()
  })
})
