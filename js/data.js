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
  // later learning: `hall` is the Hall tier it needs (1: Fortified Hall, 2: Lantern Keep)
  surgeons: { name: 'Field Surgeons', cost: { coin: 50, wood: 20 }, desc: 'Fighters heal three times as fast in lamplight, by night as well as by day.' },
  mortar: { name: 'Lime Mortar', cost: { coin: 40, stone: 40 }, desc: 'Buildings mend twice as fast, and keep mending at night once left alone for a while.' },
  phosphor: { name: 'Phosphor Flares', cost: { coin: 45, iron: 10 }, desc: 'Flares recharge twice as fast, burn half as long again and pull the dead from 4 tiles further.' },
  bounty: { name: 'Bounty Rolls', cost: { coin: 30, wood: 30 }, desc: 'Every dead thing put down pays 1 coin; the big ones pay 10.' },
  tar: { name: 'Tar Pots', cost: { coin: 60, wood: 40, iron: 15 }, hall: 1, desc: 'Walls and gates pour burning tar on whatever claws at them: 8 damage back for every blow.' },
  bells: { name: 'Alarm Bells', cost: { coin: 50, iron: 20 }, hall: 1, desc: 'The horde is spotted 30 seconds earlier, and the warning says how many are coming.' },
  rations: { name: 'Hardtack Rations', cost: { coin: 60, wood: 40 }, hall: 1, desc: 'Fighters eat half as much, so more of them can be fed.' },
  lenses: { name: 'Lens Grinders', cost: { coin: 90, stone: 40, iron: 30 }, hall: 2, desc: 'Towers, Bolt Throwers and the Hall shoot +1 tile further; every lamp shines +1 tile wider.' },
  mess: { name: 'Officers\' Mess', cost: { coin: 100, iron: 30 }, hall: 2, desc: 'Fighters earn their ranks twice as fast; every kill counts double.' },
};
const RESEARCH_ORDER = ['masonry', 'oil', 'stakes', 'fletching', 'surgeons', 'mortar', 'phosphor', 'bounty', 'ballistics', 'longrifles', 'muffle', 'drill', 'cottages', 'tar', 'bells', 'rations', 'lenses', 'mess'];

// ── upgrades ─────────────────────────────────────────────
// Building tiers, bought on a selected building and raised over a few seconds while it keeps working.
// Multipliers: hp, food, prod, dmg, cd, splash, noise, infect, train. Additions: armor, light, pop, range, foodMax.
// Walls upgrade a whole connected line at once, paying per segment.
// The second tier of anything but the Hall needs a Fortified Hall; the third needs a Lantern Keep.
const BUP = {
  hall: [
    { name: 'Fortified Hall', cost: { wood: 80, stone: 70, coin: 60 }, time: 25, hp: 1.6, armor: 2, light: 1, pop: 2, dmg: 1.5, desc: 'Stone footings and shuttered windows. +60% health, +2 armour, +1 light, +2 colonists, a second watchman.' },
    { name: 'Lantern Keep', cost: { stone: 150, iron: 50, coin: 120 }, time: 35, hp: 1.5, armor: 2, light: 2, pop: 2, dmg: 1.4, range: 1, prod: 1.5, desc: 'A keep around the great lamp. +50% health, +2 armour, +2 light, +2 colonists, +50% income, sharper shooting.' },
  ],
  shack: [
    { name: 'Cottage', cost: { wood: 20, stone: 14 }, time: 8, hp: 1.6, pop: 1, armor: 1, infect: 0.7, desc: 'Plank walls and a proper door. +1 colonist, +60% health, slower to infect.' },
    { name: 'Bunkhouse', cost: { wood: 30, stone: 30, coin: 20 }, time: 12, hp: 1.5, pop: 2, armor: 2, infect: 0.6, desc: 'Stone ground floor, barred shutters. +2 colonists, +50% health, much slower to infect.' },
    { name: 'Stone House', cost: { stone: 40, coin: 30, iron: 8 }, time: 15, hp: 1.4, pop: 2, armor: 2, infect: 0.6, desc: 'Two storeys of stone with a slate roof. +2 colonists, +40% health, +2 armour, the hardest to infect.' },
  ],
  farm: [
    { name: 'Irrigated Fields', cost: { wood: 24, stone: 10 }, time: 9, food: 1.4, desc: 'Ditches and a well. +40% food.' },
    { name: 'Granary Farm', cost: { wood: 30, stone: 30, iron: 6 }, time: 12, food: 1.35, hp: 1.5, desc: 'Iron ploughs and a granary. Another +35% food, sturdier.' },
    { name: 'Windmill Farm', cost: { wood: 40, stone: 30, coin: 25 }, time: 14, food: 1.35, hp: 1.3, desc: 'A windmill grinds the harvest. Another +35% food.' },
  ],
  hunter: [
    { name: 'Trapper’s Lodge', cost: { wood: 20, coin: 10 }, time: 7, food: 1.3, foodMax: 3, desc: 'Snares through the woods. +30% food and a higher cap.' },
    { name: 'Smokehouse', cost: { wood: 30, stone: 16, coin: 20 }, time: 10, food: 1.35, foodMax: 3, hp: 1.4, desc: 'Smoked meat keeps. Another +35% food and a higher cap.' },
  ],
  sawmill: [
    { name: 'Twin Saws', cost: { wood: 24, stone: 12, iron: 4 }, time: 9, prod: 1.4, desc: '+40% wood.' },
    { name: 'Steam Saw', cost: { wood: 30, stone: 20, iron: 16 }, time: 12, prod: 1.35, noise: 0.6, desc: 'Another +35% wood, and a muffled housing makes it quieter.' },
  ],
  quarry: [
    { name: 'Hoist & Sledges', cost: { wood: 30, iron: 4 }, time: 9, prod: 1.4, desc: '+40% stone.' },
    { name: 'Blasting Shed', cost: { wood: 30, stone: 10, iron: 14, coin: 20 }, time: 12, prod: 1.4, noise: 1.3, desc: 'Another +40% stone, but the charges are loud.' },
  ],
  mine: [
    { name: 'Shored Shafts', cost: { wood: 36, stone: 20 }, time: 10, prod: 1.4, hp: 1.3, desc: '+40% iron, sturdier.' },
    { name: 'Deep Pump', cost: { wood: 30, stone: 30, iron: 20, coin: 30 }, time: 14, prod: 1.4, noise: 0.7, desc: 'Another +40% iron, and quieter.' },
  ],
  lamp: [
    { name: 'Oil Beacon', cost: { wood: 6, stone: 8, coin: 6 }, time: 4, light: 2, hp: 1.6, desc: '+2 light radius, sturdier.' },
    { name: 'Great Lamp', cost: { stone: 12, iron: 6, coin: 12 }, time: 6, light: 2, hp: 1.5, desc: 'A mirrored lantern on an iron mast. Another +2 light radius, sturdier again.' },
  ],
  palisade: [
    { name: 'Braced Palisade', cost: { wood: 3 }, time: 3, hp: 1.5, armor: 1, desc: 'Cross-braced stakes. +50% health, +1 armour. Upgrades the whole connected line.' },
    { name: 'Iron-bound Palisade', cost: { wood: 2, iron: 1 }, time: 4, hp: 1.4, armor: 1, desc: 'Iron bands and spikes. +40% health, +1 armour. Upgrades the whole connected line.' },
  ],
  stonewall: [
    { name: 'Buttressed Wall', cost: { stone: 4 }, time: 3, hp: 1.4, armor: 1, desc: '+40% health, +1 armour. Upgrades the whole connected line.' },
    { name: 'Rampart', cost: { stone: 4, iron: 1 }, time: 4, hp: 1.4, armor: 2, desc: 'Iron-capped battlements. +40% health, +2 armour. Upgrades the whole connected line.' },
    { name: 'Bastion', cost: { stone: 6, iron: 2 }, time: 5, hp: 1.5, armor: 2, desc: 'Thick-cored stone with iron spikes on the parapet. +50% health, +2 armour. Upgrades the whole connected line.' },
  ],
  gate: [
    { name: 'Iron-banded Gate', cost: { wood: 8, iron: 6 }, time: 5, hp: 1.7, armor: 2, desc: '+70% health, +2 armour.' },
    { name: 'Portcullis', cost: { stone: 14, iron: 14, coin: 10 }, time: 8, hp: 1.6, armor: 2, desc: 'A drop grate of iron behind the doors. +60% health, +2 armour.' },
  ],
  spikes: [
    { name: 'Barbed Pit', cost: { wood: 8, iron: 3 }, time: 3, dmg: 1.6, hp: 1.6, desc: '+60% damage, lasts longer.' },
    { name: 'Iron Caltrops', cost: { iron: 8, coin: 6 }, time: 4, dmg: 1.5, hp: 1.6, desc: 'Iron spikes that stay sharp. +50% damage, lasts longer again.' },
  ],
  tower: [
    { name: 'Twin Archers', cost: { wood: 24, stone: 14, coin: 15 }, time: 10, dmg: 1.2, cd: 0.7, range: 0.5, hp: 1.3, desc: 'A second archer. Shoots 40% faster, +20% damage, +½ range.' },
    { name: 'Fire Arrows', cost: { wood: 20, stone: 20, iron: 14, coin: 25 }, time: 14, dmg: 1.4, range: 1, splashR: 0.9, hp: 1.3, light: 1, desc: 'Burning arrows that splash the pack around the target. +40% damage, +1 range.' },
    { name: 'Lantern Tower', cost: { stone: 40, iron: 24, coin: 40 }, time: 18, dmg: 1.3, cd: 0.8, range: 1, hp: 1.4, armor: 2, light: 2, desc: 'A stone tower with a searchlight. +30% damage, 25% faster, +1 range, +2 light, +2 armour.' },
  ],
  ballista: [
    { name: 'Steel Limbs', cost: { wood: 20, iron: 24 }, time: 12, dmg: 1.3, range: 1, desc: '+30% damage, +1 range.' },
    { name: 'Repeating Rack', cost: { wood: 30, stone: 20, iron: 30, coin: 30 }, time: 16, cd: 0.7, splash: 1.35, hp: 1.3, desc: 'Fires 40% faster with wider splash.' },
    { name: 'Siege Engine', cost: { stone: 30, iron: 40, coin: 40 }, time: 20, dmg: 1.4, splash: 1.3, range: 1, hp: 1.4, armor: 2, desc: 'Iron frame, armoured shield and a heavier bolt. +40% damage, wider splash, +1 range, +2 armour.' },
  ],
  barracks: [
    { name: 'Drill Yard', cost: { wood: 40, stone: 30, coin: 40 }, time: 15, train: 1.4, hp: 1.3, desc: 'Trains 40% faster. Unlocks second-tier arms and armour.' },
    { name: 'War College', cost: { stone: 60, iron: 40, coin: 80 }, time: 20, train: 1.25, hp: 1.3, vet: 1, desc: 'Recruits arrive as Veterans. Trains a little faster again.' },
  ],
};
const BUP_ADD = ['armor', 'light', 'pop', 'range', 'foodMax', 'vet', 'splashR'];

// Fighter upgrades, bought at a finished Barracks. Two tracks per kind; level 2 of each needs a Drill Yard, level 3 a War College.
// Multipliers: dmg, cd, hp, noise, speed. Additions: range, armor.
const UUP = {
  warden: {
    arms: [
      { name: 'Iron Spearheads', cost: { coin: 40, iron: 15 }, dmg: 1.3, desc: 'Wardens +30% damage.' },
      { name: 'Halberds', cost: { coin: 70, iron: 30 }, dmg: 1.3, range: 0.35, desc: 'Wardens another +30% damage and a longer reach.' },
      { name: 'Steel Glaives', cost: { coin: 110, iron: 50 }, dmg: 1.3, cd: 0.85, desc: 'Wardens another +30% damage and strike faster.' },
    ],
    armour: [
      { name: 'Mail Shirts', cost: { coin: 40, iron: 20 }, armor: 2, hp: 1.15, desc: 'Wardens +2 armour, +15% health.' },
      { name: 'Plate & Tower Shields', cost: { coin: 80, iron: 40 }, armor: 3, hp: 1.25, desc: 'Wardens +3 armour, +25% health.' },
      { name: 'Lantern Plate', cost: { coin: 120, iron: 60 }, armor: 3, hp: 1.3, desc: 'Wardens +3 armour, +30% health. Nothing gets past.' },
    ],
  },
  ranger: {
    arms: [
      { name: 'Rifled Barrels', cost: { coin: 45, iron: 15 }, dmg: 1.2, range: 0.5, desc: 'Rangers +20% damage, +½ range.' },
      { name: 'Lever Actions', cost: { coin: 75, iron: 30 }, cd: 0.78, desc: 'Rangers fire 28% faster.' },
      { name: 'Repeaters', cost: { coin: 110, iron: 45 }, dmg: 1.25, range: 0.5, desc: 'Rangers another +25% damage, +½ range.' },
    ],
    armour: [
      { name: 'Leather Jerkins', cost: { coin: 35, wood: 20 }, armor: 1, hp: 1.2, desc: 'Rangers +1 armour, +20% health.' },
      { name: 'Brigandines', cost: { coin: 60, iron: 25 }, armor: 2, hp: 1.2, desc: 'Rangers +2 armour, +20% health.' },
      { name: 'Oilskin Dusters', cost: { coin: 90, iron: 30, wood: 30 }, armor: 2, hp: 1.2, noise: 0.75, desc: 'Rangers +2 armour, +20% health, and their shots carry 25% less far.' },
    ],
  },
  marksman: {
    arms: [
      { name: 'Hollow Points', cost: { coin: 50, iron: 20 }, dmg: 1.3, desc: 'Marksmen +30% damage.' },
      { name: 'Match Scopes', cost: { coin: 80, iron: 30 }, range: 1.5, cd: 0.85, desc: 'Marksmen +1½ range and fire faster.' },
      { name: 'Elephant Guns', cost: { coin: 120, iron: 50 }, dmg: 1.4, desc: 'Marksmen another +40% damage. One shot, one less.' },
    ],
    armour: [
      { name: 'Ghillie Cloaks', cost: { coin: 40, wood: 20 }, noise: 0.6, hp: 1.15, desc: 'Marksmen are 40% quieter, +15% health.' },
      { name: 'Padded Coats', cost: { coin: 60, iron: 25 }, armor: 2, hp: 1.25, desc: 'Marksmen +2 armour, +25% health.' },
      { name: 'Steel Breastplates', cost: { coin: 100, iron: 45 }, armor: 2, hp: 1.3, desc: 'Marksmen +2 armour, +30% health.' },
    ],
  },
};
const UUP_ADD = ['range', 'armor'];
const UUP_TRACK = { arms: 'Arms', armour: 'Armour' };

// Ranks fighters earn by killing the dead.
const RANKS = [
  { name: 'Recruit', kills: 0, mul: 1 },
  { name: 'Veteran', kills: 5, mul: 1.15 },
  { name: 'Elite', kills: 15, mul: 1.3 },
];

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
  'Select a building and press <kbd>U</kbd> to <b>upgrade</b> it. Barracks sell arms and armour for your fighters, and fighters rank up as they kill.',
  'Select the Hall and press <kbd>R</kbd> for <b>research</b>. Upgrading the Hall opens more of it, and the top tier of every building.',
  '<kbd>Space</kbd> pauses. You can still give orders and place buildings while paused.',
];
