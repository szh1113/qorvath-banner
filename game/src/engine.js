// Qorvath Banner — the rules engine. Pure logic, no DOM: movement ranges,
// hit/damage maths, counterattacks, knockback and the Hollow's brain.
// The AI scoring (expected damage + kill bonus + hunting the mender and
// mage first + terrain bonus) was drafted with GPT-6.2-sol and then
// rebalanced and rewritten here.

import { CLASSES, FOES, LEVELS, PARTY, TERRAIN, COLS, ROWS } from './data.js';

export const key = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && x < COLS && y >= 0 && y < ROWS;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));

let nextId = 1;
function makeUnit(side, kind, name, x, y, bonus) {
  const base = side === 'player' ? CLASSES[kind] : FOES[kind];
  const maxHp = base.hp + (side === 'player' ? bonus.hp : 0);
  return {
    id: nextId++, side, kind, name, title: base.title, glyph: base.glyph,
    color: base.color, dark: base.dark, weapon: base.weapon, blurb: base.blurb,
    skill: base.skill ?? null, boss: !!base.boss,
    x, y, vx: x, vy: y, // vx/vy are the animated visual position, in tiles
    maxHp, hp: maxHp,
    atk: base.atk + (side === 'player' ? bonus.atk : 0),
    def: base.def, acc: base.acc, evade: base.evade,
    move: base.move, range: [...base.range], speed: base.speed,
    shield: 0, cooldown: 0, moved: false, acted: false, alive: true,
    flash: 0, lunge: 0, lungeX: 0, lungeY: 0,
  };
}

// carry: { bonus:{hp,atk}, hpFrac:[...] } when marching to the next map.
export function createBattle(levelIndex, carry = null) {
  const level = LEVELS[levelIndex];
  const bonus = carry?.bonus ?? { hp: 0, atk: 0 };
  const units = [];
  PARTY.forEach((p, i) => {
    const [x, y] = level.party[i];
    const u = makeUnit('player', p.cls, p.name, x, y, bonus);
    if (carry?.hpFrac) {
      // Survivors keep their wounds (but recover 40%); the fallen return at half.
      const frac = carry.hpFrac[i];
      u.hp = frac <= 0 ? Math.ceil(u.maxHp / 2)
        : clamp(Math.round(u.maxHp * (frac + 0.4)), 1, u.maxHp);
    }
    units.push(u);
  });
  for (const [kind, x, y] of level.foes) {
    units.push(makeUnit('enemy', kind, FOES[kind].title, x, y, bonus));
  }
  return {
    levelIndex, level, map: level.map, units,
    round: 1, phase: 'player', kills: 0, losses: 0,
  };
}

export const terrainAt = (state, x, y) => TERRAIN[state.map[y][x]];
export const tileChar = (state, x, y) => state.map[y][x];
export function unitAt(state, x, y) {
  return state.units.find((u) => u.alive && u.x === x && u.y === y) ?? null;
}
export const living = (state, side) =>
  state.units.filter((u) => u.alive && (!side || u.side === side));

// Dijkstra over terrain costs. Units block both passing and stopping;
// the mover's own tile is always included at cost 0 with an empty path.
export function reachable(state, unit) {
  const blocked = new Set(
    living(state).filter((u) => u.id !== unit.id).map((u) => key(u.x, u.y)),
  );
  const best = new Map([[key(unit.x, unit.y),
    { x: unit.x, y: unit.y, cost: 0, path: [] }]]);
  const frontier = [best.get(key(unit.x, unit.y))];
  while (frontier.length) {
    frontier.sort((a, b) => a.cost - b.cost);
    const cur = frontier.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (!inBounds(nx, ny) || blocked.has(key(nx, ny))) continue;
      const step = terrainAt(state, nx, ny).cost;
      if (!Number.isFinite(step)) continue;
      const cost = cur.cost + step;
      if (cost > unit.move) continue;
      const prev = best.get(key(nx, ny));
      if (prev && prev.cost <= cost) continue;
      const node = { x: nx, y: ny, cost, path: [...cur.path, [nx, ny]] };
      best.set(key(nx, ny), node);
      frontier.push(node);
    }
  }
  return best;
}

// High ground stretches a ranged weapon by one tile.
export function effectiveRange(state, unit, x = unit.x, y = unit.y, override = null) {
  const [lo, hi] = override ?? unit.range;
  const bonus = hi > 1 && terrainAt(state, x, y).high ? 1 : 0;
  return [lo, hi + bonus];
}

// Broken walls block shots; thornwood and water do not.
export function hasLine(state, x1, y1, x2, y2) {
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1)) * 2;
  for (let i = 1; i < steps; i++) {
    const x = Math.round(x1 + ((x2 - x1) * i) / steps);
    const y = Math.round(y1 + ((y2 - y1) * i) / steps);
    if ((x !== x1 || y !== y1) && (x !== x2 || y !== y2) && tileChar(state, x, y) === '#') {
      return false;
    }
  }
  return true;
}

export function canTarget(state, attacker, defender, fromX = attacker.x, fromY = attacker.y, override = null) {
  if (!defender.alive || attacker.side === defender.side) return false;
  const [lo, hi] = effectiveRange(state, attacker, fromX, fromY, override);
  const d = manhattan(fromX, fromY, defender.x, defender.y);
  if (d < lo || d > hi) return false;
  return d <= 1 || hasLine(state, fromX, fromY, defender.x, defender.y);
}

// Every tile a unit could strike from where it stands (for the red overlay).
export function attackTiles(state, unit, override = null) {
  const [lo, hi] = effectiveRange(state, unit, unit.x, unit.y, override);
  const tiles = new Set();
  for (let y = 0; y < ROWS; y++) {
    for (let x = 0; x < COLS; x++) {
      const d = manhattan(unit.x, unit.y, x, y);
      if (d >= lo && d <= hi && (d <= 1 || hasLine(state, unit.x, unit.y, x, y))) {
        tiles.add(key(x, y));
      }
    }
  }
  return tiles;
}

function hitChance(state, attacker, defender, fromX, fromY, pierce) {
  const notes = [];
  let hit = attacker.acc - defender.evade;
  if (defender.evade) notes.push(`${defender.name} is slippery (−${defender.evade}%)`);
  if (terrainAt(state, defender.x, defender.y).cover && !pierce) {
    hit -= 20;
    notes.push('thornwood cover (−20%)');
  }
  if (terrainAt(state, fromX, fromY).high) {
    hit += 10;
    notes.push('high ground (+10%)');
  } else if (terrainAt(state, defender.x, defender.y).high) {
    hit -= 5;
    notes.push('defender holds the height (−5%)');
  }
  return { hit: clamp(hit, 55, 97), notes };
}

function baseDamage(state, attacker, defender, fromX, fromY, { pierce = false, bonus = 0 } = {}) {
  let dmg = attacker.atk + bonus - Math.floor(defender.def * (pierce ? 0.5 : 1));
  if (terrainAt(state, fromX, fromY).high) dmg += 1;
  if (terrainAt(state, defender.x, defender.y).cover && !pierce) dmg -= 1;
  return Math.max(1, dmg);
}

// What the sidebar shows before you commit: hit %, damage spread, counter.
export function preview(state, attacker, defender, opts = {}) {
  const fromX = opts.fromX ?? attacker.x;
  const fromY = opts.fromY ?? attacker.y;
  const { hit, notes } = hitChance(state, attacker, defender, fromX, fromY, opts.pierce);
  const base = baseDamage(state, attacker, defender, fromX, fromY, opts);
  let counter = null;
  // Judge the counter from the tile the attacker will actually strike from.
  const saved = [attacker.x, attacker.y];
  attacker.x = fromX; attacker.y = fromY;
  if (!opts.noCounter && canTarget(state, defender, attacker, defender.x, defender.y)) {
    const c = hitChance(state, defender, attacker, defender.x, defender.y, false);
    const cBase = Math.max(1, Math.ceil(
      baseDamage(state, defender, attacker, defender.x, defender.y) * 0.7));
    counter = { hit: clamp(c.hit - 10, 40, 95), dmg: cBase };
  }
  attacker.x = saved[0]; attacker.y = saved[1];
  return {
    hit, notes,
    dmgMin: Math.max(1, base - 1), dmgMax: base + 2, dmg: base,
    lethal: base - 1 >= defender.hp + defender.shield,
    counter,
  };
}

export function applyDamage(state, unit, amount) {
  const absorbed = Math.min(unit.shield, amount);
  unit.shield -= absorbed;
  const hpLost = amount - absorbed;
  unit.hp -= hpLost;
  const killed = unit.hp <= 0;
  if (killed) {
    unit.hp = 0;
    unit.alive = false;
    if (unit.side === 'enemy') state.kills += 1; else state.losses += 1;
  }
  return { absorbed, hpLost, killed };
}

export function healUnit(unit, amount) {
  const healed = Math.min(amount, unit.maxHp - unit.hp);
  unit.hp += healed;
  return healed;
}

// One strike, plus the defender's counter if it lives and can reach.
// Returns a full report so the UI can float numbers and explain misses.
export function resolveAttack(state, attacker, defender, rng, opts = {}) {
  const p = preview(state, attacker, defender, opts);
  const report = { preview: p, hit: false, dmg: 0, absorbed: 0, killed: false, counter: null };
  if (!rng.chance(p.hit)) return report;
  report.hit = true;
  const rolled = Math.max(1, p.dmg + rng.int(-1, 2));
  const dealt = applyDamage(state, defender, rolled);
  Object.assign(report, { dmg: rolled, absorbed: dealt.absorbed, killed: dealt.killed });
  if (!dealt.killed && p.counter && rng.chance(p.counter.hit)) {
    const cRolled = Math.max(1, p.counter.dmg + rng.int(-1, 1));
    const cDealt = applyDamage(state, attacker, cRolled);
    report.counter = { hit: true, dmg: cRolled, absorbed: cDealt.absorbed, killed: cDealt.killed };
  } else if (!dealt.killed && p.counter) {
    report.counter = { hit: false, dmg: 0, absorbed: 0, killed: false };
  }
  return report;
}

// Shove Strike's push. Returns { moved, slam } — slam damage if blocked.
export function knockback(state, unit, fromX, fromY) {
  const dx = Math.sign(unit.x - fromX);
  const dy = Math.sign(unit.y - fromY);
  const nx = unit.x + dx, ny = unit.y + dy;
  if (!inBounds(nx, ny) || !Number.isFinite(terrainAt(state, nx, ny).cost) || unitAt(state, nx, ny)) {
    return { moved: false, slam: 3 };
  }
  unit.x = nx; unit.y = ny;
  return { moved: true, slam: 0 };
}

// ---- The Hollow's brain -------------------------------------------------
const TARGET_PRIORITY = { mender: 14, pyromancer: 10, sharpshooter: 8, duelist: 4, vanguard: 0 };
const terrainBonus = (t) => (t.high ? 5 : t.cover ? 4 : t.shrine ? 4 : t.spring ? 3 : 0);

// Choose where to move and whom to hit. Scores every reachable tile against
// every reachable target; falls back to advancing on the nearest foe.
export function chooseEnemyAction(state, enemy) {
  const players = living(state, 'player');
  const moves = reachable(state, enemy);
  let best = null;
  let bestScore = -Infinity;

  for (const node of moves.values()) {
    const tile = terrainAt(state, node.x, node.y);
    const ground = terrainBonus(tile) - node.cost * 0.3;

    // The Warden slams when it can catch two or more of the company.
    if (enemy.boss) {
      const caught = players.filter((p) => manhattan(node.x, node.y, p.x, p.y) <= 1);
      if (caught.length >= 2) {
        const score = caught.length * 16 + ground;
        if (score > bestScore) {
          bestScore = score;
          best = { node, target: null, slam: true, caught: caught.map((p) => p.id) };
        }
      }
    }

    for (const target of players) {
      if (!canTarget(state, enemy, target, node.x, node.y)) continue;
      const p = preview(state, enemy, target, { fromX: node.x, fromY: node.y });
      const expected = (p.hit / 100) * Math.min(p.dmg, target.hp + target.shield);
      const counterRisk = p.counter ? (p.counter.hit / 100) * p.counter.dmg : 0;
      const score =
        expected * 2.2 +
        (p.dmg >= target.hp + target.shield ? 42 : 0) +
        (TARGET_PRIORITY[target.kind] ?? 0) +
        (1 - target.hp / target.maxHp) * 16 -
        counterRisk * 1.1 +
        ground;
      if (score > bestScore) {
        bestScore = score;
        best = { node, target, slam: false };
      }
    }
  }
  if (best) return best;

  // Nothing in reach: close the distance, preferring cover and heights,
  // and (for archers/hexers) not ending up nose-to-nose.
  const [, maxRange] = enemy.range;
  for (const node of moves.values()) {
    const dists = players.map((p) => manhattan(node.x, node.y, p.x, p.y));
    const nearest = Math.min(...dists);
    let score = -Math.max(0, nearest - maxRange) * 10 - nearest * 1.5 +
      terrainBonus(terrainAt(state, node.x, node.y)) - node.cost * 0.3;
    if (nearest < enemy.range[0]) score -= 18;
    if (score > bestScore) {
      bestScore = score;
      best = { node, target: null, slam: false };
    }
  }
  return best;
}

// Turn order for the sidebar: the company by speed, then the Hollow.
export function turnOrder(state) {
  const bySpeed = (a, b) => b.speed - a.speed || a.id - b.id;
  return [
    ...living(state, 'player').sort(bySpeed),
    ...living(state, 'enemy').sort(bySpeed),
  ];
}

export function battleOutcome(state) {
  if (living(state, 'enemy').length === 0) return 'victory';
  if (living(state, 'player').length === 0) return 'defeat';
  return null;
}
