// The pass itself: nine connected regions in a 3x3 snake, generated from one
// seed. This file only builds the mountain; rules.js walks on it.

import { makeRng } from './rng.js';

export const COLS = 3;
export const ROWS = 3;
export const REGION_W = 18;
export const REGION_H = 11;
export const MAP_W = COLS * REGION_W;
export const MAP_H = ROWS * REGION_H;

// Region numbers snake across the grid, so 1..9 is always a walkable route:
//   1 2 3
//   6 5 4
//   7 8 9
const SNAKE = [1, 2, 3, 6, 5, 4, 7, 8, 9];

export const REGION_NAMES = {
  1: 'Trailhead Meadow',
  2: 'Pinewood',
  3: 'Scree Slope',
  4: 'Thorn Hollow',
  5: 'Meltwater Ford',
  6: 'Dark Cleft',
  7: 'Icefall',
  8: 'Cold Shoulder',
  9: 'Summit Shrine',
};

// The danger each region is known for, and the gear that answers it. The clue
// is built from this table, which is why the clue is always true.
export const REGION_DANGER = {
  4: { tile: '%', name: 'thorn scrub', gear: 'shears', hurt: 'Thorns rake you for 2. Shears would cut a way.' },
  5: { tile: '=', name: 'meltwater river', gear: 'rope', hurt: 'The current sweeps you back. A rope would hold.' },
  6: { tile: ':', name: 'lightless dark', gear: 'lantern', hurt: 'Something moves in the dark beside you.' },
  7: { tile: '~', name: 'blue ice', gear: 'crampons', hurt: 'Your boots skate on blue ice. Crampons would bite.' },
  8: { tile: '^', name: 'killing cold', gear: 'cloak', hurt: 'The cold bites through you. A cloak would blunt it.' },
};

export const GEAR = {
  shears: { glyph: 's', name: 'shears', use: 'cut thorn scrub (Region 4) without bleeding; snip a snare' },
  rope: { glyph: 'p', name: 'rope', use: 'cross the meltwater (Region 5); tie off a charging ibex' },
  lantern: { glyph: 'l', name: 'lantern', use: 'see in the Dark Cleft (Region 6); flare to blind a foe [G]' },
  crampons: { glyph: 'k', name: 'crampons', use: 'walk blue ice (Region 7) without skating' },
  cloak: { glyph: 'C', name: 'wool cloak', use: 'endure the Cold Shoulder (Region 8) and the night return' },
  axe: { glyph: '/', name: 'ice axe', use: 'hit harder (4-6); pry frozen doors and avalanche rubble' },
};

// Where each piece of gear is left for the next climber: always before the
// region whose danger it answers, never behind it.
const GEAR_REGION = { shears: 2, rope: 3, lantern: 4, axe: 5, crampons: 6, cloak: 7 };

export const QUESTS = {
  relic: {
    title: 'Recover the Sun Relic',
    goalGlyph: 'A',
    goalName: 'the Sun Relic on its cairn',
    done: 'The Sun Relic is in your pack. Now get back down: the pass will not be the one you climbed.',
  },
  curse: {
    title: 'Break the Summit Curse',
    goalGlyph: 'Y',
    goalName: 'the curse-stone, humming',
    done: 'The curse-stone cracks and goes quiet. Now get back down: the pass will not be the one you climbed.',
  },
  beast: {
    title: 'Drive Out the Pale Beast',
    goalGlyph: 'B',
    goalName: 'the Pale Beast, watching',
    done: 'The Pale Beast flees over the ridge. Now get back down: the pass will not be the one you climbed.',
  },
};

const FOE_KINDS = {
  wolf: { glyph: 'w', name: 'wolf', hp: 6, dmg: 2, tell: 'crouches to lunge in a straight line' },
  ibex: { glyph: 'i', name: 'ibex', hp: 8, dmg: 2, tell: 'lowers its horns to charge and shove' },
  raven: { glyph: 'r', name: 'raven', hp: 4, dmg: 1, tell: 'eyes your rations, ready to snatch and flee' },
  marmot: { glyph: 'm', name: 'marmot', hp: 5, dmg: 1, tell: 'drags a snare of wire across the path' },
  leopard: { glyph: 'L', name: 'snow leopard', hp: 10, dmg: 3, tell: 'circles for your blind side' },
};
export { FOE_KINDS };

/** Region number (1-9) of a map cell, or 0 outside the pass. */
export function regionAt(x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return 0;
  const col = Math.floor(x / REGION_W);
  const row = Math.floor(y / REGION_H);
  return SNAKE[row * COLS + col];
}

/** Top-left corner of a region's rectangle. */
export function regionOrigin(region) {
  const index = SNAKE.indexOf(region);
  return { x: (index % COLS) * REGION_W, y: Math.floor(index / COLS) * REGION_H };
}

const key = (x, y) => `${x},${y}`;

/**
 * Generate the whole pass for a seed.
 * Returns tiles (rows of characters), doors, gear and ration placements, foe
 * spawns, the quest, its true clue, and the start and goal cells.
 */
export function generateWorld(seed) {
  const rng = makeRng(`mountain:${seed}`);
  const tiles = Array.from({ length: MAP_H }, () => Array(MAP_W).fill('#'));

  // Carve each region's interior, then scatter its character: pines, scree,
  // thorn, river, dark, ice, cold rock.
  for (let region = 1; region <= 9; region += 1) {
    const { x: ox, y: oy } = regionOrigin(region);
    for (let y = oy + 1; y < oy + REGION_H - 1; y += 1) {
      for (let x = ox + 1; x < ox + REGION_W - 1; x += 1) {
        tiles[y][x] = region === 6 ? ':' : '.';
      }
    }
    const scatter = (glyph, count) => {
      for (let i = 0; i < count; i += 1) {
        const x = ox + rng.range(1, REGION_W - 2);
        const y = oy + rng.range(1, REGION_H - 2);
        if (tiles[y][x] === '.' || tiles[y][x] === ':') tiles[y][x] = glyph;
      }
    };
    if (region === 1) { scatter('T', 6); scatter(',', 14); }
    if (region === 2) { scatter('T', 26); scatter(',', 8); }
    if (region === 3) { scatter(',', 34); scatter('^', 7); }
    if (region === 4) { scatter('%', 30); scatter('T', 8); }
    if (region === 6) { scatter('#', 10); }
    if (region === 7) { scatter('~', 52); scatter('^', 6); }
    if (region === 8) { scatter('^', 20); scatter('~', 16); scatter(',', 10); }
    if (region === 9) { scatter('^', 12); scatter(',', 10); }
    if (region === 5) {
      // The meltwater runs down the middle of the ford, two tiles wide, with
      // three stepping stones: crossable barefoot at a price, easy on a rope.
      const riverX = ox + 8;
      for (let y = oy + 1; y < oy + REGION_H - 1; y += 1) {
        tiles[y][riverX] = '=';
        tiles[y][riverX + 1] = '=';
      }
      for (const dy of [2, 5, 8]) tiles[oy + dy][riverX] = 'o';
      scatter('T', 8);
      scatter(',', 10);
    }
  }

  // Doors on the snake route 1-2-...-9, plus two seeded side doors so the
  // pass has loops and a way round an avalanche.
  const doors = [];
  const doorBetween = (a, b) => {
    const oa = regionOrigin(a);
    const ob = regionOrigin(b);
    if (oa.y === ob.y) {
      const x = Math.max(oa.x, ob.x);
      const y = oa.y + rng.range(2, REGION_H - 3);
      tiles[y][x - 1] = '+';
      tiles[y][x] = '+';
      doors.push({ a, b, cells: [[x - 1, y], [x, y]] });
    } else {
      const y = Math.max(oa.y, ob.y);
      const x = oa.x + rng.range(2, REGION_W - 3);
      tiles[y - 1][x] = '+';
      tiles[y][x] = '+';
      doors.push({ a, b, cells: [[x, y - 1], [x, y]] });
    }
  };
  for (let region = 1; region < 9; region += 1) doorBetween(region, region + 1);
  doorBetween(1, 6);
  doorBetween(2, 5);
  doorBetween(7, 6);

  // Guarantee the snake route is walkable: carve an L-path inside every region
  // from its entry door to its exit door, clearing obstacles (never hazards
  // that are the region's point: thorn, river, dark, ice stay, they are the
  // gear gates; only solid rock and pines are cleared).
  const clearable = new Set(['#', 'T', '^']);
  const carve = (x0, y0, x1, y1) => {
    let x = x0;
    let y = y0;
    const step = () => {
      if (clearable.has(tiles[y][x])) tiles[y][x] = regionAt(x, y) === 6 ? ':' : '.';
    };
    step();
    while (x !== x1) { x += Math.sign(x1 - x); step(); }
    while (y !== y1) { y += Math.sign(y1 - y); step(); }
  };
  const doorCellIn = (door, region) => {
    const cell = door.cells.find(([x, y]) => regionAt(x, y) === region) ?? door.cells[0];
    return { x: cell[0], y: cell[1] };
  };
  for (let region = 1; region <= 9; region += 1) {
    const mine = doors.filter((d) => d.a === region || d.b === region);
    for (let i = 1; i < mine.length; i += 1) {
      const from = doorCellIn(mine[0], region);
      const to = doorCellIn(mine[i], region);
      carve(from.x, from.y, to.x, to.y);
    }
  }

  const freeCell = (region, avoid = new Set()) => {
    const { x: ox, y: oy } = regionOrigin(region);
    for (let tries = 0; tries < 300; tries += 1) {
      const x = ox + rng.range(1, REGION_W - 2);
      const y = oy + rng.range(1, REGION_H - 2);
      const tile = tiles[y][x];
      if ((tile === '.' || tile === ',' || tile === ':') && !avoid.has(key(x, y))) return { x, y };
    }
    return { x: ox + 2, y: oy + 2 };
  };

  const start = freeCell(1);
  tiles[start.y][start.x] = '<';
  const taken = new Set([key(start.x, start.y)]);

  // The clue cairn stands by the trailhead where every climber reads it.
  const cairn = freeCell(1, taken);
  tiles[cairn.y][cairn.x] = '!';
  taken.add(key(cairn.x, cairn.y));

  const questKind = rng.pick(Object.keys(QUESTS));
  const goal = freeCell(9, taken);
  tiles[goal.y][goal.x] = QUESTS[questKind].goalGlyph;
  taken.add(key(goal.x, goal.y));
  // The goal must be reachable on foot, not walled in by summit rock: carve
  // from the shrine door to the goal, clearing only solid tiles.
  const shrineDoor = doors.find((d) => d.a === 8 && d.b === 9);
  if (shrineDoor) {
    const entry = doorCellIn(shrineDoor, 9);
    carve(entry.x, entry.y, goal.x, goal.y);
    tiles[goal.y][goal.x] = QUESTS[questKind].goalGlyph;
  }

  const gearItems = Object.entries(GEAR_REGION).map(([gear, region]) => {
    const cell = freeCell(region, taken);
    taken.add(key(cell.x, cell.y));
    // Gear the clue promises must be reachable: carve from a door of its region.
    const door = doors.find((d) => d.a === region || d.b === region);
    if (door) {
      const entry = doorCellIn(door, region);
      carve(entry.x, entry.y, cell.x, cell.y);
    }
    return { gear, region, ...cell };
  });

  const rations = [];
  for (const region of [2, 4, 6, 8]) {
    const cell = freeCell(region, taken);
    taken.add(key(cell.x, cell.y));
    const door = doors.find((d) => d.a === region || d.b === region);
    if (door) {
      const entry = doorCellIn(door, region);
      carve(entry.x, entry.y, cell.x, cell.y);
    }
    rations.push({ region, ...cell });
  }

  // Ordinary foes: the encounters the whole game is judged on. Each kind has
  // a telegraphed tell, so the choice is read, not guessed.
  const foePlan = [
    [2, 'wolf'], [3, 'ibex'], [3, 'raven'], [4, 'marmot'], [5, 'wolf'],
    [6, 'raven'], [6, 'wolf'], [7, 'ibex'], [8, 'leopard'], [8, 'marmot'],
  ];
  const foes = foePlan.map(([region, kind], index) => {
    const cell = freeCell(region, taken);
    taken.add(key(cell.x, cell.y));
    const base = FOE_KINDS[kind];
    return {
      id: index, kind, region, ...cell,
      hp: base.hp, maxHp: base.hp, state: 'prowl', timer: 0, tx: 0, ty: 0,
    };
  });

  // The true clue names the quest, the hardest gate on the way and where its
  // gear lies. Every word of it is checked against the generated pass.
  const gateRegion = rng.pick([4, 5, 6, 7, 8]);
  const danger = REGION_DANGER[gateRegion];
  const gearHome = gearItems.find((item) => item.gear === danger.gear);
  const clue =
    `TRUE CLUE: ${QUESTS[questKind].goalName} waits in Region 9 (${REGION_NAMES[9]}). ` +
    `The ${danger.name} of Region ${gateRegion} (${REGION_NAMES[gateRegion]}) stops the unready; ` +
    `you will find the ${GEAR[danger.gear].name} in Region ${gearHome.region} (${REGION_NAMES[gearHome.region]}).`;

  return {
    seed: String(seed), tiles, doors, start, cairn, goal, questKind,
    gearItems, rations, foes, clue, gateRegion,
  };
}

/** Tiles no one may stand on. Hazards are standable; they charge for it. */
export const SOLID = new Set(['#', 'T', '^']);
