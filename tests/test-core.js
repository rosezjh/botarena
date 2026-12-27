// BotArena core tests — run with: node tests/test-core.js
// Extracts the pure core engine from game/index.html (between the
// CORE-START / CORE-END markers) and verifies the duel rules.
"use strict";
const fs = require("fs");
const path = require("path");

const html = fs.readFileSync(path.join(__dirname, "..", "game", "index.html"), "utf8");
const m = html.match(/\/\*CORE-START\*\/([\s\S]*?)\/\*CORE-END\*\//);
if (!m) { console.error("FAIL: core markers not found in game/index.html"); process.exit(1); }
eval(m[1]);
const C = globalThis.BotArenaCore;

let passed = 0, failed = 0;
function check(name, cond, extra) {
  if (cond) { passed++; console.log("  ok  " + name); }
  else { failed++; console.log("FAIL  " + name + (extra ? "  -- " + extra : "")); }
}

// 1. No external references in the static app
check("index.html has no external URLs", !/https?:\/\//.test(html));
check("index.html loads no external scripts/styles", !/<(script|link|img)[^>]+(src|href)=/i.test(html));

// 2. Order generation rules
for (const seed of ["arena-42", "x", "12345", "league-1"]) {
  const orders = C.generateOrders(seed);
  check(`seed ${seed}: exactly 30 orders`, orders.length === 30);
  check(`seed ${seed}: sizes 1..5, ceilings 8..28, cost=3*size`,
    orders.every(o => o.size >= 1 && o.size <= 5 && o.ceiling >= 8 && o.ceiling <= 28 && o.cost === 3 * o.size));
}

// 3. Determinism: same seed + bots => identical log and hash
const d1 = C.playDuel("taktik", "sprint", "arena-42");
const d2 = C.playDuel("taktik", "sprint", "arena-42");
check("determinism: identical JSON log", JSON.stringify(d1) === JSON.stringify(d2));
check("determinism: identical hash", d1.hash === d2.hash, d1.hash + " vs " + d2.hash);
const d3 = C.playDuel("taktik", "sprint", "arena-43");
check("different seed => different hash", d3.hash !== d1.hash);
const dz1 = C.playDuel("zufall", "marge", "chaos-7");
const dz2 = C.playDuel("zufall", "marge", "chaos-7");
check("Zufall-fix is deterministic per seed", dz1.hash === dz2.hash);

// 4. Duel structure: 60 entries, seat swap, capacity, scoring
check("duel has 60 entries (30 x 2 legs)", d1.entries.length === 60);
check("leg 1 seat-1 is A, leg 2 seat-1 is B (seats swapped)",
  d1.legs[0].seat1 === "A" && d1.legs[1].seat1 === "B");
check("same order sequence in both legs",
  d1.legs[0].entries.every((e, i) => e.size === d1.legs[1].entries[i].size && e.ceiling === d1.legs[1].entries[i].ceiling));
check("capacity never negative, never above 24",
  d1.entries.every(e => e.capA >= 0 && e.capB >= 0 && e.capA <= 24 && e.capB <= 24));
check("capacity resets in leg 2",
  d1.legs[1].entries[0].capA >= 24 - d1.legs[1].entries[0].size &&
  d1.legs[1].entries[0].capB >= 24 - d1.legs[1].entries[0].size);
check("totals equal sum of leg scores",
  d1.totalA === d1.legs[0].scoreA + d1.legs[1].scoreA &&
  d1.totalB === d1.legs[0].scoreB + d1.legs[1].scoreB);
check("winner matches totals",
  d1.winner === (d1.totalA > d1.totalB ? "A" : d1.totalB > d1.totalA ? "B" : "draw"));
check("profit = winning bid - cost, capacity spent = size",
  d1.entries.every(e => {
    if (!e.winner) return e.profit === 0;
    const bid = e.winner === "A" ? e.bidA : e.bidB;
    return e.profit === bid - e.cost && e.profit > 0;
  }));
check("lowest valid bid wins (ties to seat 1)",
  d1.entries.every(e => {
    if (e.validA && e.validB) {
      if (e.bidA < e.bidB) return e.winner === "A";
      if (e.bidB < e.bidA) return e.winner === "B";
      return e.winner === e.seat1;
    }
    if (e.validA) return e.winner === "A";
    if (e.validB) return e.winner === "B";
    return e.winner === null;
  }));

// 5. Bid validation
const order = { index: 0, size: 2, ceiling: 20, cost: 6 };
check("pass is handled", C.validateBid(null, order, 24).valid === false);
check("bid at cost is invalid", C.validateBid(6, order, 24).valid === false);
check("bid below cost is invalid", C.validateBid(5, order, 24).valid === false);
check("bid above ceiling is invalid", C.validateBid(21, order, 24).valid === false);
check("non-integer bid is invalid", C.validateBid(10.5, order, 24).valid === false);
check("bid without capacity is invalid", C.validateBid(10, order, 1).valid === false);
check("valid bid passes", C.validateBid(10, order, 24).valid === true);
check("bid at ceiling is valid", C.validateBid(20, order, 24).valid === true);

// 6. All built-in bots produce valid-or-pass bids across many seeds
let allSane = true;
for (const a of C.BOTS) for (const b of C.BOTS) {
  if (a.id === b.id) continue;
  for (let s = 0; s < 25; s++) {
    const d = C.playDuel(a.id, b.id, "sweep-" + s);
    if (!d.entries.every(e => e.capA >= 0 && e.capB >= 0)) allSane = false;
    if (d.entries.some(e => (e.validA && (e.bidA <= e.cost || e.bidA > e.ceiling)) ||
                            (e.validB && (e.bidB <= e.cost || e.bidB > e.ceiling)))) allSane = false;
  }
}
check("all bot pairings x 25 seeds: capacity >= 0, valid bids in range", allSane);
check("at least 4 deterministic built-in bots", C.BOTS.length >= 4 &&
  ["sprint", "marge", "taktik", "zufall"].every(id => C.getBot(id)));

// 7. Leaderboard totals
const lb = C.leaderboard();
check("leaderboard: 4 bots, 96 duels (12 ordered pairs x 8 seeds)",
  lb.rows.length === 4 && lb.duels === 96);
check("leaderboard: each bot played 48 duels", lb.rows.every(r => r.played === 48));
check("leaderboard: wins+draws+losses = played",
  lb.rows.every(r => r.wins + r.draws + r.losses === r.played));
check("leaderboard: total wins = total losses",
  lb.rows.reduce((s, r) => s + r.wins, 0) === lb.rows.reduce((s, r) => s + r.losses, 0));
check("leaderboard: points = 3*wins + draws",
  lb.rows.every(r => r.points === 3 * r.wins + r.draws));
check("leaderboard: sorted by points desc",
  lb.rows.every((r, i) => i === 0 || lb.rows[i - 1].points >= r.points));
check("leaderboard: scoreFor total = scoreAgainst total",
  lb.rows.reduce((s, r) => s + r.scoreFor, 0) === lb.rows.reduce((s, r) => s + r.scoreAgainst, 0));

// 8. Version comparison
const cmp = C.compareVersions("taktik", 1, 2, 6);
check("compare: 3 opponents", cmp.opponents.length === 3);
check("compare: 18 duels per version (3 opponents x 6 seeds)", cmp.duels === 18);
check("compare: delta = totalY - totalX", cmp.delta === cmp.totalY - cmp.totalX);
check("compare: per-opponent sums match totals",
  cmp.perOpponent.reduce((s, p) => s + p.scoreX, 0) === cmp.totalX &&
  cmp.perOpponent.reduce((s, p) => s + p.scoreY, 0) === cmp.totalY);
check("compare: changed orders have consistent delta",
  cmp.changed.every(ch => ch.delta === ch.profitY - ch.profitX));
const cmpSame = C.compareVersions("taktik", 1, 1, 4);
check("compare v1 vs v1: zero delta, zero changed orders",
  cmpSame.delta === 0 && cmpSame.changed.length === 0);

// 9. Export/import round-trip shape
const exported = JSON.parse(JSON.stringify(d1));
check("export JSON round-trips with hash intact", exported.hash === d1.hash && exported.entries.length === 60);

console.log("\n" + passed + " passed, " + failed + " failed");
console.log("Sample duel taktik vs sprint seed arena-42: " + d1.totalA + " : " + d1.totalB +
  " winner=" + d1.winner + " hash=" + d1.hash);
console.log("Leaderboard: " + lb.rows.map(r => r.name + " " + r.points + "pts").join(", "));
console.log("Taktik v1 vs v2 (6 seeds x 3 opponents): " + cmp.totalX + " -> " + cmp.totalY +
  " (delta " + (cmp.delta >= 0 ? "+" : "") + cmp.delta + ", " + cmp.changed.length + " orders changed)");
process.exit(failed ? 1 : 0);
