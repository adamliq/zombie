'use strict';
// ─────────────────────────────────────────────────────────────
//  LAST LANTERN: static game data
//  An original zombie colony-defense game. All names, units,
//  places and art are original to this project.
// ─────────────────────────────────────────────────────────────

const TW = 64, TH = 32;            // isometric tile size in world pixels
const SIM_DT = 1 / 30;             // fixed simulation step (seconds)

// Terrain ids
const T = { GRASS: 0, FOREST: 1, SWAMP: 2, HILL: 3, WATER: 4, BRIDGE: 5, ORE: 6, CRAG: 7, ROAD: 8 };
const TERRAIN = [
  { name: 'Meadow', move: 1.0, pass: true, build: true },
  { name: 'Woods', move: 0.65, pass: true, note: 'Slows movement. Sawmills and hunters work it.' },
  { name: 'Bog', move: 0.55, pass: true, note: 'Slows the living. The dead wade through without slowing.' },
  { name: 'Rise', move: 0.8, pass: true, note: 'Quarries cut stone from it.' },
  { name: 'Water', move: 0, pass: false },
  { name: 'Bridge', move: 1.0, pass: true },
  { name: 'Ore seam', move: 0.8, pass: true, note: 'Rusted iron in the rock. Mines draw from it.' },
  { name: 'Crag', move: 0, pass: false, note: 'Impassable. Quarries cut stone from it.' },
  { name: 'Old road', move: 1.25, pass: true, build: true },
];

const BIOMES = {
  vale: {
    name: 'Withered Vale', sky: ['#1a2420', '#0a100d'],
    col: { 0: '#5e7840', 1: '#34532c', 2: '#4a5232', 3: '#857e58', 4: '#2c5868', 5: '#7a5a3a', 6: '#6a625a', 7: '#67625a', 8: '#a8916a' },
    tree: 'round', w: { forest: 0.26, swamp: 0.06, hill: 0.10, crag: 0.05 }, river: true,
  },
  fen: {
    name: 'Ashen Fen', sky: ['#1a2526', '#091011'],
    col: { 0: '#5a6a40', 1: '#30482e', 2: '#3e4630', 3: '#76735a', 4: '#284644', 5: '#70543a', 6: '#5e5850', 7: '#56554e', 8: '#948462' },
    tree: 'willow', w: { forest: 0.20, swamp: 0.22, hill: 0.06, crag: 0.03 }, river: true,
  },
  frost: {
    name: 'Hollow Frost', sky: ['#1a2230', '#080c14'],
    col: { 0: '#8a9a96', 1: '#3a5650', 2: '#68767a', 3: '#a0a6aa', 4: '#365e80', 5: '#74604c', 6: '#707478', 7: '#5a6470', 8: '#b2a998' },
    tree: 'pine', w: { forest: 0.22, swamp: 0.02, hill: 0.14, crag: 0.06 }, river: true,
  },
  waste: {
    name: 'Rust Waste', sky: ['#2a1c14', '#120a06'],
    col: { 0: '#a07448', 1: '#5e6034', 2: '#6e5a3e', 3: '#b48c62', 4: '#34606e', 5: '#64462c', 6: '#7a5a44', 7: '#74483a', 8: '#c8a882' },
    tree: 'dead', w: { forest: 0.12, swamp: 0.03, hill: 0.20, crag: 0.10 }, river: false,
  },
};

// Colony buildings. w×h footprint in tiles. cost: wood/stone/iron/coin.
// workers: colonists needed to run it. food: + produces, − consumes. light: build/night light radius.
const BUILDINGS = {
  hall: {
    name: 'Lantern Hall', w: 3, h: 3, hp: 2000, sight: 9, light: 8, pop: 6, food: 6, armor: 4,
    atk: { dmg: 10, range: 6, cd: 1.1, proj: 'arrow', noise: 0.5 },
    prod: { coin: 0.7, wood: 0.6, stone: 0.25 },
    desc: 'The heart of the colony. Its great lamp marks where you can build, and a watchman in the lamp tower shoots at the dead. If it falls, the colony falls. Select it to research.',
  },
  shack: {
    name: 'Shack', key: 'Q', w: 2, h: 2, hp: 240, cost: { wood: 18 }, build: 6, pop: 4, food: -3, light: 0, sight: 4,
    prod: { coin: 0.3 }, house: true,
    desc: 'Houses four colonists who work your buildings and pay a little coin. Eats 3 food. If zombies get inside, the residents can turn.',
  },
  farm: {
    name: 'Farm', key: 'W', w: 3, h: 3, hp: 220, cost: { wood: 22 }, build: 7, workers: 3, food: 12, sight: 3,
    desc: 'Three farmhands grow 12 food. Food is a supply: houses and fighters each need some.',
  },
  hunter: {
    name: 'Hunter’s Lodge', key: 'E', w: 2, h: 2, hp: 200, cost: { wood: 14 }, build: 5, workers: 1, food: 2, foodPer: 0.35, foodMax: 7, near: T.FOREST, radius: 3, sight: 5,
    desc: 'One hunter brings in 2 food plus a little for each wooded tile nearby (up to 7 in all).',
  },
  sawmill: {
    name: 'Sawmill', key: 'R', w: 2, h: 2, hp: 220, cost: { wood: 20, stone: 4 }, build: 6, workers: 2, near: T.FOREST, radius: 4, per: { wood: 0.055 }, noise: 3, sight: 4,
    desc: 'Cuts wood from every wooded tile within 4. The saws are loud enough to draw stragglers.',
  },
  quarry: {
    name: 'Quarry', key: 'T', w: 2, h: 2, hp: 260, cost: { wood: 26 }, build: 7, workers: 2, near: [T.CRAG, T.HILL], radius: 4, per: { stone: 0.06 }, noise: 3, sight: 4,
    desc: 'Cuts stone from every crag or rise within 4. Loud.',
  },
  mine: {
    name: 'Iron Mine', key: 'Y', w: 2, h: 2, hp: 300, cost: { wood: 30, stone: 20 }, build: 9, workers: 3, near: T.ORE, radius: 3, per: { iron: 0.11 }, noise: 4, sight: 4,
    desc: 'Digs iron from every ore seam within 3. Very loud.',
  },
  lamp: {
    name: 'Lamp Post', key: 'A', w: 1, h: 1, hp: 120, cost: { wood: 6, stone: 4 }, build: 3, light: 5, sight: 6, small: true,
    desc: 'Pushes your buildable ground outward and lights the night around it.',
  },
  palisade: {
    name: 'Palisade', key: 'S', w: 1, h: 1, hp: 300, cost: { wood: 3 }, build: 1.2, wall: true, armor: 1, small: true,
    desc: 'Sharpened stakes. Drag to lay a line. The dead must smash through or go round.',
  },
  stonewall: {
    name: 'Stone Wall', key: 'D', w: 1, h: 1, hp: 850, cost: { stone: 5 }, build: 2, wall: true, armor: 4, small: true, needs: 'masonry',
    desc: 'Heavy fitted stone. Drag to lay a line. Needs Masonry.',
  },
  gate: {
    name: 'Gate', key: 'F', w: 1, h: 1, hp: 600, cost: { wood: 10, stone: 4 }, build: 3, wall: true, gate: true, armor: 2, small: true,
    desc: 'Your people pass, the dead do not.',
  },
  spikes: {
    name: 'Spike Pit', key: 'G', w: 1, h: 1, hp: 160, cost: { wood: 10 }, build: 2, trap: true, small: true,
    desc: 'The dead walk into it, slow down, and take damage. It wears out as it works.',
  },
  tower: {
    name: 'Watchtower', key: 'Z', w: 2, h: 2, hp: 420, cost: { wood: 24, stone: 10 }, build: 8, workers: 1, armor: 2, sight: 8, light: 2,
    atk: { dmg: 9, range: 6.5, cd: 1.05, proj: 'arrow', noise: 0.5 },
    desc: 'An archer behind a parapet. Quiet. One worker.',
  },
  ballista: {
    name: 'Bolt Thrower', key: 'X', w: 2, h: 2, hp: 600, cost: { wood: 30, stone: 30, iron: 18 }, build: 11, workers: 2, armor: 3, sight: 9, light: 2, needs: 'ballistics',
    atk: { dmg: 44, range: 8, cd: 2.4, proj: 'bolt', splash: 1.1, noise: 2 },
    desc: 'Heavy bolts that punch through a knot of the dead. Two workers. Needs Ballistics.',
  },
  barracks: {
    name: 'Barracks', key: 'C', w: 3, h: 3, hp: 700, cost: { wood: 50, stone: 30 }, build: 12, armor: 2, sight: 5,
    desc: 'Trains Wardens, Rangers and Marksmen.',
  },
};
const BUILD_ORDER = ['shack', 'farm', 'hunter', 'sawmill', 'quarry', 'mine', 'lamp', 'palisade', 'stonewall', 'gate', 'spikes', 'tower', 'ballista', 'barracks'];

// Fighters. noise: radius in tiles each shot is heard.
const UNITS = {
  warden: {
    name: 'Warden', key: 'Q', hp: 150, armor: 2, dmg: 13, range: 1.0, cd: 1.0, speed: 1.9, sight: 5, noise: 0, food: 1,
    cost: { coin: 25, wood: 10 }, train: 9,
    desc: 'Spear and boarding shield. Holds a gap and makes no noise.',
  },
  ranger: {
    name: 'Ranger', key: 'W', hp: 70, armor: 0, dmg: 11, range: 5.5, cd: 0.95, speed: 2.1, sight: 7, noise: 7, food: 1, proj: 'shot',
    cost: { coin: 35, wood: 12 }, train: 11,
    desc: 'Repeating rifle. Good damage, but every shot is heard a long way off.',
  },
  marksman: {
    name: 'Marksman', key: 'E', hp: 55, armor: 0, dmg: 46, range: 8.5, cd: 2.4, speed: 1.9, sight: 9, noise: 11, food: 1, proj: 'shot', needs: 'longrifles',
    cost: { coin: 55, iron: 20 }, train: 15,
    desc: 'Long rifle with a scope. One shot drops most of the dead. Very loud. Needs Long Rifles.',
  },
};

// The dead. bld: damage multiplier against buildings.
const ZOMBIES = {
  shambler: { name: 'Shambler', hp: 46, armor: 0, dmg: 7, range: 0.7, cd: 1.25, speed: 0.85, bld: 1, sight: 5, desc: 'Slow and numerous.' },
  runner: { name: 'Runner', hp: 28, armor: 0, dmg: 5, range: 0.7, cd: 0.75, speed: 2.25, bld: 0.6, sight: 7, desc: 'Fast and fragile. Finds the gap you forgot.' },
  brute: { name: 'Brute', hp: 300, armor: 3, dmg: 24, range: 0.9, cd: 1.6, speed: 0.75, bld: 2.2, sight: 5, big: 1.45, desc: 'Breaks walls with its fists.' },
  spitter: { name: 'Spitter', hp: 40, armor: 0, dmg: 8, range: 4.6, cd: 2.3, speed: 1.0, bld: 1.2, sight: 6, proj: 'bile', desc: 'Spits bile over walls from range.' },
  bloater: { name: 'Bloater', hp: 80, armor: 0, dmg: 70, range: 0.7, cd: 1, speed: 0.8, bld: 2, sight: 5, big: 1.2, burst: 1.9, desc: 'Swollen with gas. It bursts on contact or death and wrecks walls around it.' },
  gaunt: { name: 'Gaunt', hp: 34, armor: 0, dmg: 6, range: 0.7, cd: 0.9, speed: 1.9, bld: 0.8, sight: 7, flier: true, desc: 'A stripped, winged thing. Flies over walls toward the soft middle.' },
  abomination: { name: 'Abomination', hp: 2400, armor: 5, dmg: 60, range: 1.2, cd: 1.8, speed: 0.7, bld: 2.5, sight: 7, big: 1.9, boss: true, desc: 'A mountain of the dead stitched together. It comes on the middle night and the last.' },
};

const RESEARCH = {
  masonry: { name: 'Masonry', cost: { coin: 40, stone: 30 }, desc: 'Unlocks Stone Walls.' },
  ballistics: { name: 'Ballistics', cost: { coin: 60, wood: 40, iron: 25 }, desc: 'Unlocks the Bolt Thrower.' },
  longrifles: { name: 'Long Rifles', cost: { coin: 70, iron: 30 }, desc: 'Unlocks the Marksman.' },
  oil: { name: 'Whale-oil Lamps', cost: { coin: 45, wood: 40 }, desc: '+2 light radius on all lamps; fighters see further at night.' },
  stakes: { name: 'Barbed Stakes', cost: { coin: 40, wood: 50 }, desc: 'Palisades +50% health; spike pits deal double damage.' },
  muffle: { name: 'Muffled Barrels', cost: { coin: 60, iron: 20 }, desc: 'Gunfire makes half the noise.' },
  drill: { name: 'Drilled Musters', cost: { coin: 70, iron: 30 }, desc: 'Fighters +25% health and +15% damage.' },
  cottages: { name: 'Stone Cottages', cost: { coin: 60, stone: 60 }, desc: 'Shacks house 6 instead of 4, and are tougher.' },
  fletching: { name: 'Bodkin Points', cost: { coin: 50, wood: 30, iron: 15 }, desc: 'Watchtowers +40% damage and +1 range.' },
};
const RESEARCH_ORDER = ['masonry', 'oil', 'stakes', 'fletching', 'ballistics', 'longrifles', 'muffle', 'drill', 'cottages'];

const FLARE = { cost: { coin: 25 }, cd: 40, radius: 14, dur: 18, light: 4 };

const START = { wood: 90, stone: 30, iron: 0, coin: 60, units: ['warden', 'ranger', 'ranger'] };

const LENGTHS = {
  short: { name: 'Short', nights: 6, desc: '6 nights, about 15 minutes' },
  standard: { name: 'Standard', nights: 9, desc: '9 nights, about 25 minutes' },
  long: { name: 'Long', nights: 12, desc: '12 nights, about 35 minutes' },
};
const DIFFICULTY = {
  calm: { name: 'Calm', horde: 0.65, wander: 0.6, hp: 0.9, desc: 'Smaller hordes. For learning the ropes.' },
  grim: { name: 'Grim', horde: 1.0, wander: 1.0, hp: 1.0, desc: 'The intended challenge.' },
  dire: { name: 'Dire', horde: 1.4, wander: 1.3, hp: 1.12, desc: 'For colonies that already know how to hold.' },
};
const DAY_LEN = 105, FIRST_DAY = 140, NIGHT_LEN = 75, WARN_AT = 25;

const COLORS = { me: { main: '#3aa6b8', dark: '#165a66', light: '#9ae6ef' }, dead: { main: '#8fa86a', dark: '#4a5a34', light: '#c8dca0' } };

const HINTS = [
  'Your <b>Lantern Hall</b> is the colony. The lit ground around it is where you can build. Press <kbd>B</kbd> or use the build tablet.',
  'Build <b>Shacks</b> for colonists, then <b>Farms</b> to feed them. Colonists staff every work building.',
  'A <b>Sawmill</b> near woods and a <b>Quarry</b> near crags pay for walls and towers. Hover a building on the tablet for details.',
  'Night falls on the clock at top. A horde comes from the side shown in red on the map. Wall it off, and put towers behind the wall.',
  'Drag with <b>Palisade</b> selected to lay a whole line. Leave a <b>Gate</b> so your fighters can get out.',
  'Gunfire is loud. Shooting near the dormant dead in the fog wakes them. Wardens and towers are quiet.',
  'If the dead reach a Shack, its <b>infection meter</b> fills. Clear them off before it turns.',
  '<kbd>Space</kbd> pauses. You can still give orders and place buildings while paused.',
];
