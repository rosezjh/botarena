# BotArena — replayable sealed-bid bot duels

Autonomous bot strategies compete in replayable duels over sealed-bid
delivery orders. Watch a duel live, replay any finished duel order by order
from its seed, check the round-robin league leaderboard, and A/B-test a new
bot version against the same three opponents on identical seeds.

Everything is deterministic: **same seed + same two bots = exactly the same
duel log**, verified by a short duel-log hash shown on the Arena and Replay
screens.

## How to open

No build step, no server, no network. Open `game/index.html` directly in
desktop Chrome (double-click it, or drag it into a browser window). The app
is a single static file with no external assets, fonts, or network requests,
so it also works from `file://` completely offline.

Optional: `node main.ts` copies `game/`, `screenshots/` (if present) and
`dossier.json` into `/output` when writable, otherwise `./output`
(`node main.ts <dir>` to choose the destination). Requires Node 22.

Deep links are supported via the URL hash, e.g.
`game/index.html#screen=replay&seed=arena-42&a=taktik&b=sprint&step=37`
(screens: `arena`, `replay`, `leaderboard`, `compare`, `developer`).

## The rules

- A duel is **30 delivery orders**, played **twice**: leg 2 replays the
  identical order sequence with the **seats swapped** and capacity reset.
- Each order needs **1–5 capacity units** and has a **price ceiling of
  8–28 points** (the ceiling is always at least cost + 1, so a valid bid
  always exists).
- Each bot starts a leg with **24 capacity units**. Cost is **3 points per
  capacity unit**.
- On every order both bots see the order size, the price ceiling, and their
  own remaining capacity, then submit one **hidden integer bid** — or pass.
- A bid is valid only if it is **strictly above cost**, **at or below the
  ceiling**, and the bot has **enough capacity** left. Invalid bids lose the
  order and the log explains why.
- The **lowest valid bid wins**; equal bids are decided by **fixed seat
  priority** (the bot in seat 1 — Bot A in leg 1, Bot B in leg 2).
- The winner spends the capacity and earns **bid − cost** points. The higher
  combined total over both legs wins the duel; equal totals are a draw.

Capacity is the scarce resource (24 units against ~90 units of demand), so
winning cheap orders early can lose you the duel — that tension is the game.

## Screens

1. **Arena** — pick Bot A, Bot B and a seed; play/pause/step forward/back
   through all 60 orders with both bids, the winner, capacity bars, running
   score, a score chart, an order strip and the full order log.
2. **Replay** — load any finished duel from its seed and step through every
   order (slider, buttons, or click a log row). Each order explains *why* it
   was won or lost: lower bid, seat-priority tie-break, pass, or invalid bid.
   Seed and duel-log hash are shown for verification.
3. **Leaderboard** — round-robin of all built-in bots, every pair in both
   seat orders, 8 seeds per pairing (96 duels). Wins/draws/losses, league
   points (3/1/0) and average score per duel, computed live in the browser.
4. **Version Comparison** — run bot version X vs version Y (Sprint, Marge or
   Taktik families) against the same three opponents on the same seeds.
   Shows total-score difference, duel wins, a per-opponent breakdown, and
   every individual order whose outcome or profit changed.
5. **Developer** — the bot interface with a worked example, the built-in bot
   roster, and JSON export/import of a full duel log. Imported logs are
   verified by re-simulating from the seed and comparing hashes.

## Built-in bots

| Bot | Strategy |
| --- | --- |
| **Sprint** | Bids in the lower third of the headroom; wins volume, burns capacity. |
| **Marge** | Keeps ~66% of the headroom as margin; collects late orders rivals can't afford. |
| **Taktik** | Adapts its margin to remaining capacity vs orders left. |
| **Zufall-fix** | Seeded pseudo-random valid bids (passes ~15%) — chaotic but perfectly replayable. |

Each of Sprint, Marge and Taktik also ships a **v2** variant used by the
Version Comparison screen (e.g. Taktik v2 adds order-efficiency filtering:
it passes on poor headroom-per-capacity orders and demands a firmer margin
on the ones it contests).

## Bot interface

A bot is a plain JavaScript function. It receives only the visible state and
returns one integer bid, or `null` to pass:

```js
const myBot = {
  id: "my-bot",
  name: "MyBot",
  color: "#ff7847",
  bid(state) {
    // state = {
    //   orderIndex,  // 0..29 within the leg
    //   ordersLeft,  // including the current order
    //   size,        // capacity units this order needs (1..5)
    //   ceiling,     // max points the order pays (8..28)
    //   cost,        // 3 * size — a valid bid must exceed this
    //   capacity,    // your remaining capacity this leg (starts at 24)
    //   score,       // your points so far this leg
    //   rng          // seeded RNG in [0,1) — use this, not Math.random,
    //                // so replays of the same seed stay identical
    // }
    if (state.capacity < state.size) return null;   // pass
    const headroom = state.ceiling - state.cost;
    if (headroom < 2) return null;                  // not worth it
    return state.cost + Math.max(1, Math.round(headroom / 2));
  }
};
```

## How to add a bot

1. Open `game/index.html` and find the `BOTS` array in the core engine script
   (between the `CORE-START` / `CORE-END` markers).
2. Append an entry with a unique `id`, `name`, `family`, `version: 1`,
   `color`, `tagline`, `description`, and a `bid(state)` function as above.
3. Reload the page. Your bot appears in the Arena/Replay selectors and joins
   the leaderboard round-robin automatically.
4. To A/B-test it, add a `version: 2` variant with the same `family` to the
   `VERSION_BOTS` array and use the Version Comparison screen.

Keep bots **deterministic**: use `state.rng()` for any randomness, never
`Math.random()` or the clock, or replays of the same seed will diverge.

## Duel-log JSON

The Developer screen exports the current duel as JSON: seed, both bots, the
30 orders, both legs, all 60 entries (bids, validity, winner, profit,
capacity and running totals per order), final totals, winner, and the
duel-log `hash`. Importing a log re-simulates it from the seed and verifies
the hash, then loads it into Replay.

## Tests

```sh
node tests/test-core.js
```

Extracts the pure core engine from `game/index.html` and checks the rules:
30 orders per leg, seat swap, capacity never negative, lowest-valid-bid
wins with seat-priority ties, invalid-bid rejection, determinism (identical
log + hash per seed), leaderboard totals, and version-comparison accounting.

## Layout

```
game/index.html   the complete app (engine + UI, single file, offline)
main.ts           Node 22: copies game/, screenshots/, dossier.json to /output or ./output
screenshots/      live duel, replay, leaderboard, version comparison
tests/            core-engine test script
dossier.json      entry summary
LICENSE           MIT
```


---
## 接单定制
想定制小网站 / 小 App / 朗读视频？学生党价格 19.9 元起，先看样品：https://rosezjh.github.io/zjh-custom-studio/
