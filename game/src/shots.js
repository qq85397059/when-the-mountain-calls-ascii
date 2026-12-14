// Screenshot scenes (?shot=encounter|gear|return|end). Each stages a state the
// real rules can reach — same generator, same foes, same panels — so the frame
// is the game itself, never a mock-up. The first by name is the cover.

import { SOLID, regionOrigin } from './world.js';
import { beginReturn } from './rules.js';

function freeNear(state, x, y) {
  for (let r = 0; r < 8; r += 1) {
    for (let dy = -r; dy <= r; dy += 1) {
      for (let dx = -r; dx <= r; dx += 1) {
        const cx = x + dx;
        const cy = y + dy;
        if (!SOLID.has(state.tiles[cy]?.[cx]) && !state.foes.some((f) => f.hp > 0 && f.x === cx && f.y === cy)) {
          return { x: cx, y: cy };
        }
      }
    }
  }
  return { x, y };
}

function place(state, x, y) {
  const cell = freeNear(state, x, y);
  state.player.x = cell.x;
  state.player.y = cell.y;
}

function foeOf(state, kind, region) {
  return state.foes.find((f) => f.kind === kind && f.region === region)
    ?? state.foes.find((f) => f.kind === kind);
}

/** Cover: an ordinary wolf, mid-lunge-tell, and the four answers to it. */
function stageEncounter(state) {
  const wolf = foeOf(state, 'wolf', 5);
  state.player.pack = ['shears', 'rope'];
  state.player.hp = 19;
  state.player.rations = 3;
  state.turn = 41;
  // Stand in the wolf's line, three tiles off, so its tell is live.
  place(state, wolf.x - 3, wolf.y);
  wolf.state = 'windup';
  state.log = [
    'Picked up the rope: cross the meltwater (Region 5).',
    `The wolf crouches to lunge in a straight line. Answer it this turn!`,
    'Bump, brace, throw a ration, or step out of its line.',
  ];
}

/** Gear gates danger: crampons on blue ice, pack full of decisions. */
function stageGear(state) {
  const origin = regionOrigin(7);
  state.player.pack = ['rope', 'lantern', 'crampons', 'axe'];
  state.player.hp = 16;
  state.player.rations = 2;
  state.turn = 96;
  place(state, origin.x + 9, origin.y + 5);
  state.tiles[state.player.y][state.player.x] = '~';
  const ibex = foeOf(state, 'ibex', 7);
  if (ibex) { ibex.state = 'prowl'; }
  state.log = [
    'Crampons bite the blue ice. Steady.',
    'Pack full (4 slots, six tools): the cloak stayed behind,',
    'so Region 8 cold will cost HP. Gear is a decision.',
    'Shears cut thorn, rope holds the river, lantern lights dark.',
  ];
}

/** The return: night, avalanche rubble, risen river, foes downhill. */
function stageReturn(state) {
  state.player.pack = ['lantern', 'crampons', 'axe', 'cloak'];
  state.player.hp = 13;
  state.player.rations = 1;
  state.turn = 158;
  state.beaten = 4;
  beginReturn(state);
  const origin = regionOrigin(4);
  place(state, origin.x + 4, origin.y + 5);
  const wolf = foeOf(state, 'wolf', 5);
  if (wolf) {
    const cell = freeNear(state, state.player.x + 4, state.player.y);
    wolf.x = cell.x;
    wolf.y = cell.y;
    wolf.state = 'windup';
  }
  state.log = [
    'CHANGED PASS: avalanche seals the Region 3-4 door (R).',
    'Meltwater risen: stepping stones gone. Night falls.',
    'Your lantern holds the dark back; foes migrate downhill.',
    'Reach the trailhead (<) in Region 1 to finish.',
  ];
}

/** The run's end, with its outcome. */
function stageEnd(state) {
  state.player.pack = ['lantern', 'crampons', 'axe', 'cloak'];
  state.player.hp = 9;
  state.player.rations = 1;
  state.turn = 211;
  state.beaten = 6;
  state.phase = 'won';
  state.night = true;
  place(state, state.world.start.x, state.world.start.y);
  state.log = ['Down safe. The pass changed behind you.'];
}

export function stageShot(name, state) {
  if (name === 'gear') stageGear(state);
  else if (name === 'return') stageReturn(state);
  else if (name === 'end') stageEnd(state);
  else stageEncounter(state);
}
