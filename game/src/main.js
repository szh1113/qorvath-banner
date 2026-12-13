// Qorvath Banner — boot, input, turn flow, sidebar UI and screenshot
// presets. Rules live in engine.js, drawing in art.js, data in data.js.

import { COLS, ROWS, LEVELS } from './data.js';
import {
  createBattle, reachable, attackTiles, canTarget, preview, resolveAttack,
  applyDamage, healUnit, knockback, chooseEnemyAction, turnOrder,
  battleOutcome, living, unitAt, terrainAt, tileChar, hasLine,
  manhattan, key, inBounds,
} from './engine.js';
import { layoutBoard, drawScene } from './art.js';
import { Rng } from './rng.js';
import { sfx, setMuted, isMuted } from './sound.js';

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seedParam = params.get('seed');

const canvas = $('board');
const ctx = canvas.getContext('2d');

const G = {
  state: null,
  rng: new Rng(seedParam ?? (shot ? 'qorvath-shot' : String(Date.now()))),
  selectedId: null,
  inspectId: null,
  activeId: null,
  cursor: { x: 1, y: 2 },
  skillArmed: false,
  busy: false,
  overlay: null, // 'title' | 'help' | 'victory' | 'defeat' | null
  floaters: [],
  particles: [],
  movingIds: new Set(),
  log: [],
  levelCarry: null,
  campaign: { kills: 0, losses: 0, rounds: 0 },
  bannerTimer: 0,
};

const sleep = (ms) => new Promise((r) => setTimeout(r, shot ? Math.min(ms, 30) : ms));
const selected = () => G.state.units.find((u) => u.id === G.selectedId && u.alive) ?? null;
const inspected = () =>
  G.state.units.find((u) => u.id === (G.inspectId ?? G.selectedId) && u.alive) ?? selected();

function logMsg(text, cls = '') {
  G.log.push({ text, cls });
  if (G.log.length > 60) G.log.shift();
  const el = $('log');
  el.innerHTML = G.log.map((l) => `<div class="${l.cls}">${l.text}</div>`).join('');
  el.scrollTop = el.scrollHeight;
}

function banner(text, enemy = false, sticky = false) {
  const el = $('banner');
  el.textContent = text;
  el.className = enemy ? 'enemy' : '';
  clearTimeout(G.bannerTimer);
  if (!sticky && !shot) {
    G.bannerTimer = setTimeout(() => el.classList.add('hidden'), 1700);
  }
}

function floater(unit, text, color, big = false) {
  G.floaters.push({ x: unit.x, y: unit.y, text, color, big, life: 1 });
}
function burst(x, y, color, n = 14, spread = 0.42) {
  for (let i = 0; i < n; i++) {
    G.particles.push({
      x, y,
      ox: (Math.random() - 0.5) * spread, oy: (Math.random() - 0.5) * spread,
      vx: (Math.random() - 0.5) * 0.012, vy: -Math.random() * 0.014 - 0.002,
      r: 2 + Math.random() * 3.4, color, life: 1,
    });
  }
}

// ---------- battle setup ----------
function startLevel(levelIndex, carry = null) {
  G.state = createBattle(levelIndex, carry);
  G.levelCarry = carry;
  G.selectedId = null;
  G.inspectId = null;
  G.activeId = null;
  G.skillArmed = false;
  G.busy = false;
  G.floaters = [];
  G.particles = [];
  G.log = [];
  $('log').innerHTML = '';
  const first = living(G.state, 'player')[0];
  selectUnit(first, false);
  logMsg(`⚑ ${G.state.level.name} — round 1. ${G.state.level.objective}`, 'sys');
  logMsg('Click a banner-bearer, then a blue tile to move. Red tiles are striking range; hover a foe for the odds.', 'dim');
  refreshUI();
}

function startCampaign() {
  G.campaign = { kills: 0, losses: 0, rounds: 0 };
  G.rng = new Rng(seedParam ?? (shot ? 'qorvath-shot' : String(Date.now())));
  hideOverlay();
  startLevel(0, null);
  banner('⚑ Your move');
}

function selectUnit(unit, sound = true) {
  if (!unit) return;
  G.selectedId = unit.id;
  G.inspectId = unit.id;
  G.skillArmed = false;
  G.cursor = { x: unit.x, y: unit.y };
  if (sound) sfx.select();
  refreshUI();
}

// ---------- derived highlights ----------
function moveMapFor(unit) {
  if (!unit || unit.side !== 'player' || unit.moved || unit.acted ||
      G.state.phase !== 'player' || G.busy) return new Map();
  return reachable(G.state, unit);
}

function skillRangeOverride(unit) {
  if (!G.skillArmed || !unit?.skill) return null;
  if (unit.skill.kind === 'pierce') return [2, 4];
  if (unit.skill.kind === 'shove') return [1, 1];
  return null;
}

function currentHighlights() {
  const unit = selected();
  const view = { moveTiles: new Set(), attackTiles: new Set(), skillTiles: new Set(), targetIds: new Set(), path: [] };
  if (!unit || G.state.phase !== 'player' || unit.acted) return view;
  const moves = moveMapFor(unit);
  for (const node of moves.values()) {
    if (node.cost > 0) view.moveTiles.add(key(node.x, node.y));
  }
  const hoverNode = moves.get(key(G.cursor.x, G.cursor.y));
  if (hoverNode && hoverNode.cost > 0) view.path = hoverNode.path;

  if (G.skillArmed && unit.skill) {
    const kind = unit.skill.kind;
    if (kind === 'nova') {
      for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) {
        if (manhattan(unit.x, unit.y, x, y) <= 3 && hasLine(G.state, unit.x, unit.y, x, y)) {
          view.skillTiles.add(key(x, y));
        }
      }
      for (const foe of novaVictims(G.cursor.x, G.cursor.y)) view.targetIds.add(foe.id);
    } else if (kind === 'heal') {
      for (const ally of living(G.state, 'player')) {
        if (manhattan(unit.x, unit.y, ally.x, ally.y) <= 3) view.targetIds.add(ally.id);
      }
    } else {
      view.attackTiles = attackTiles(G.state, unit, skillRangeOverride(unit));
      for (const foe of living(G.state, 'enemy')) {
        if (canTarget(G.state, unit, foe, unit.x, unit.y, skillRangeOverride(unit))) {
          view.targetIds.add(foe.id);
        }
      }
    }
  } else {
    view.attackTiles = attackTiles(G.state, unit);
    for (const foe of living(G.state, 'enemy')) {
      if (canTarget(G.state, unit, foe)) view.targetIds.add(foe.id);
    }
  }
  return view;
}

function novaVictims(tx, ty) {
  return living(G.state, 'enemy').filter((u) => manhattan(tx, ty, u.x, u.y) <= 1);
}

// ---------- animation helpers ----------
async function animateMove(unit, path) {
  if (!path.length) return;
  G.movingIds.add(unit.id);
  for (const [x, y] of path) {
    const fromX = unit.vx, fromY = unit.vy;
    const steps = 7;
    for (let i = 1; i <= steps; i++) {
      unit.vx = fromX + ((x - fromX) * i) / steps;
      unit.vy = fromY + ((y - fromY) * i) / steps;
      await sleep(13);
    }
    unit.vx = x; unit.vy = y;
    sfx.step();
  }
  G.movingIds.delete(unit.id);
}

async function animateLunge(unit, target) {
  unit.lungeX = Math.sign(target.x - unit.x) || (unit.side === 'player' ? 1 : -1);
  unit.lungeY = Math.sign(target.y - unit.y);
  for (const v of [0.45, 0.85, 1, 0.55, 0.2, 0]) {
    unit.lunge = v;
    await sleep(34);
  }
  unit.lunge = 0;
}

function deathFx(unit) {
  burst(unit.x, unit.y, unit.side === 'player' ? '#ffd166' : '#9aa3b2', 22, 0.7);
  floater(unit, '✕ FALLEN', unit.side === 'player' ? '#ff9aa5' : '#ffd166', true);
  sfx.death();
}

// ---------- combat narration ----------
function narrateStrike(attacker, defender, report, label = '') {
  const p = report.preview;
  if (!report.hit) {
    floater(defender, 'MISS', '#ffffff');
    sfx.miss();
    const why = p.notes.length ? ` — ${p.notes.join(', ')}` : ' — the blow goes wide';
    logMsg(`${attacker.name} ${label}strikes at ${defender.name}… <b>MISS</b> (${p.hit}% to hit${why}).`, 'dim');
  } else {
    defender.flash = 1;
    floater(defender, `−${report.dmg}`, defender.side === 'player' ? '#ff8f9a' : '#ffe08a', report.killed);
    burst(defender.x, defender.y, '#ffb703', 12);
    sfx.hit();
    const shieldNote = report.absorbed ? ` (shield soaked ${report.absorbed})` : '';
    logMsg(`${attacker.name} ${label}hits ${defender.name} for <b>${report.dmg}</b>${shieldNote}.` +
      (report.killed ? ` <b>${defender.name} falls!</b>` : ` ${defender.name} at ${defender.hp}/${defender.maxHp} HP.`),
      defender.side === 'enemy' ? 'good' : 'bad');
    if (report.killed) deathFx(defender);
  }
  if (report.counter) {
    if (report.counter.hit) {
      attacker.flash = 1;
      floater(attacker, `−${report.counter.dmg}`, attacker.side === 'player' ? '#ff8f9a' : '#ffe08a');
      logMsg(`↩ ${defender.name} counters ${attacker.name} for <b>${report.counter.dmg}</b>.` +
        (report.counter.killed ? ` <b>${attacker.name} falls!</b>` : ''),
        attacker.side === 'enemy' ? 'good' : 'bad');
      if (report.counter.killed) deathFx(attacker);
    } else {
      floater(attacker, 'MISS', '#ffffff');
      logMsg(`↩ ${defender.name} counters… and misses.`, 'dim');
    }
  }
}

async function doAttack(attacker, defender, opts = {}) {
  if (attacker.range[1] > 1 || opts.pierce) sfx.bow(); else sfx.swing();
  await animateLunge(attacker, defender);
  const report = resolveAttack(G.state, attacker, defender, G.rng, opts);
  narrateStrike(attacker, defender, report, opts.label ?? '');
  refreshUI();
  await sleep(340);
  return report;
}

// ---------- player actions ----------
async function moveSelectedTo(node) {
  const unit = selected();
  G.busy = true;
  refreshUI();
  unit.x = node.x; unit.y = node.y;
  await animateMove(unit, node.path);
  unit.moved = true;
  G.busy = false;
  const terrain = terrainAt(G.state, unit.x, unit.y);
  logMsg(`${unit.name} moves to ${terrain.name.toLowerCase()}.`, 'dim');
  refreshUI();
}

function finishUnit(unit) {
  unit.acted = true;
  unit.moved = true;
  G.skillArmed = false;
  const next = living(G.state, 'player').find((u) => !u.acted);
  if (next) {
    selectUnit(next, false);
  } else {
    G.selectedId = null;
    banner('All acted — End turn (Space)');
    logMsg('Every banner-bearer has acted. Press <b>Space</b> to end the turn.', 'sys');
  }
  refreshUI();
}

async function useSkillOn(unit, x, y) {
  const kind = unit.skill.kind;
  const target = unitAt(G.state, x, y);
  if (kind === 'shield') return; // instant, handled by the button
  if (kind === 'heal') {
    if (!target || target.side !== 'player' || manhattan(unit.x, unit.y, x, y) > 3) {
      logMsg('Mend needs an ally within 3 tiles. Click a highlighted ally, or Esc to cancel.', 'dim');
      return;
    }
    if (target.hp >= target.maxHp) {
      logMsg(`${target.name} is already at full health — Mend would be wasted.`, 'dim');
      return;
    }
    G.busy = true;
    const healed = healUnit(target, 12);
    floater(target, `+${healed}`, '#7dffb0', true);
    burst(target.x, target.y, '#2ec4a6', 16);
    sfx.heal();
    logMsg(`✚ ${unit.name} mends ${target.name} for <b>${healed}</b> HP (${target.hp}/${target.maxHp}).`, 'good');
    unit.cooldown = unit.skill.cooldown;
    G.busy = false;
    finishUnit(unit);
    checkOutcome();
    return;
  }
  if (kind === 'nova') {
    if (manhattan(unit.x, unit.y, x, y) > 3 || !hasLine(G.state, unit.x, unit.y, x, y)) {
      logMsg('Ember Nova reaches 3 tiles and needs a clear line past walls.', 'dim');
      return;
    }
    const victims = novaVictims(x, y);
    if (!victims.length) {
      logMsg('No foe would be caught there — pick a tile beside the Hollow.', 'dim');
      return;
    }
    G.busy = true;
    refreshUI();
    sfx.nova();
    burst(x, y, '#ff8c3c', 34, 1.1);
    burst(x, y, '#ffd166', 20, 0.8);
    await sleep(260);
    for (const foe of victims) {
      if (G.rng.chance(85)) {
        const dmg = Math.max(1, 8 - Math.floor(foe.def / 2));
        const dealt = applyDamage(G.state, foe, dmg);
        foe.flash = 1;
        floater(foe, `−${dmg}`, '#ffb703', dealt.killed);
        logMsg(`🔥 Ember Nova burns ${foe.name} for <b>${dmg}</b>.` +
          (dealt.killed ? ` <b>${foe.name} falls!</b>` : ''), 'good');
        if (dealt.killed) deathFx(foe);
      } else {
        floater(foe, 'MISS', '#ffffff');
        logMsg(`🔥 ${foe.name} twists clear of the nova (85% to hit).`, 'dim');
      }
    }
    unit.cooldown = unit.skill.cooldown;
    G.busy = false;
    finishUnit(unit);
    checkOutcome();
    return;
  }
  // shove / pierce: a strike with extras
  if (!target || target.side !== 'enemy' ||
      !canTarget(G.state, unit, target, unit.x, unit.y, skillRangeOverride(unit))) {
    logMsg(kind === 'pierce'
      ? 'Piercing Shot needs a foe at range 2–4 with a clear line.'
      : 'Shove Strike needs an adjacent foe.', 'dim');
    return;
  }
  G.busy = true;
  refreshUI();
  const opts = kind === 'pierce'
    ? { pierce: true, label: 'piercing shot — ' }
    : { bonus: 2, noCounter: true, label: 'shove-strikes — ' };
  if (kind === 'shove') sfx.shove();
  const report = await doAttack(unit, target, opts);
  if (kind === 'shove' && report.hit && target.alive) {
    const push = knockback(G.state, target, unit.x, unit.y);
    if (push.moved) {
      logMsg(`💨 ${target.name} is shoved back a tile.`, 'good');
      await animateMove(target, [[target.x, target.y]]);
    } else {
      const dealt = applyDamage(G.state, target, push.slam);
      target.flash = 1;
      floater(target, `−${push.slam} SLAM`, '#ffd166');
      logMsg(`💥 ${target.name} slams into the obstacle for <b>${push.slam}</b> more.` +
        (dealt.killed ? ` <b>${target.name} falls!</b>` : ''), 'good');
      if (dealt.killed) deathFx(target);
    }
  }
  unit.cooldown = unit.skill.cooldown;
  G.busy = false;
  finishUnit(unit);
  checkOutcome();
}

async function clickTile(x, y) {
  if (!inBounds(x, y) || G.overlay || G.busy || G.state.phase !== 'player') return;
  G.cursor = { x, y };
  const unit = selected();
  const clicked = unitAt(G.state, x, y);

  if (unit && G.skillArmed && !unit.acted) {
    await useSkillOn(unit, x, y);
    refreshUI();
    return;
  }
  if (clicked?.side === 'player' && !clicked.acted) {
    selectUnit(clicked);
    return;
  }
  if (unit && !unit.acted && clicked?.side === 'enemy' && canTarget(G.state, unit, clicked)) {
    G.busy = true;
    refreshUI();
    await doAttack(unit, clicked);
    G.busy = false;
    finishUnit(unit);
    checkOutcome();
    return;
  }
  if (unit && !unit.moved && !unit.acted) {
    const node = moveMapFor(unit).get(key(x, y));
    if (node && node.cost > 0) {
      await moveSelectedTo(node);
      const targets = living(G.state, 'enemy').filter((foe) => canTarget(G.state, unit, foe));
      if (targets.length) {
        logMsg(`${unit.name} can strike ${targets.map((t) => t.name).join(', ')} — hover for odds, click to attack.`, 'dim');
      }
      refreshUI();
      return;
    }
  }
  if (clicked) {
    G.inspectId = clicked.id;
    if (clicked.side === 'enemy' && unit && !unit.acted) {
      const d = manhattan(unit.x, unit.y, clicked.x, clicked.y);
      const [lo, hi] = unit.range;
      if (d < lo) logMsg(`${clicked.name} is too close for ${unit.name}'s weapon (min range ${lo}). Step back or use a skill.`, 'dim');
      else if (d > hi + 1) logMsg(`${clicked.name} is out of ${unit.name}'s range (${lo}–${hi}). Move closer first.`, 'dim');
      else if (!hasLine(G.state, unit.x, unit.y, clicked.x, clicked.y)) {
        logMsg(`A broken wall blocks ${unit.name}'s shot at ${clicked.name}.`, 'dim');
      }
    }
  }
  refreshUI();
}

// ---------- turn flow ----------
function phaseStartEffects(side) {
  for (const unit of living(G.state, side)) {
    const terrain = terrainAt(G.state, unit.x, unit.y);
    if (terrain.spring && unit.hp < unit.maxHp) {
      const healed = healUnit(unit, 6);
      floater(unit, `+${healed}`, '#7dd7ff');
      logMsg(`💧 The spring restores ${healed} HP to ${unit.name}.`, side === 'player' ? 'good' : 'bad');
    }
    if (terrain.shrine && unit.shield < 6) {
      unit.shield = 6;
      floater(unit, '⛨6', '#8fdcff');
      logMsg(`⚑ The shrine shields ${unit.name} (6).`, side === 'player' ? 'good' : 'bad');
    }
  }
}

async function enemyPhase() {
  const state = G.state;
  state.phase = 'enemy';
  G.selectedId = null;
  G.skillArmed = false;
  banner('☠ The Hollow move', true);
  sfx.enemyTurn();
  logMsg(`— Round ${state.round}: the Hollow move. —`, 'sys');
  phaseStartEffects('enemy');
  for (const foe of living(state, 'enemy')) {
    if (foe.cooldown > 0) foe.cooldown -= 1;
  }
  refreshUI();
  await sleep(650);

  const order = living(state, 'enemy').sort((a, b) => b.speed - a.speed || a.id - b.id);
  for (const foe of order) {
    if (!foe.alive || battleOutcome(state)) break;
    G.activeId = foe.id;
    G.inspectId = foe.id;
    // The Warden's slam needs a round to recover between uses.
    const wasBoss = foe.boss;
    if (foe.cooldown > 0) foe.boss = false;
    const action = chooseEnemyAction(state, foe);
    foe.boss = wasBoss;
    refreshUI();
    await sleep(320);
    if (action?.node.path.length) {
      foe.x = action.node.x; foe.y = action.node.y;
      await animateMove(foe, action.node.path);
    }
    if (action?.slam) {
      foe.cooldown = 2;
      sfx.nova();
      burst(foe.x, foe.y, '#c9a227', 30, 1.1);
      logMsg(`💥 The Hollow Warden slams the ground!`, 'bad');
      await sleep(240);
      for (const id of action.caught) {
        const victim = state.units.find((u) => u.id === id && u.alive);
        if (!victim) continue;
        if (G.rng.chance(85)) {
          const dmg = Math.max(1, 7 - Math.floor(victim.def / 2));
          const dealt = applyDamage(state, victim, dmg);
          victim.flash = 1;
          floater(victim, `−${dmg}`, '#ff8f9a', dealt.killed);
          logMsg(`The slam hits ${victim.name} for <b>${dmg}</b>.` +
            (dealt.killed ? ` <b>${victim.name} falls!</b>` : ''), 'bad');
          if (dealt.killed) deathFx(victim);
        } else {
          floater(victim, 'MISS', '#ffffff');
          logMsg(`${victim.name} rides out the slam unharmed (85% to hit).`, 'dim');
        }
      }
      refreshUI();
      await sleep(380);
    } else if (action?.target?.alive) {
      await doAttack(foe, action.target);
    } else {
      logMsg(`${foe.name} advances through the ${terrainAt(state, foe.x, foe.y).name.toLowerCase()}.`, 'dim');
      await sleep(200);
    }
    G.activeId = null;
    refreshUI();
    if (checkOutcome()) return;
    await sleep(180);
  }

  state.round += 1;
  state.phase = 'player';
  for (const unit of living(state, 'player')) {
    unit.moved = false;
    unit.acted = false;
    if (unit.cooldown > 0) unit.cooldown -= 1;
  }
  phaseStartEffects('player');
  banner(`⚑ Round ${state.round} — your move`);
  sfx.turn();
  logMsg(`— Round ${state.round}: your move. —`, 'sys');
  const first = living(state, 'player')[0];
  if (first) selectUnit(first, false);
  refreshUI();
}

async function endTurn() {
  if (G.busy || G.overlay || G.state.phase !== 'player') return;
  const unacted = living(G.state, 'player').filter((u) => !u.acted);
  if (unacted.length) {
    logMsg(`${unacted.map((u) => u.name).join(', ')} could still act — ending the turn anyway.`, 'dim');
  }
  G.busy = true;
  refreshUI();
  await enemyPhase();
  G.busy = false;
  refreshUI();
}

function checkOutcome() {
  const outcome = battleOutcome(G.state);
  if (!outcome || G.overlay) return !!outcome;
  G.campaign.kills += G.state.kills;
  G.campaign.losses += G.state.losses;
  G.campaign.rounds += G.state.round;
  if (outcome === 'victory') {
    sfx.victory();
    showVictory();
  } else {
    sfx.defeat();
    showDefeat();
  }
  refreshUI();
  return true;
}

// ---------- overlays ----------
function showOverlay(kind, html) {
  G.overlay = kind;
  const el = $('overlay');
  $('overlayCard').innerHTML = html;
  el.classList.remove('hidden');
}
function hideOverlay() {
  G.overlay = null;
  $('overlay').classList.add('hidden');
}

function partyChips() {
  return living(G.state, 'player').map((u) =>
    `<span class="chip"><span class="dot" style="background:${u.color}">${u.glyph}</span>${u.name.replace(/^Hollow /, '')} · ${u.title}</span>`,
  ).join('');
}

function showTitle() {
  showOverlay('title', `
    <div class="kicker">A TURN-BASED TACTICS CAMPAIGN</div>
    <h1>QORVATH <span>BANNER</span></h1>
    <p class="sub">The bell of Qorvath stopped a hundred years ago, and its garrison
    never stood down. Lead five banner-bearers across three maps — thornwood cover,
    high ground, a healing spring and a banner shrine — and break the Hollow court.
    Every unit moves, then strikes: shove foes into walls, nova a cluster,
    shield the line, mend the wounded. The Hollow hunt your mender first.</p>
    <div class="partyrow">${partyChips()}</div>
    <button class="big-btn" id="ovStart" type="button">⚑ Raise the banner</button>
    <button class="ghost-btn" id="ovHelp" type="button">How to play</button>
    <p class="sub" style="font-size:12.5px">Mouse or keyboard · 3 maps · no downloads, everything drawn &amp; sounded in code</p>`);
  $('ovStart').onclick = () => startCampaign();
  $('ovHelp').onclick = () => showHelp('title');
}

function showHelp(backTo = null) {
  showOverlay('help', `
    <h2>How to play</h2>
    <div class="helpgrid">
      <div><h4>YOUR TURN</h4><ul>
        <li>Click a banner-bearer, then a <b style="color:#8ce1ff">blue tile</b> to move.</li>
        <li><b style="color:#ff8f9a">Red tiles</b> are striking range. Hover a foe to see hit %, damage and its counter, then click to strike.</li>
        <li>Each unit moves once and acts once (attack, skill, or Wait). <b>Space</b> ends the turn; then the Hollow move.</li>
        <li>Win a map by defeating every foe. Lose if the company falls.</li>
      </ul></div>
      <div><h4>TERRAIN</h4><ul>
        <li><b>Thornwood</b>: −20% to be hit, −1 damage taken, costs 2 to enter.</li>
        <li><b>High ground</b>: +10% hit, +1 damage, +1 range for bows &amp; staves.</li>
        <li><b>Spring</b> heals 6 HP at turn start; the <b>shrine</b> grants a 6-point shield.</li>
        <li>Water and broken walls block movement; walls also block shots.</li>
      </ul></div>
      <div><h4>SKILLS (Q)</h4><ul>
        <li><b>Shieldwall</b> — shield self + adjacent allies.</li>
        <li><b>Shove Strike</b> — knockback; slam into walls for +3.</li>
        <li><b>Piercing Shot</b> — range 4, ignores cover.</li>
        <li><b>Ember Nova</b> — splash fire, no counterattack.</li>
        <li><b>Mend</b> — heal an ally 12 HP.</li>
      </ul></div>
      <div><h4>KEYS</h4><ul>
        <li>Arrows/WASD cursor · Enter confirm · Esc cancel</li>
        <li>Tab next unit · 1–5 pick a bearer · Q skill · E wait</li>
        <li>Space end turn · H help · M mute</li>
        <li>Survivors carry wounds to the next map (and grow stronger); the fallen return at half strength.</li>
      </ul></div>
    </div>
    <button class="big-btn" id="ovBack" type="button">${backTo === 'title' ? 'Back' : 'Back to battle'}</button>`);
  $('ovBack').onclick = () => (backTo === 'title' ? showTitle() : hideOverlay());
}

function tallyHtml() {
  const survivors = living(G.state, 'player');
  return `<div class="tally">
    <div><span>Map</span><b>${G.state.level.name}</b></div>
    <div><span>Rounds</span><b>${G.state.round}</b></div>
    <div><span>Hollow felled</span><b>${G.campaign.kills}</b></div>
    <div><span>Banner-bearers standing</span><b>${survivors.length} / 5</b></div>
    <div><span>Campaign rounds</span><b>${G.campaign.rounds}</b></div>
  </div>`;
}

function showVictory() {
  const last = G.state.levelIndex >= LEVELS.length - 1;
  showOverlay('victory', `
    <div class="kicker">${last ? 'THE BANNER RISES' : 'MAP CLEARED'}</div>
    <h2>${last ? '🏆 Qorvath is free' : '⚑ Victory!'}</h2>
    <p class="sub">${last
      ? 'The Hollow Warden kneels, the crown-spikes rust, and somewhere above the gate a bell remembers how to ring. The company stands beneath a banner that flies again.'
      : `${G.state.level.name} is yours. The company rests, mends what it can, and grows hardier: +2 max HP, +1 attack for the road ahead.`}</p>
    ${tallyHtml()}
    ${last
      ? '<button class="big-btn" id="ovAgain" type="button">↻ Play the campaign again</button>'
      : `<button class="big-btn" id="ovNext" type="button">March to ${LEVELS[G.state.levelIndex + 1].name} →</button>
         <button class="ghost-btn" id="ovAgain" type="button">Restart campaign</button>`}`);
  $('ovAgain').onclick = () => startCampaign();
  if (!last) {
    $('ovNext').onclick = () => {
      const party = G.state.units.filter((u) => u.side === 'player');
      const prevBonus = G.levelCarry?.bonus ?? { hp: 0, atk: 0 };
      const carry = {
        bonus: { hp: prevBonus.hp + 2, atk: prevBonus.atk + 1 },
        hpFrac: party.map((u) => (u.alive ? u.hp / u.maxHp : 0)),
      };
      const next = G.state.levelIndex + 1;
      hideOverlay();
      startLevel(next, carry);
      banner(`⚑ ${LEVELS[next].name}`);
    };
  }
}

function showDefeat() {
  showOverlay('defeat', `
    <div class="kicker">THE BANNER FALLS</div>
    <h2>☠ The Hollow hold ${G.state.level.name}</h2>
    <p class="sub">The company is scattered into the thornwood. The bell stays silent — this time.
    Hold the spring, fight from the trees, and never let them reach Pellin.</p>
    ${tallyHtml()}
    <button class="big-btn" id="ovRetry" type="button">↻ Retry this map</button>
    <button class="ghost-btn" id="ovAgain" type="button">Restart campaign</button>`);
  $('ovRetry').onclick = () => {
    // Undo this attempt's tally so retries don't inflate the campaign.
    G.campaign.kills -= G.state.kills;
    G.campaign.losses -= G.state.losses;
    G.campaign.rounds -= G.state.round;
    hideOverlay();
    startLevel(G.state.levelIndex, G.levelCarry);
    banner('⚑ Your move');
  };
  $('ovAgain').onclick = () => startCampaign();
}

// ---------- sidebar UI ----------
const TERRAIN_NOTES = {
  '.': 'Open ground — no bonus.',
  F: 'Thornwood — −20% to be hit, −1 damage taken.',
  H: 'High ground — +10% hit, +1 damage, +1 ranged reach.',
  W: 'Deep water — impassable.',
  '#': 'Broken wall — blocks movement and shots.',
  S: 'Healing spring — +6 HP at the start of the turn.',
  C: 'Banner shrine — 6-point shield at the start of the turn.',
};

function refreshUI() {
  const state = G.state;
  if (!state) return;
  $('mapName').textContent = `Map ${state.levelIndex + 1} of ${LEVELS.length} · ${state.level.name}`;
  $('roundInfo').textContent = `${state.round} · ${state.phase === 'player' ? 'Your move' : 'Hollow move'}`;
  $('foesLeft').textContent = String(living(state, 'enemy').length);
  $('objective').textContent = state.level.objective;

  const unit = inspected();
  const card = $('unitCard');
  if (unit) {
    const frac = Math.max(0, unit.hp / unit.maxHp);
    const hpColor = frac > 0.45 ? '#57cc5e' : frac > 0.22 ? '#ffb703' : '#ef476f';
    const rangeText = unit.range[0] === unit.range[1] ? `${unit.range[0]}` : `${unit.range[0]}–${unit.range[1]}`;
    card.innerHTML = `
      <div class="uhead">
        <div class="badge" style="background:${unit.color}">${unit.glyph}</div>
        <div>
          <h2>${unit.name}</h2>
          <div class="utitle">${unit.title} · ${unit.weapon}${unit.side === 'enemy' ? ' · ☠ Hollow' : ''}</div>
        </div>
      </div>
      <div class="hpbar"><div class="hpfill" style="width:${frac * 100}%;background:${hpColor}"></div></div>
      <div class="hptext">HP ${unit.hp} / ${unit.maxHp}${unit.shield ? ` <span class="shield">⛨ shield ${unit.shield}</span>` : ''}
        ${unit.side === 'player' && unit.acted ? ' · ✓ acted' : ''}${unit.side === 'player' && unit.moved && !unit.acted ? ' · moved' : ''} · 📍 ${terrainAt(state, unit.x, unit.y).name}</div>
      <div class="stats">
        <div><label>ATK</label><b>${unit.atk}</b></div>
        <div><label>DEF</label><b>${unit.def}</b></div>
        <div><label>MOVE</label><b>${unit.move}</b></div>
        <div><label>RANGE</label><b>${rangeText}</b></div>
        <div><label>SPEED</label><b>${unit.speed}</b></div>
      </div>
      ${unit.skill ? `<div class="skillline"><b>${unit.skill.name}</b>${unit.cooldown ? ` (ready in ${unit.cooldown})` : ''} — ${unit.skill.text}</div>` : ''}
      <div class="terrainline">${TERRAIN_NOTES[tileChar(state, unit.x, unit.y)]}</div>
      <div class="blurb">${unit.blurb}</div>`;
  }

  // damage / skill preview for the tile under the cursor
  const sel = selected();
  const previewEl = $('preview');
  let previewHtml = '';
  if (sel && state.phase === 'player' && !sel.acted && !G.busy) {
    const target = unitAt(state, G.cursor.x, G.cursor.y);
    if (G.skillArmed && sel.skill?.kind === 'nova' &&
        manhattan(sel.x, sel.y, G.cursor.x, G.cursor.y) <= 3) {
      const victims = novaVictims(G.cursor.x, G.cursor.y);
      previewHtml = `<h3>🔥 Ember Nova</h3>
        <div class="prow"><span>Catches</span><b>${victims.length ? victims.map((v) => v.name).join(', ') : 'nobody'}</b></div>
        <div class="prow"><span>Hit / damage</span><b>85% · 8 fire</b></div>
        <div class="notes">No counterattack. Click to detonate, Esc to cancel.</div>`;
    } else if (G.skillArmed && sel.skill?.kind === 'heal' && target?.side === 'player' &&
        manhattan(sel.x, sel.y, target.x, target.y) <= 3) {
      previewHtml = `<h3>✚ Mend → ${target.name}</h3>
        <div class="prow"><span>Heals</span><b>+${Math.min(12, target.maxHp - target.hp)} HP</b></div>
        <div class="prow"><span>${target.name} HP</span><b>${target.hp} → ${Math.min(target.maxHp, target.hp + 12)} / ${target.maxHp}</b></div>`;
    } else if (target?.side === 'enemy') {
      const override = skillRangeOverride(sel);
      if (canTarget(state, sel, target, sel.x, sel.y, override)) {
        const opts = G.skillArmed && sel.skill?.kind === 'pierce' ? { pierce: true }
          : G.skillArmed && sel.skill?.kind === 'shove' ? { bonus: 2, noCounter: true } : {};
        const p = preview(state, sel, target, opts);
        previewHtml = `<h3>${G.skillArmed ? sel.skill.name : 'Strike'} → ${target.name}</h3>
          <div class="prow"><span>Hit <b>${p.hit}%</b> · Damage</span><b>${p.dmgMin}–${p.dmgMax}</b>${p.lethal ? '<span class="lethal">LETHAL</span>' : ''}</div>
          <div class="prow"><span>${target.name} HP</span><b>${target.hp} / ${target.maxHp}${target.shield ? ` ⛨${target.shield}` : ''}</b></div>
          ${p.counter
            ? `<div class="prow"><span>Counterattack</span><b class="bad">${p.counter.hit}% · ~${p.counter.dmg} dmg</b></div>`
            : '<div class="prow"><span>Counterattack</span><b>none — out of its reach</b></div>'}
          ${p.notes.length ? `<div class="notes">${p.notes.join(' · ')}</div>` : ''}`;
      }
    }
  }
  previewEl.innerHTML = previewHtml;
  previewEl.classList.toggle('hidden', !previewHtml);

  // actions
  const canAct = sel && state.phase === 'player' && !sel.acted && !G.busy && !G.overlay;
  const skillBtn = $('btnSkill');
  if (sel?.skill) {
    skillBtn.textContent = sel.cooldown
      ? `${sel.skill.name} (${sel.cooldown})`
      : sel.skill.name;
  } else {
    skillBtn.textContent = 'Skill';
  }
  skillBtn.disabled = !canAct || !sel?.skill || sel.cooldown > 0;
  skillBtn.classList.toggle('armed', G.skillArmed);
  $('btnWait').disabled = !canAct;
  $('btnEnd').disabled = G.busy || !!G.overlay || state.phase !== 'player';

  // turn order chips
  $('order').innerHTML = turnOrder(state).map((u, i, arr) => {
    const sep = u.side === 'enemy' && arr[i - 1]?.side === 'player'
      ? '<span class="chip" style="border:none;background:none;padding:2px">☠</span>' : '';
    const cls = ['chip', u.side,
      u.side === 'player' && u.acted && state.phase === 'player' ? 'acted' : '',
      G.selectedId === u.id ? 'selected' : '',
      G.activeId === u.id ? 'active' : ''].join(' ');
    return `${sep}<span class="${cls}" title="${u.title} · speed ${u.speed}">
      <span class="dot" style="background:${u.color}">${u.glyph}</span>${u.name.replace(/^Hollow /, '')}
      <span class="chp">${u.hp}/${u.maxHp}${u.shield ? ` ⛨${u.shield}` : ''}</span></span>`;
  }).join('');
}

// ---------- input ----------
function canvasLayout() {
  const rect = canvas.getBoundingClientRect();
  return { rect, layout: layoutBoard(rect.width, rect.height) };
}
function eventTile(event) {
  const { rect, layout } = canvasLayout();
  const px = event.clientX - rect.left;
  const py = event.clientY - rect.top;
  const x = Math.floor((px - layout.ox) / layout.tw);
  const y = Math.floor((py - layout.oy) / layout.th);
  return inBounds(x, y) ? { x, y } : null;
}

canvas.addEventListener('mousemove', (event) => {
  const tile = eventTile(event);
  if (tile && (tile.x !== G.cursor.x || tile.y !== G.cursor.y)) {
    G.cursor = tile;
    refreshUI();
  }
});
canvas.addEventListener('click', (event) => {
  const tile = eventTile(event);
  if (tile) clickTile(tile.x, tile.y);
});

async function armSkill() {
  const unit = selected();
  if (!unit?.skill || unit.acted || unit.cooldown > 0 || G.busy || G.overlay ||
      G.state.phase !== 'player') return;
  if (unit.skill.kind === 'shield') {
    G.busy = true;
    const allies = living(G.state, 'player').filter(
      (u) => manhattan(unit.x, unit.y, u.x, u.y) <= 1);
    for (const ally of allies) {
      ally.shield = Math.max(ally.shield, 7);
      floater(ally, '⛨7', '#8fdcff');
      burst(ally.x, ally.y, '#8fdcff', 10);
    }
    sfx.shield();
    logMsg(`⛨ ${unit.name} raises Shieldwall over ${allies.map((a) => a.name).join(', ')}.`, 'good');
    unit.cooldown = unit.skill.cooldown;
    G.busy = false;
    finishUnit(unit);
    return;
  }
  G.skillArmed = !G.skillArmed;
  if (G.skillArmed) {
    sfx.select();
    logMsg(`${unit.skill.name} ready — ${unit.skill.text} (Esc cancels)`, 'dim');
  }
  refreshUI();
}

$('btnSkill').onclick = armSkill;
$('btnWait').onclick = () => {
  const unit = selected();
  if (unit && !unit.acted && !G.busy && G.state.phase === 'player') {
    logMsg(`${unit.name} holds position and waits.`, 'dim');
    finishUnit(unit);
  }
};
$('btnEnd').onclick = endTurn;
$('btnHelp').onclick = () => { if (!G.overlay) showHelp(); };
$('btnRestart').onclick = () => {
  if (G.busy) return;
  hideOverlay();
  startLevel(G.state.levelIndex, G.levelCarry);
  banner('⚑ Your move');
};
$('btnSound').onclick = () => {
  setMuted(!isMuted());
  $('btnSound').textContent = isMuted() ? '🔇' : '🔊';
};

window.addEventListener('keydown', (event) => {
  const k = event.key;
  if (['Tab', ' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(k)) {
    event.preventDefault();
  }
  if (k === 'm' || k === 'M') { $('btnSound').click(); return; }
  if (G.overlay) {
    if (k === 'Escape' && G.overlay === 'help') hideOverlay();
    if (k === 'Enter' && G.overlay === 'title') startCampaign();
    return;
  }
  const moves = {
    ArrowUp: [0, -1], w: [0, -1], ArrowDown: [0, 1], s: [0, 1],
    ArrowLeft: [-1, 0], a: [-1, 0], ArrowRight: [1, 0], d: [1, 0],
  };
  if (moves[k]) {
    const [dx, dy] = moves[k];
    G.cursor = {
      x: Math.min(COLS - 1, Math.max(0, G.cursor.x + dx)),
      y: Math.min(ROWS - 1, Math.max(0, G.cursor.y + dy)),
    };
    refreshUI();
  } else if (k === 'Enter') {
    clickTile(G.cursor.x, G.cursor.y);
  } else if (k === ' ') {
    endTurn();
  } else if (k === 'Escape') {
    if (G.skillArmed) G.skillArmed = false;
    else { G.selectedId = null; G.inspectId = null; }
    refreshUI();
  } else if (k === 'Tab') {
    const ready = living(G.state, 'player').filter((u) => !u.acted);
    if (ready.length) {
      const idx = ready.findIndex((u) => u.id === G.selectedId);
      selectUnit(ready[(idx + 1) % ready.length]);
    }
  } else if (k === 'q' || k === 'Q') {
    armSkill();
  } else if (k === 'e' || k === 'E') {
    $('btnWait').click();
  } else if (k === 'h' || k === 'H') {
    showHelp();
  } else if (/^[1-5]$/.test(k)) {
    const unit = living(G.state, 'player')[Number(k) - 1];
    if (unit && !unit.acted) selectUnit(unit);
    else if (unit) { G.inspectId = unit.id; refreshUI(); }
  }
});

// ---------- render loop ----------
function resize() {
  const wrap = $('boardWrap');
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.max(320, Math.floor(wrap.clientWidth * dpr));
  canvas.height = Math.max(240, Math.floor(wrap.clientHeight * dpr));
  canvas.dataset.dpr = String(dpr);
}
new ResizeObserver(resize).observe($('boardWrap'));
resize();

let lastTime = performance.now();
function frame(now) {
  const dt = Math.min(50, now - lastTime);
  lastTime = now;
  if (!shot) {
    for (const f of G.floaters) f.life -= dt / 1400;
    G.floaters = G.floaters.filter((f) => f.life > 0);
    for (const p of G.particles) {
      p.life -= dt / 750;
      p.ox += p.vx * (dt / 16);
      p.oy += p.vy * (dt / 16);
      p.vy += 0.00035 * (dt / 16);
    }
    G.particles = G.particles.filter((p) => p.life > 0);
    for (const u of G.state.units) if (u.flash > 0) u.flash -= dt / 320;
  }
  const dpr = Number(canvas.dataset.dpr || 1);
  const w = canvas.width / dpr, h = canvas.height / dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const highlights = currentHighlights();
  drawScene(ctx, {
    state: G.state,
    layout: layoutBoard(w, h),
    time: shot ? 1200 : now,
    phase: G.state.phase,
    selectedId: G.selectedId,
    activeId: G.activeId,
    cursor: G.overlay ? null : G.cursor,
    movingIds: G.movingIds,
    floaters: G.floaters,
    particles: G.particles,
    ...highlights,
  });
  requestAnimationFrame(frame);
}

// ---------- screenshot presets (deterministic, real renders) ----------
function place(unit, x, y, hp = null) {
  unit.x = x; unit.y = y; unit.vx = x; unit.vy = y;
  if (hp !== null) unit.hp = hp;
}
const byKind = (kind) => G.state.units.find((u) => u.kind === kind);
const foesByKind = (kind) => G.state.units.filter((u) => u.kind === kind);

function setupShot(name) {
  if (name === 'title') {
    startLevel(0, null);
    showTitle();
    return;
  }
  if (name === 'battle') {
    startLevel(0, null);
    G.state.round = 3;
    place(byKind('vanguard'), 5, 4, 29);
    place(byKind('duelist'), 4, 5, 27);
    place(byKind('sharpshooter'), 2, 3, 23); // on the hill: range 2–4
    place(byKind('pyromancer'), 3, 6, 18);
    place(byKind('mender'), 2, 5, 24);
    const [r1, r2, r3] = foesByKind('raider');
    place(r1, 5, 3, 13);
    place(r2, 7, 4, 20);
    place(r3, 10, 5, 20);
    place(byKind('skitter'), 7, 6, 16);
    place(byKind('hexer'), 8, 3, 18);
    byKind('vanguard').shield = 7;
    G.log = [];
    $('log').innerHTML = '';
    logMsg('⚑ Round 3 — Thalor holds the bridge spring, shielded by his own Shieldwall.', 'sys');
    logMsg('Rennik shove-strikes the Hollow Raider for <b>12</b> — it slams into the thornwood.', 'good');
    logMsg('Ysolt takes the high ground: range 2–4, +10% to hit.', 'dim');
    logMsg('The Hexer curses Osska for <b>8</b>. Pellin is already moving to mend her.', 'bad');
    selectUnit(byKind('sharpshooter'), false);
    G.cursor = { x: 5, y: 3 }; // preview vs the wounded raider
    floater(r1, '−7', '#ffe08a');
    banner('⚑ Round 3 — your move', false, true);
    refreshUI();
    return;
  }
  if (name === 'order') {
    startLevel(1, { bonus: { hp: 2, atk: 1 }, hpFrac: [0.8, 1, 0.9, 0.7, 1] });
    G.state.round = 4;
    G.state.phase = 'enemy';
    place(byKind('vanguard'), 5, 4, 31);
    place(byKind('duelist'), 6, 5, 24);
    place(byKind('sharpshooter'), 3, 4, 21);
    place(byKind('pyromancer'), 4, 6, 16);
    place(byKind('mender'), 4, 4, 26);
    place(foesByKind('raider')[0], 7, 3, 12);
    place(foesByKind('raider')[1], 8, 6, 20);
    place(byKind('archer'), 9, 2, 17);
    place(byKind('skitter'), 7, 5, 9);
    place(byKind('brute'), 8, 4, 26);
    place(byKind('hexer'), 9, 6, 18);
    byKind('duelist').acted = true;
    byKind('mender').acted = true;
    byKind('vanguard').shield = 6; // standing on the shrine
    G.activeId = byKind('brute').id;
    G.selectedId = null;
    G.inspectId = byKind('brute').id;
    G.cursor = { x: 8, y: 4 };
    G.log = [];
    $('log').innerHTML = '';
    logMsg('⚑ Round 4 — the company holds the banner shrine; Thalor is shielded.', 'sys');
    logMsg('Osska\'s Ember Nova burns the Skitter and a Raider for <b>8</b> each.', 'good');
    logMsg('Pellin mends Osska for <b>12</b> HP. Rennik has acted; Ysolt still to move.', 'good');
    logMsg('— The Hollow move. The Bell Brute lumbers toward the shrine. —', 'bad');
    banner('☠ The Hollow move', true, true);
    refreshUI();
    return;
  }
  if (name === 'victory') {
    startLevel(2, { bonus: { hp: 4, atk: 2 }, hpFrac: [0.7, 0.85, 1, 0.6, 0.9] });
    G.state.round = 7;
    place(byKind('vanguard'), 7, 4, 24);
    place(byKind('duelist'), 8, 5, 19);
    place(byKind('sharpshooter'), 5, 3, 23);
    place(byKind('pyromancer'), 6, 6, 13);
    place(byKind('mender'), 6, 4, 22);
    for (const foe of living(G.state, 'enemy')) {
      foe.alive = false;
      foe.hp = 0;
    }
    G.state.kills = 7;
    G.campaign = { kills: 18, losses: 0, rounds: 19 };
    G.selectedId = null;
    G.inspectId = byKind('vanguard').id;
    G.log = [];
    $('log').innerHTML = '';
    logMsg('🏆 The Hollow Warden falls. The bell of Qorvath rings again.', 'sys');
    logMsg('All five banner-bearers stand beneath the raised banner.', 'good');
    showVictory();
    refreshUI();
    return;
  }
  startLevel(0, null);
}

// ---------- boot ----------
if (shot) {
  setupShot(shot);
} else {
  startLevel(0, null);
  showTitle();
}
requestAnimationFrame(frame);

// Hooks for automated play-testing (not used by the game itself).
window.__qorvath = {
  G,
  clickTile,
  endTurn,
  armSkill,
  startCampaign,
  startLevel,
  checkOutcome,
  selectKind: (kind) => selectUnit(byKind(kind), false),
  state: () => G.state,
  tileToClient: (x, y) => {
    const { rect, layout } = canvasLayout();
    return {
      x: rect.left + layout.ox + (x + 0.5) * layout.tw,
      y: rect.top + layout.oy + (y + 0.5) * layout.th,
    };
  },
};
