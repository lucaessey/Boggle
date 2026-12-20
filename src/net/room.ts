/**
 * Multiplayer room operations over Firebase. All Firebase access lives in the
 * net/ module; the SDK bootstrap and anonymous auth are shared via ./firebase.
 */
import { safePlayerName, validateName } from '../core/leaderboard/profanity'
import { containsProfanity } from '../core/profanity'
import { type Fb, fb } from './firebase'
import { allocateRoomCode } from './roomCode'
import { MAX_PLAYERS, type JoinResult, type RoomSettings, type RoomState } from './roomTypes'

// Re-exported for callers that only need auth (e.g. multiplayer bootstrap).
export { ensureAuth, currentUid } from './firebase'

/** onDisconnect wiring: mark disconnected; the host additionally closes the room. */
async function setupDisconnect(fbi: Fb, code: string, isHost: boolean) {
  const { db, uid, rt } = fbi
  if (isHost) {
    await rt.onDisconnect(rt.ref(db, `rooms/${code}`)).remove()
  } else {
    await rt.onDisconnect(rt.ref(db, `rooms/${code}/players/${uid}/connected`)).set(false)
  }
}

/** Create a room, become its host, and return the (collision-free) code. */
export async function createRoom(name: string, settings: RoomSettings): Promise<string> {
  const check = validateName(name)
  if (!check.ok) throw new Error(check.message)
  name = check.name
  const fbi = await fb()
  const { db, uid, rt } = fbi
  const code = await allocateRoomCode(async (c) => {
    const snap = await rt.get(rt.ref(db, `rooms/${c}/status`))
    return snap.exists()
  })
  await rt.set(rt.ref(db, `rooms/${code}`), {
    hostId: uid,
    memberCount: 1,
    createdAt: rt.serverTimestamp(),
    status: 'lobby',
    settings,
    players: { [uid]: { name, joinedAt: rt.serverTimestamp(), connected: true } },
  })
  await setupDisconnect(fbi, code, true)
  return code
}

/** Join an existing room. Returns 'ok' or a distinct rejection reason. */
export async function joinRoom(code: string, name: string): Promise<JoinResult> {
  const check = validateName(name)
  if (!check.ok) throw new Error(check.message)
  name = check.name
  const fbi = await fb()
  const { db, uid, rt } = fbi
  // Only lobby metadata and our own seat are visible before membership.
  const room = rt.ref(db, `rooms/${code}`)
  const [status, count, seat] = await Promise.all([
    rt.get(rt.child(room, 'status')),
    rt.get(rt.child(room, 'memberCount')),
    rt.get(rt.child(room, `players/${uid}`)),
  ])
  if (!status.exists()) return 'not-found'
  const player = { name, joinedAt: rt.serverTimestamp(), connected: true }
  if (seat.exists()) {
    await rt.set(rt.child(room, `players/${uid}`), player)
  } else {
    if (status.val() !== 'lobby') return 'started'
    if (count.val() >= MAX_PLAYERS) return 'full'
    // The server checks the capacity and the seat change in the same write.
    await rt.update(room, {
      [`players/${uid}`]: player,
      memberCount: rt.increment(1),
    })
  }
  await setupDisconnect(fbi, code, false)
  return 'ok'
}

/** Live-subscribe to a room. Calls back with null when the room is gone. */
export function subscribeRoom(code: string, cb: (room: RoomState | null) => void): () => void {
  let off: (() => void) | null = null
  let cancelled = false
  fb().then(({ db, rt }) => {
    if (cancelled) return
    off = rt.onValue(rt.ref(db, `rooms/${code}`), (snap) => {
      const room = snap.val() as RoomState | null
      if (!room) { cb(null); return }
      cb({
        ...room,
        players: Object.fromEntries(Object.entries(room.players ?? {}).map(([id, player]) => [
          id, { ...player, name: safePlayerName(player.name) },
        ])),
      })
    }, () => cb(null))
  })
  return () => {
    cancelled = true
    off?.()
  }
}

/** Live-subscribe to the estimated server/client clock offset (ms). */
export function subscribeServerOffset(cb: (offsetMs: number) => void): () => void {
  let off: (() => void) | null = null
  let cancelled = false
  fb().then(({ db, rt }) => {
    if (cancelled) return
    off = rt.onValue(rt.ref(db, '.info/serverTimeOffset'), (snap) => cb(Number(snap.val()) || 0))
  })
  return () => {
    cancelled = true
    off?.()
  }
}

/** Host updates the room settings (size/seconds), broadcast live to everyone. */
export async function updateSettings(code: string, settings: RoomSettings): Promise<void> {
  const { db, rt } = await fb()
  await rt.update(rt.ref(db, `rooms/${code}/settings`), settings)
}

/** Host starts a round: fresh seed, server-timestamped startAt, countdown. */
export async function startRound(code: string, seed: string): Promise<void> {
  const { db, rt } = await fb()
  await rt.update(rt.ref(db, `rooms/${code}`), {
    seed,
    startAt: rt.serverTimestamp(),
    status: 'countdown',
    results: null, // clear any previous round's results
  })
}

/** Each client writes its full word list and raw score at round end. */
export async function submitResults(code: string, round: number, words: string[], score: number): Promise<void> {
  if (words.some(containsProfanity)) throw new Error('A submitted word is not allowed.')
  const { db, uid, rt } = await fb()
  await rt.set(rt.ref(db, `rooms/${code}/results/${uid}`), {
    round,
    words,
    score,
    submittedAt: rt.serverTimestamp(),
  })
}

/** Leave a room. The host removes the whole room; others remove themselves. */
export async function leaveRoom(code: string, isHost: boolean): Promise<void> {
  const { db, uid, rt } = await fb()
  const room = rt.ref(db, `rooms/${code}`)
  if (isHost) {
    await rt.remove(room)
    await rt.onDisconnect(room).cancel()
  } else {
    await rt.update(room, { [`players/${uid}`]: null, memberCount: rt.increment(-1) })
    await rt.onDisconnect(rt.child(room, `players/${uid}/connected`)).cancel()
  }
}
