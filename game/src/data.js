// Qorvath Banner — all content data: classes, foes, terrain and the three
// hand-made maps. Every name here is invented for this game.

export const COLS = 12;
export const ROWS = 9;

// Terrain legend for the map strings below.
//  .  open ground        F  thornwood (cover, slow)
//  H  high ground        W  deep water (impassable)
//  #  broken wall        S  healing spring
//  C  banner shrine (grants a shield at the start of your turn)
export const TERRAIN = {
  '.': { name: 'Open ground', cost: 1 },
  F: { name: 'Thornwood', cost: 2, cover: true },
  H: { name: 'High ground', cost: 2, high: true },
  W: { name: 'Deep water', cost: Infinity },
  '#': { name: 'Broken wall', cost: Infinity },
  S: { name: 'Healing spring', cost: 1, spring: true },
  C: { name: 'Banner shrine', cost: 1, shrine: true },
};

// The five banner-bearers. `range` is [min, max] in Manhattan tiles.
export const CLASSES = {
  vanguard: {
    title: 'Vanguard', glyph: 'V', color: '#e8b64c', dark: '#8a6420',
    hp: 36, atk: 8, def: 5, acc: 90, evade: 0, move: 4, range: [1, 1], speed: 5,
    weapon: 'Oathblade & tower shield',
    skill: {
      name: 'Shieldwall', cooldown: 3, kind: 'shield',
      text: 'Raise a 7-point shield on yourself and every adjacent ally.',
    },
    blurb: 'The wall the banner stands behind. Slow, near-unbreakable.',
  },
  duelist: {
    title: 'Duelist', glyph: 'D', color: '#e4572e', dark: '#8c3319',
    hp: 27, atk: 10, def: 2, acc: 92, evade: 10, move: 5, range: [1, 1], speed: 9,
    weapon: 'Twin briar-knives',
    skill: {
      name: 'Shove Strike', cooldown: 2, kind: 'shove',
      text: 'Strike for +2 damage and knock the foe back one tile. Slamming into a wall or unit deals +3 more.',
    },
    blurb: 'Fastest feet in the company; shoves foes into rivers and walls.',
  },
  sharpshooter: {
    title: 'Sharpshooter', glyph: 'S', color: '#3fa7d6', dark: '#22607f',
    hp: 23, atk: 8, def: 1, acc: 90, evade: 5, move: 4, range: [2, 3], speed: 7,
    weapon: 'Yew longbow',
    skill: {
      name: 'Piercing Shot', cooldown: 3, kind: 'pierce',
      text: 'A shot at range 2–4 that ignores thornwood cover and halves defence.',
    },
    blurb: 'Owns the high ground. Cannot shoot a foe standing next to her.',
  },
  pyromancer: {
    title: 'Pyromancer', glyph: 'P', color: '#9b5de5', dark: '#5b338c',
    hp: 21, atk: 11, def: 0, acc: 86, evade: 0, move: 4, range: [1, 2], speed: 6,
    weapon: 'Ember staff',
    skill: {
      name: 'Ember Nova', cooldown: 3, kind: 'nova',
      text: 'Detonate a tile within 3: every foe on or beside it takes 8 fire damage. No counterattack.',
    },
    blurb: 'Fragile, terrifying. One nova can end a clustered assault.',
  },
  mender: {
    title: 'Mender', glyph: 'M', color: '#2ec4a6', dark: '#177a66',
    hp: 24, atk: 5, def: 2, acc: 88, evade: 5, move: 4, range: [1, 2], speed: 8,
    weapon: 'Springwood crook',
    skill: {
      name: 'Mend', cooldown: 2, kind: 'heal',
      text: 'Restore 12 HP to an ally within 3 tiles (or yourself).',
    },
    blurb: 'Keeps the banner standing — which is why the Hollow hunt her first.',
  },
};

export const PARTY = [
  { cls: 'vanguard', name: 'Thalor' },
  { cls: 'duelist', name: 'Rennik' },
  { cls: 'sharpshooter', name: 'Ysolt' },
  { cls: 'pyromancer', name: 'Osska' },
  { cls: 'mender', name: 'Pellin' },
];

// The Hollow: what is left of the old garrison after the bell stopped.
export const FOES = {
  raider: {
    title: 'Hollow Raider', glyph: 'R', color: '#7d8597', dark: '#3c414d',
    hp: 20, atk: 7, def: 1, acc: 84, evade: 0, move: 4, range: [1, 1], speed: 6,
    weapon: 'Notched axe', blurb: 'Marches straight at the nearest warm thing.',
  },
  skitter: {
    title: 'Skitter', glyph: 'K', color: '#a3b18a', dark: '#556b3f',
    hp: 16, atk: 6, def: 0, acc: 86, evade: 10, move: 6, range: [1, 1], speed: 10,
    weapon: 'Bone hooks', blurb: 'All elbows and hunger. Very hard to pin down.',
  },
  hexer: {
    title: 'Hexer', glyph: 'X', color: '#6d597a', dark: '#3a2d42',
    hp: 18, atk: 8, def: 0, acc: 82, evade: 0, move: 3, range: [1, 2], speed: 5,
    weapon: 'Bell-shard wand', blurb: 'Throws curses from behind the front line.',
  },
  archer: {
    title: 'Hollow Archer', glyph: 'A', color: '#5e7a8a', dark: '#31424d',
    hp: 17, atk: 7, def: 0, acc: 85, evade: 5, move: 4, range: [2, 3], speed: 7,
    weapon: 'Ash bow', blurb: 'Still holds the high ground, long after death.',
  },
  brute: {
    title: 'Bell Brute', glyph: 'B', color: '#8a5a44', dark: '#4d2f21',
    hp: 32, atk: 9, def: 3, acc: 80, evade: 0, move: 3, range: [1, 1], speed: 4,
    weapon: 'Clapper maul', blurb: 'Wears a cracked bell for a helmet. Hits like one too.',
  },
  warden: {
    title: 'The Hollow Warden', glyph: 'W', color: '#c9a227', dark: '#4a3a10',
    hp: 46, atk: 10, def: 4, acc: 84, evade: 0, move: 3, range: [1, 1], speed: 6,
    weapon: 'Crown-spike glaive', boss: true,
    blurb: 'The last captain of Qorvath, still guarding a gate to nowhere. Slams the ground when surrounded.',
  },
};

export const LEVELS = [
  {
    name: 'Emberford Crossing',
    objective: 'Defeat every Hollow foe. The spring on the bridge heals whoever holds it.',
    palette: { groundA: '#7fae5c', groundB: '#74a354', edge: '#4d7038' },
    map: [
      '...F..W..F..',
      '.F....W...H.',
      '....F.W.F...',
      '..H...W.....',
      '......S..F..',
      '....F.W..#..',
      '.F....W.F...',
      '....H.W.....',
      '...F..W..F..',
    ],
    party: [[1, 2], [2, 4], [1, 6], [2, 3], [1, 4]],
    foes: [
      ['raider', 9, 2], ['raider', 10, 5], ['skitter', 9, 7],
      ['hexer', 10, 3], ['raider', 8, 4],
    ],
  },
  {
    name: 'Thornwall Hollow',
    objective: 'Defeat every Hollow foe. Hold the banner shrine for a shield each turn.',
    palette: { groundA: '#6d9a68', groundB: '#628c5e', edge: '#3f5f42' },
    map: [
      '..F....#..F.',
      '.F..##....H.',
      '....#..F....',
      '..H....##.F.',
      '.F...C......',
      '....##...F..',
      '..F....#....',
      '.H...F..##..',
      '...F......F.',
    ],
    party: [[1, 1], [2, 4], [1, 7], [2, 3], [1, 5]],
    foes: [
      ['raider', 9, 1], ['archer', 10, 2], ['skitter', 8, 4],
      ['brute', 9, 5], ['hexer', 10, 7], ['raider', 8, 6],
    ],
  },
  {
    name: 'The Hollow Crown',
    objective: 'Break the Hollow Warden and its court. The banner rises or falls here.',
    palette: { groundA: '#8a9a5b', groundB: '#7d8c52', edge: '#55663a' },
    map: [
      '..F..##...F.',
      '.H...#....H.',
      '....F...F...',
      '..#....#....',
      '.F..S.C...#.',
      '....#....F..',
      '..F....#....',
      '.H...F....H.',
      '...F..##..F.',
    ],
    party: [[1, 2], [2, 4], [1, 6], [1, 3], [1, 4]],
    foes: [
      ['warden', 9, 4], ['brute', 9, 2], ['archer', 10, 1],
      ['hexer', 9, 6], ['skitter', 8, 4], ['raider', 9, 7], ['archer', 10, 7],
    ],
  },
];
