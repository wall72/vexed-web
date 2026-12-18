# Vexed — project notes

Series game (Summing / FruitsNINE / SameGame / Lights Out / Rush Hour /
Sokoban / Bejeweled): keep the bright series look, `logic.js` + tests,
vanilla JS UI, localStorage keys prefixed `vexed-`, Apps Script
leaderboard, PWA, GitHub Pages via Actions.

Rules that must not drift:

- One move = sliding one block one cell left/right into an empty cell;
  gravity and group clears (2+ orthogonal same type) then repeat as free
  chains. Win = empty board. Normal = 8x8, 5 types, 14 pairs (par 14);
  Hard = 8x9, 6 types, 20 pairs (par 20). Records rank by moves
  ascending, then seconds ascending, per mode. The move definition and
  par are stated in README and How to Play; keep all three in sync.
- Puzzles are solvable by construction (reverse construction in
  `generatePuzzle`): every dealt board is settled, has no initial groups,
  and the recorded solution replayed in order clears it in par moves.
  Unit tests replay 1,000 puzzles per mode; do not weaken that.
- Hint prefers the recorded solution path; off-path it runs the bounded
  BFS solver (`solve`, 200k-state cap), which can take a couple of
  seconds on Hard. Undo is unlimited (snapshot history).
- Saved game (`vexed-save`, version 1) is restored only when
  `isValidSavedGame` accepts it; e2e seeds that exact format, reloads,
  wins, and uses a hint.
- Apply state immediately; CSS animation only decorates slide/fall/clear
  steps and must never block mode switches (generation counter guards
  async steps).
- Ship a real PNG `apple-touch-icon.png` (180x180) in the repo root,
  linked with the per-game query `?v=vexed3` for both apple-touch-icon
  and rel=icon (Safari favorites cache icons per domain; SVG/data-URI
  ignored). Include the PNG in the workflow cp list and the service
  worker shell.
- Bump `CACHE` in `sw.js` in the same commit whenever a shell file
  (index.html, styles.css, config.js, logic.js, game.js, manifest, icon)
  changes, and update the e2e cache-version expectation with it. This
  includes deployment-config-only changes such as leaderboard URL
  injection.
- `config.js` ships with an empty `leaderboardApiUrl`; the real Apps
  Script URL goes in the `LEADERBOARD_API_URL` repository variable,
  never in git.
