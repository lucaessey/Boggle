# Boggle

A Boggle-like word game, built as a mobile-first PWA.

- **Stack:** Vite + React + TypeScript
- **Deploy target:** GitHub Pages; solo progress lives in `localStorage`, while multiplayer and global leaderboards use Firebase.
- **Vite `base`:** `/Boggle/`, matching the Pages project subpath and PWA scope.

## Development

```bash
npm install
npm run dev      # start the dev server
npm run build    # typecheck + production build
npm run preview  # serve the production PWA at http://localhost:4173/Boggle/
npm test         # run unit tests (Vitest)
```

## Install and play offline

Open the deployed HTTPS site (or the local production preview). In supporting
browsers, choose **Install Boggle** on the menu or use the browser's install
command. On iPhone/iPad, use Safari's **Share → Add to Home Screen**, then open
the home-screen icon.

After the first online visit shows **Boggle is ready for offline play**, solo
rounds, all game modes, the dictionary/solver, backgrounds, achievements, and
personal scores work offline, including after closing and reopening the app.
Multiplayer and global leaderboards still require an internet connection.
Browser storage must be retained for offline play and saved progress.

Production builds generate the manifest and a versioned service-worker cache
with `vite-plugin-pwa`. New versions wait for **Update & reload** on the menu,
or for all old app windows to close; the app does not automatically reload an
active round. Service workers are disabled in the development server.

Each new valid word gets a brief popup and a spoken cheer. The **Encouragement**
switch at the bottom of Achievements turns both off and remembers the choice.
Speech uses the device's available English voices, preferring installed voices
for offline play. Voice quality and availability depend on the browser/device;
the popups and game still work if speech is unavailable. Rapid finds replace the
previous cheer, and speech stops when the app is hidden. The popup lasts one
second; the short spoken phrase can finish naturally.

To verify changes, build and preview, visit `/Boggle/`, wait for the offline-ready
message, then switch the browser offline and reload. Start a solo round and
check its results to exercise the cached dictionary and solver worker. To test
updates, keep a preview tab open, change and rebuild the app, then reopen it in
another tab to trigger the update check. Updates should wait for your choice.

## Word and name filtering

Player names and game submissions share a local English profanity filter,
including common number substitutions, repeated letters, Unicode disguises,
and separated letters. Blocked game words earn no points and are excluded from
solver reveals, board-quality checks, and Peaceful goals. Multiplayer and
leaderboard writes validate names again before sending; existing unsafe names
are displayed as “Player”, and offensive multiplayer results are ignored.

The filter works offline. Its policy lives in `src/core/profanity.ts` and uses
the `obscenity` English preset plus game-specific additions and exceptions.
Filtering is heuristic, not a guarantee against every language or evasion.
These checks run in the app; a modified client can bypass write validation,
so authoritative rejection of direct database writes would also need backend
validation. No Firebase rules are changed by this feature.

## Balance file

`src/balance.json` is the single source of truth for all tunable constants.
There should be **no magic numbers** elsewhere in the codebase — components and
logic import their values from here.

### `scoreByLength`

The keys of `scoreByLength` are **minimum word lengths**, and each value is the
points awarded for a word of that length. A word scores the value of the
largest key that is less than or equal to its length. The key `"8"` therefore
means **"8 or more letters"** — every word of length 8+ scores 11 points.

| Word length | Points |
| ----------- | ------ |
| 3           | 1      |
| 4           | 1      |
| 5           | 2      |
| 6           | 3      |
| 7           | 5      |
| 8 or more   | 11     |

## Multiplayer permissions

The Realtime Database is shared with Neon Pong. The complete proposed rules are in
`firebase/database.rules.json`. Keep them in sync with Neon Pong's
`firebase/proposed-neon-pong.rules.json`. Check for newer production changes
before applying the shared rules. Coordinate the Boggle client and rules rollout,
finish existing matches first and reload open tabs. Old rooms lack the new
membership count and clients must include the round timestamp on submissions.

Signed-in players with a code can check the lobby status, member count and their
own seat. The roster and submitted words require membership. Joining and leaving
change the member count in the same write. The host can close a room or start a
fresh round after the timer expires. Only the submitting player can create a
result, once per round. This does not prove that a device played an honest game.

To test both games locally with Firebase CLI and Java installed, run
`firebase emulators:exec --project demo-game-privacy --only database "npm run test:rules"`.
The test uses a dedicated demo database on loopback port 9001 and clears its fixtures.
