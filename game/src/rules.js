// Turn rules: one keyboard turn at a time. Every ordinary foe telegraphs its
// intent a turn early, so an encounter is a choice the player reads — strike,
// brace, throw a ration, or step aside — never a dice roll in the dark.

import { makeRng } from './rng.js';
import {
  FOE_KINDS, GEAR, QUESTS, REGION_DANGER, REGION_NAMES, SOLID,
  generateWorld, regionAt,
} from './world.js';

export const PACK_LIMIT = 4;

export function newRun(seed) {
  const world = generateWorld(seed);
  return {
    seed: String(seed),
    world,
    tiles: world.tiles.map((row) => [...row]),
    player: {
      x: world.start.x, y: world.start.y,
      hp: 30, maxHp: 30, rations: 3, pack: [], braced: false, snared: false,
    },
    foes: world.foes.map((foe) => ({ ...foe })),
    gearItems: world.gearItems.map((item) => ({ ...item })),
    rations: world.rations.map((item) => ({ ...item })),
    turn: 0,
    phase: 'climb', // climb -> return -> won | dead
    night: false,
    beastHp: 14,
    beaten: 0,
    log: [
      `Seed ${seed}. ${QUESTS[world.questKind].title}.`,
      'Read the cairn (!). The clue is true; the gear is the way.',
    ],
    rng: makeRng(`run:${seed}`),
  };
}

export const hasGear = (state, gear) => state.player.pack.includes(gear);
export const playerRegion = (state) => regionAt(state.player.x, state.player.y);

function say(state, line) {
  state.log.push(line);
  if (state.log.length > 40) state.log.splice(0, state.log.length - 40);
}

function hurt(state, amount, why) {
  if (amount <= 0) return;
  state.player.hp -= amount;
  say(state, `${why} (-${amount} HP)`);
  if (state.player.hp <= 0) {
    state.player.hp = 0;
    state.phase = 'dead';
    say(state, 'The mountain keeps you. Death ends the run.');
  }
}

const foeAt = (state, x, y) => state.foes.find((f) => f.hp > 0 && f.x === x && f.y === y);
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);

/** The foe whose intent the player must answer now, if any. */
export function pressingFoe(state) {
  const near = state.foes
    .filter((f) => f.hp > 0 && dist(f, state.player) <= 5 && f.state !== 'distracted')
    .sort((a, b) => dist(a, state.player) - dist(b, state.player));
  return near[0] ?? null;
}

/**
 * The choice an ordinary encounter offers, in words the panel can print.
 * This is the heart of the game: four answers, four different endings.
 */
export function encounterChoice(state) {
  const foe = pressingFoe(state);
  if (!foe) return null;
  const base = FOE_KINDS[foe.kind];
  const strike = hasGear(state, 'axe') ? 'strike 4-6 with the axe' : 'strike 2-4 barehanded';
  const special = {
    wolf: 'step out of its line and its lunge misses, leaving it EXPOSED (+2 to your next hit)',
    ibex: hasGear(state, 'rope')
      ? 'brace and your rope ties it off: stunned 2 turns'
      : 'brace or it shoves you 2 tiles — check what is behind you',
    raven: 'it wants a ration, not you: throw one [F] and it leaves happy',
    marmot: hasGear(state, 'shears')
      ? 'your shears snip its snare for free; strike it before it resets'
      : 'if it snares you, [B] brace breaks the wire but costs the turn',
    leopard: hasGear(state, 'lantern')
      ? 'flare the lantern [G] to blind it for 3 turns'
      : 'it hits for 4 from the side: brace [B] to halve it and counter',
  }[foe.kind];
  return {
    foe,
    headline: `${base.name.toUpperCase()} (${foe.hp} HP) ${base.tell}.`,
    options: [
      `Bump it: ${strike}.`,
      '[B] Brace: halve its hit, counter for 2.',
      `[F] Throw a ration (${state.player.rations} left): distract it 3 turns.`,
      `Or ${special}.`,
    ],
  };
}

function strikeFoe(state, foe) {
  const exposed = foe.state === 'exposed';
  const dmg = (hasGear(state, 'axe') ? state.rng.range(4, 6) : state.rng.range(2, 4)) + (exposed ? 2 : 0);
  foe.hp -= dmg;
  say(state, `You hit the ${foe.kind} for ${dmg}${exposed ? ' — exposed!' : ''}.`);
  if (foe.hp <= 0) {
    state.beaten += 1;
    say(state, `The ${foe.kind} is beaten and limps off the path.`);
    if (state.rng.chance(0.5)) {
      state.player.rations += 1;
      say(state, 'It drops a ration. (+1 ration)');
    }
  } else if (foe.state === 'windup') {
    foe.state = 'prowl';
    say(state, `The ${foe.kind}'s wind-up is broken.`);
  }
}

function foeHit(state, foe, amount, why) {
  let dmg = amount;
  if (state.player.braced) {
    dmg = Math.ceil(dmg / 2);
    foe.hp -= 2;
    say(state, `Braced: you counter the ${foe.kind} for 2.`);
    if (foe.hp <= 0) { state.beaten += 1; say(state, `The ${foe.kind} is beaten.`); }
  }
  hurt(state, dmg, why);
}

function lineClear(state, foe) {
  const p = state.player;
  if (foe.x !== p.x && foe.y !== p.y) return false;
  const dx = Math.sign(p.x - foe.x);
  const dy = Math.sign(p.y - foe.y);
  let x = foe.x + dx;
  let y = foe.y + dy;
  while (x !== p.x || y !== p.y) {
    if (SOLID.has(state.tiles[y][x])) return false;
    x += dx;
    y += dy;
  }
  return true;
}

function stepToward(state, foe, steps) {
  for (let i = 0; i < steps; i += 1) {
    const p = state.player;
    const options = [[1, 0], [-1, 0], [0, 1], [0, -1]]
      .map(([dx, dy]) => ({ x: foe.x + dx, y: foe.y + dy }))
      // Foes hold their home region on the climb; on the return they migrate.
      .filter((c) => state.phase === 'return' || regionAt(c.x, c.y) === foe.region)
      .filter((c) => !SOLID.has(state.tiles[c.y]?.[c.x]) && !(c.x === p.x && c.y === p.y) && !foeAt(state, c.x, c.y))
      .sort((a, b) => dist(a, p) - dist(b, p));
    if (options.length && dist(options[0], p) < dist(foe, p)) {
      foe.x = options[0].x;
      foe.y = options[0].y;
    }
  }
}

function foeTurn(state, foe) {
  const p = state.player;
  const base = FOE_KINDS[foe.kind];
  if (foe.timer > 0) foe.timer -= 1;
  if (foe.state === 'distracted' || foe.state === 'blinded' || foe.state === 'stunned') {
    if (foe.timer <= 0) foe.state = 'prowl';
    return;
  }
  const d = dist(foe, p);
  const sameRegion = regionAt(foe.x, foe.y) === playerRegion(state);

  // A wound-up lunge or charge lands now — or whiffs past where you stood.
  if (foe.state === 'windup') {
    // Hit or miss, a lunge leaves the foe spent and EXPOSED for two turns:
    // answering the tell is rewarded, and no foe charges in a loop.
    foe.state = 'exposed';
    foe.timer = 2;
    if (lineClear(state, foe) && d <= 5) {
      if (foe.kind === 'ibex') {
        if (p.braced && hasGear(state, 'rope')) {
          foe.state = 'stunned';
          foe.timer = 2;
          say(state, 'Your rope ties the ibex off. Stunned 2 turns.');
          return;
        }
        const dx = Math.sign(p.x - foe.x);
        const dy = Math.sign(p.y - foe.y);
        foe.x = p.x - dx;
        foe.y = p.y - dy;
        let shoved = 0;
        for (let i = 0; i < 2; i += 1) {
          const nx = p.x + dx;
          const ny = p.y + dy;
          if (SOLID.has(state.tiles[ny]?.[nx]) || foeAt(state, nx, ny)) break;
          p.x = nx;
          p.y = ny;
          shoved += 1;
        }
        foeHit(state, foe, base.dmg + (shoved < 2 ? 2 : 0),
          shoved < 2 ? 'The ibex slams you into rock' : 'The ibex shoves you down the slope');
        applyTile(state, dx, dy);
      } else {
        foe.x = p.x - Math.sign(p.x - foe.x);
        foe.y = p.y - Math.sign(p.y - foe.y);
        foeHit(state, foe, base.dmg, `The ${foe.kind} lunges and bites`);
      }
    } else {
      say(state, `The ${foe.kind} lunges past you — EXPOSED. Strike now for +2.`);
    }
    return;
  }
  if (foe.state === 'exposed') {
    if (foe.timer > 0) return; // spent: this is the player's window to strike
    foe.state = 'prowl';
  }

  if (!sameRegion && d > 4) return; // out of its territory: it watches, no more

  if (d === 1) {
    if (foe.kind === 'raven' && p.rations > 0 && !p.braced) {
      p.rations -= 1;
      foe.state = 'distracted';
      foe.timer = 4;
      say(state, 'The raven snatches a ration and flees. (-1 ration)');
    } else if (foe.kind === 'marmot' && !p.snared) {
      if (hasGear(state, 'shears')) {
        say(state, 'The marmot snares you; your shears snip the wire. No turn lost.');
      } else {
        p.snared = true;
        say(state, 'Snared! [B] brace breaks the wire, or shears would have cut it.');
      }
    } else {
      foeHit(state, foe, base.dmg, `The ${foe.kind} hits you`);
    }
    return;
  }

  // Wind up a telegraphed attack when the line is there to read.
  if ((foe.kind === 'wolf' || foe.kind === 'ibex') && d >= 2 && d <= 4 && lineClear(state, foe)) {
    foe.state = 'windup';
    say(state, `The ${foe.kind} ${base.tell}. Answer it this turn!`);
    return;
  }
  stepToward(state, foe, foe.kind === 'leopard' ? 2 : 1);
  if (foe.kind === 'leopard' && dist(foe, p) === 1) {
    foeHit(state, foe, base.dmg, 'The snow leopard strikes from your blind side');
  }
}

/** What the tile under the player does to them. dx,dy is how they arrived. */
function applyTile(state, dx, dy) {
  const p = state.player;
  const tile = state.tiles[p.y][p.x];
  const region = playerRegion(state);
  if (tile === '%') {
    if (hasGear(state, 'shears')) {
      state.tiles[p.y][p.x] = '.';
      say(state, 'Your shears cut a way through the thorn scrub.');
    } else hurt(state, 2, REGION_DANGER[4].hurt);
  } else if (tile === '=') {
    if (hasGear(state, 'rope')) say(state, 'Your rope holds against the meltwater.');
    else {
      p.x -= dx;
      p.y -= dy;
      hurt(state, 1, REGION_DANGER[5].hurt);
    }
  } else if (tile === '~') {
    if (hasGear(state, 'crampons')) say(state, 'Crampons bite the blue ice. Steady.');
    else {
      const nx = p.x + dx;
      const ny = p.y + dy;
      if (!SOLID.has(state.tiles[ny]?.[nx]) && !foeAt(state, nx, ny)) {
        p.x = nx;
        p.y = ny;
      }
      hurt(state, 1, REGION_DANGER[7].hurt);
    }
  } else if (tile === ':' && !hasGear(state, 'lantern')) {
    if (state.rng.chance(0.35)) hurt(state, 1, REGION_DANGER[6].hurt);
  }
  if (region === 8 && state.turn % 3 === 0 && !hasGear(state, 'cloak')) {
    hurt(state, 1, REGION_DANGER[8].hurt);
  }
  if (state.night && region !== 9 && state.turn % 6 === 0 && !hasGear(state, 'cloak')) {
    hurt(state, 1, 'Night cold on the return. A cloak would blunt it.');
  }
}

function pickups(state) {
  const p = state.player;
  const gearIndex = state.gearItems.findIndex((item) => item.x === p.x && item.y === p.y);
  if (gearIndex >= 0) {
    const item = state.gearItems[gearIndex];
    if (p.pack.length < PACK_LIMIT) {
      p.pack.push(item.gear);
      state.gearItems.splice(gearIndex, 1);
      say(state, `Picked up the ${GEAR[item.gear].name}: ${GEAR[item.gear].use}.`);
    } else {
      say(state, `Pack full (${PACK_LIMIT}). Press 1-${PACK_LIMIT} to swap out a piece for the ${GEAR[item.gear].name}.`);
    }
  }
  const rationIndex = state.rations.findIndex((item) => item.x === p.x && item.y === p.y);
  if (rationIndex >= 0) {
    state.rations.splice(rationIndex, 1);
    p.rations += 1;
    say(state, 'Found a ration. (+1 ration, [E] eats for +8 HP)');
  }
  if (state.tiles[p.y][p.x] === '!') say(state, state.world.clue);
}

/** The pass changes behind you: avalanche, risen river, night, migrated foes. */
export function beginReturn(state) {
  state.phase = 'return';
  state.night = true;
  const door = state.world.doors.find((d) => (d.a === 3 && d.b === 4) || (d.a === 4 && d.b === 3));
  if (door) for (const [x, y] of door.cells) state.tiles[y][x] = 'R';
  for (let y = 0; y < state.tiles.length; y += 1) {
    for (let x = 0; x < state.tiles[y].length; x += 1) {
      if (state.tiles[y][x] === 'o' && regionAt(x, y) === 5) state.tiles[y][x] = '=';
    }
  }
  say(state, 'CHANGED PASS: an avalanche seals the Region 3-4 door (R rubble; an axe pries it, or loop via Regions 2-5).');
  say(state, 'The meltwater has risen: the stepping stones are gone. Night falls; sight shrinks without a lantern.');
  say(state, 'Foes migrate downhill toward Region 1. Reach the trailhead (<) to finish the run.');
}

function questBump(state) {
  const kind = state.world.questKind;
  if (kind === 'beast') {
    const dmg = hasGear(state, 'axe') ? state.rng.range(4, 6) : state.rng.range(2, 4);
    state.beastHp -= dmg;
    say(state, `You strike the Pale Beast for ${dmg} (${Math.max(0, state.beastHp)} HP left).`);
    if (state.beastHp <= 0) {
      say(state, QUESTS.beast.done);
      beginReturn(state);
    } else {
      hurt(state, state.player.braced ? 2 : 4, 'The Pale Beast mauls you');
    }
    return;
  }
  if (kind === 'curse' && !hasGear(state, 'lantern')) {
    say(state, 'The curse-stone is lightless and cold. A lantern would show its seam. (You can still try: bump again.)');
    if (state.curseTried) {
      hurt(state, 3, 'You crack the curse-stone barehanded in the dark');
      say(state, QUESTS.curse.done);
      beginReturn(state);
    }
    state.curseTried = true;
    return;
  }
  say(state, QUESTS[kind].done);
  beginReturn(state);
}

function endTurn(state) {
  state.turn += 1;
  for (const foe of state.foes) {
    if (state.phase === 'dead') break;
    if (foe.hp > 0) foeTurn(state, foe);
  }
  state.player.braced = false;
}

/** One player action. Returns true when a turn was spent. */
export function act(state, action) {
  if (state.phase === 'won' || state.phase === 'dead') return false;
  const p = state.player;

  if (action.type === 'swap') {
    const item = state.gearItems.find((g) => g.x === p.x && g.y === p.y);
    if (!item || !p.pack[action.index]) return false;
    const dropped = p.pack[action.index];
    p.pack[action.index] = item.gear;
    item.gear = dropped;
    say(state, `Swapped the ${GEAR[dropped].name} for the ${GEAR[item.gear].name}. Gear is a decision: ${PACK_LIMIT} slots, six tools.`);
    return false;
  }

  if (p.snared && action.type !== 'brace') {
    say(state, 'Snared fast. [B] brace breaks the wire.');
    return false;
  }

  if (action.type === 'move') {
    const nx = p.x + action.dx;
    const ny = p.y + action.dy;
    const tile = state.tiles[ny]?.[nx];
    if (tile === undefined) return false;
    const foe = foeAt(state, nx, ny);
    if (foe) {
      strikeFoe(state, foe);
    } else if (tile === QUESTS[state.world.questKind].goalGlyph && state.phase === 'climb'
      && nx === state.world.goal.x && ny === state.world.goal.y) {
      questBump(state);
    } else if (tile === 'R') {
      if (hasGear(state, 'axe')) {
        state.tiles[ny][nx] = '.';
        say(state, 'Your ice axe pries the avalanche rubble open.');
      } else {
        say(state, 'Avalanche rubble (R). An ice axe pries it; otherwise loop via Regions 2-5 or 1-6.');
        return false;
      }
    } else if (SOLID.has(tile)) {
      return false;
    } else {
      p.x = nx;
      p.y = ny;
      applyTile(state, action.dx, action.dy);
      pickups(state);
      if (tile === '<' && state.phase === 'return') {
        state.phase = 'won';
        say(state, `Down safe. ${QUESTS[state.world.questKind].title} — done, and the pass changed behind you.`);
      }
    }
  } else if (action.type === 'brace') {
    p.braced = true;
    if (p.snared) {
      p.snared = false;
      say(state, 'You brace and snap the snare wire.');
    } else say(state, 'You brace: halve the next hit and counter for 2.');
  } else if (action.type === 'throw') {
    if (p.rations <= 0) { say(state, 'No rations left to throw.'); return false; }
    const foe = pressingFoe(state);
    if (!foe) { say(state, 'No foe near enough to distract.'); return false; }
    p.rations -= 1;
    foe.state = 'distracted';
    foe.timer = 3;
    say(state, `You throw a ration. The ${foe.kind} goes for it: distracted 3 turns. (-1 ration)`);
  } else if (action.type === 'eat') {
    if (p.rations <= 0) { say(state, 'No rations left to eat.'); return false; }
    if (p.hp >= p.maxHp) { say(state, 'Already at full HP.'); return false; }
    p.rations -= 1;
    p.hp = Math.min(p.maxHp, p.hp + 8);
    say(state, `You eat a ration. (+8 HP, now ${p.hp})`);
  } else if (action.type === 'flare') {
    if (!hasGear(state, 'lantern')) { say(state, 'No lantern to flare.'); return false; }
    const foe = pressingFoe(state);
    if (!foe) { say(state, 'No foe near enough to blind.'); return false; }
    foe.state = 'blinded';
    foe.timer = 3;
    say(state, `Lantern flare! The ${foe.kind} is blinded 3 turns.`);
  } else if (action.type === 'wait') {
    say(state, 'You wait and watch the tells.');
  } else {
    return false;
  }

  if (state.phase !== 'won' && state.phase !== 'dead') endTurn(state);
  else state.turn += 1;
  return true;
}

/** Outcome lines for the end screen, win or death. */
export function outcome(state) {
  const quest = QUESTS[state.world.questKind].title;
  if (state.phase === 'won') {
    return [
      'RUN COMPLETE — THE MOUNTAIN LETS YOU GO',
      `Quest: ${quest} (seed ${state.seed})`,
      `Turns ${state.turn} · HP left ${state.player.hp}/${state.player.maxHp} · foes beaten ${state.beaten}`,
      `Gear carried down: ${state.player.pack.map((g) => GEAR[g].name).join(', ') || 'none'}`,
      'You crossed nine regions, answered the clue, and came back',
      'through a changed pass: avalanche, risen river, night.',
    ];
  }
  if (state.phase === 'dead') {
    return [
      'RUN ENDED — DEATH ON THE PASS',
      `Quest: ${quest} (seed ${state.seed})`,
      `Died in Region ${playerRegion(state)} (${REGION_NAMES[playerRegion(state)]}) on turn ${state.turn}.`,
      `Foes beaten ${state.beaten} · gear held: ${state.player.pack.map((g) => GEAR[g].name).join(', ') || 'none'}`,
      'Death ends the run. Press R for a new seed; the clue',
      'will be true again, and the gear will matter again.',
    ];
  }
  return null;
}
