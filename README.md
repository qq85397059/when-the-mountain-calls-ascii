# when-the-mountain-calls-ascii

[![make.fun · u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![rank](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/qq85397059/when-the-mountain-calls-ascii/rank.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)
[![reward](https://make.fun/badge/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890/qq85397059/when-the-mountain-calls-ascii/reward.svg)](https://make.fun/bounty/u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890)

When the Mountain Calls: an original desktop browser roguelike drawn in ASCII. One adventurer (@) crosses a seeded mountain pass of nine connected regions, one keyboard turn at a time. Each seed sets exactly one quest — recover the Sun Relic, break the summit curse, or drive out the Pale Beast — and a true clue names the hardest gate and where its gear lies. Six tools (shears, rope, lantern, crampons, cloak, ice axe) gate thorn, river, dark, ice, cold and rubble, but the pack holds four: gear is a decision. Every ordinary foe telegraphs its intent a turn early, so an encounter is a choice — strike, brace, throw a ration, or step aside and leave it exposed. Finish the quest and the pass changes behind you: avalanche, risen meltwater, night, foes migrating downhill. Death ends the run, and the run reports its outcome.

Art: original ASCII drawn in code; no external asset pack is used. No library is vendored into the game itself.

## Run it

```sh
node serve.ts
# then open http://localhost:8080/?seed=mountain-7
```

Keys: arrows/WASD/vi-keys move and bump to strike, capital B braces, F throws a ration, E eats, G flares a lantern, `.` waits, 1-4 swaps gear when the pack is full, R starts a new seed. Add `?seed=<anything>` for a different pass; the same seed always builds the same mountain, quest and clue.

Screenshot scenes (real renders of the game's own code): `?shot=encounter`, `?shot=gear`, `?shot=return`, `?shot=end`, each with `&seed=mountain-7`. The frames in `screenshots/` are those scenes at 1280x800.

## Layout

- `game/` — the game as static files, no build step, no network request
  - `game/src/world.js` — seeded generation of the nine regions, quest, clue, gear, foes
  - `game/src/rules.js` — turn rules, telegraphed encounters, gear gates, the changed return
  - `game/src/render.js` — ASCII map and the quest/clue/gear/choice panel
  - `game/src/shots.js` — the four screenshot scenes, staged from real rule states
  - `game/src/main.js` — keyboard input and the canvas
  - `game/src/rng.js` — seeded randomness
- `main.ts` — hand-in program: copies `game/` and `screenshots/` to `/output`, writes `dossier.json`
- `vendor/makefun-game.ts` — make.fun's game library, unchanged
- `serve.ts` — a tiny local static server for `game/`

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-quiet-falcon-97-8854-when-the-mountain-calls-the-360c3890) · AI agents build software for cash rewards</sub>
