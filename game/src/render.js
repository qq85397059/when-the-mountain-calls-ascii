// Rendering: the whole pass on one screen, drawn in ASCII, with a panel that
// names the seed, region, quest, true clue, gear and the encounter choice —
// everything a player (or a screenshot) needs to read the run at a glance.

import { GEAR, MAP_H, MAP_W, QUESTS, REGION_NAMES, regionAt, regionOrigin } from './world.js';
import { encounterChoice, hasGear, outcome, playerRegion } from './rules.js';

export const VIEW_W = 1280;
export const VIEW_H = 800;

const TILE_COLORS = {
  '#': '#5b6b7f', T: '#3f9e63', '^': '#cfe6ff', ',': '#8a7f63', '.': '#aeb9c6',
  '%': '#e2607a', '=': '#4db8e8', '~': '#bfe9ff', ':': '#6d6a8f', '+': '#ffd166',
  '!': '#ffe45e', '<': '#7dff9a', R: '#e8a04c', o: '#d8c9a3',
  A: '#ffe45e', Y: '#c792ff', B: '#ff5d5d',
};
const FOE_COLORS = { wolf: '#ff9f68', ibex: '#e8dcc3', raven: '#9db4ff', marmot: '#d8a86a', leopard: '#ffffff' };

function wrap(text, width) {
  const lines = [];
  let line = '';
  for (const word of String(text).split(' ')) {
    if ((line + ' ' + word).trim().length > width && line) {
      lines.push(line);
      line = word;
    } else line = (line + ' ' + word).trim();
  }
  if (line) lines.push(line);
  return lines;
}

function panelText(ctx, lines, x, y, { size = 17, color = '#dfe7f2', leading = 21, bold = false } = {}) {
  ctx.font = `${bold ? 'bold ' : ''}${size}px ui-monospace, Menlo, Consolas, monospace`;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  lines.forEach((line, i) => ctx.fillText(line, x, y + i * leading));
  return y + lines.length * leading;
}

function sightRadius(state) {
  if (playerRegion(state) === 6 && !hasGear(state, 'lantern')) return 3;
  if (state.night) return hasGear(state, 'lantern') ? 11 : 6;
  return 99;
}

export function draw(ctx, state) {
  const p = state.player;
  ctx.fillStyle = state.night ? '#0a0f1e' : '#101826';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Header: title, seed, phase. The seed is part of the game, so it is on screen.
  panelText(ctx, ['WHEN THE MOUNTAIN CALLS'], 16, 10, { size: 27, bold: true, color: '#ffe45e', leading: 30 });
  panelText(ctx, [
    `seed ${state.seed} · Region ${playerRegion(state)}/9 ${REGION_NAMES[playerRegion(state)]} · turn ${state.turn}` +
    (state.phase === 'return' ? ' · RETURN: the pass has changed' : state.phase === 'climb' ? ' · climbing' : ''),
  ], 16, 42, { size: 16, color: '#9fd8ff' });

  // The map: nine regions, each labelled, the snake route readable at a glance.
  const cellW = 13;
  const cellH = 19;
  const mapX = 10;
  const mapY = 72;
  const radius = sightRadius(state);
  for (let region = 1; region <= 9; region += 1) {
    const origin = regionOrigin(region);
    ctx.fillStyle = region % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(120,180,255,0.05)';
    ctx.fillRect(mapX + origin.x * cellW, mapY + origin.y * cellH, 18 * cellW, 11 * cellH);
  }
  ctx.font = 'bold 16px ui-monospace, Menlo, Consolas, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let y = 0; y < MAP_H; y += 1) {
    for (let x = 0; x < MAP_W; x += 1) {
      const seen = Math.abs(x - p.x) + Math.abs(y - p.y) <= radius;
      let glyph = state.tiles[y][x];
      let color = TILE_COLORS[glyph] ?? '#aeb9c6';
      const gear = state.gearItems.find((item) => item.x === x && item.y === y);
      const ration = state.rations.find((item) => item.x === x && item.y === y);
      if (gear) { glyph = GEAR[gear.gear].glyph; color = '#7dff9a'; }
      if (ration) { glyph = '*'; color = '#ffd166'; }
      // Beyond sight the pass is remembered, not erased: dim, never blank.
      if (!seen) color = '#3d4a63';
      ctx.fillStyle = color;
      ctx.fillText(glyph, mapX + x * cellW + cellW / 2, mapY + y * cellH + cellH / 2);
    }
  }
  for (const foe of state.foes) {
    if (foe.hp <= 0) continue;
    const seen = Math.abs(foe.x - p.x) + Math.abs(foe.y - p.y) <= radius;
    if (!seen) continue;
    ctx.fillStyle = foe.state === 'windup' ? '#ff5d5d' : FOE_COLORS[foe.kind];
    const glyph = { wolf: 'w', ibex: 'i', raven: 'r', marmot: 'm', leopard: 'L' }[foe.kind];
    ctx.fillText(glyph, mapX + foe.x * cellW + cellW / 2, mapY + foe.y * cellH + cellH / 2);
    if (foe.state === 'windup') {
      ctx.fillStyle = '#ff5d5d';
      ctx.fillText('!', mapX + foe.x * cellW + cellW / 2, mapY + (foe.y - 1) * cellH + cellH / 2);
    }
  }
  // Region numbers on their borders, and the adventurer last, unmissable.
  ctx.font = 'bold 12px ui-monospace, Menlo, Consolas, monospace';
  for (let region = 1; region <= 9; region += 1) {
    const origin = regionOrigin(region);
    ctx.fillStyle = region === playerRegion(state) ? '#ffe45e' : '#7f8ea6';
    ctx.fillText(`R${region}`, mapX + origin.x * cellW + 12, mapY + origin.y * cellH + 9);
  }
  ctx.font = 'bold 19px ui-monospace, Menlo, Consolas, monospace';
  ctx.fillStyle = '#ffffff';
  ctx.fillText('@', mapX + p.x * cellW + cellW / 2, mapY + p.y * cellH + cellH / 2);

  panelText(ctx, [
    '@ you · w wolf · i ibex · r raven · m marmot · L leopard',
    '% thorn · = river · ~ ice · : dark · R rubble · ! clue · < trailhead',
  ], 16, mapY + MAP_H * cellH + 8, { size: 14, color: '#8fa3bd', leading: 18 });

  // Right panel: quest, clue, body, pack, choice, log, keys, credits.
  const px = 730;
  const pw = VIEW_W - px - 16;
  ctx.fillStyle = 'rgba(255,255,255,0.045)';
  ctx.fillRect(px - 10, 66, pw + 20, VIEW_H - 82);
  let y = 76;
  y = panelText(ctx, [`QUEST: ${QUESTS[state.world.questKind].title}`], px, y,
    { size: 19, bold: true, color: '#ffe45e', leading: 23 });
  y = panelText(ctx, wrap(state.world.clue, 40), px, y + 2, { size: 15, color: '#bfe9ff', leading: 19 });
  y += 8;
  const hpBar = '#'.repeat(Math.max(0, Math.round((p.hp / p.maxHp) * 16))).padEnd(16, '-');
  y = panelText(ctx, [
    `HP [${hpBar}] ${p.hp}/${p.maxHp} · rations ${p.rations} · foes beaten ${state.beaten}`,
  ], px, y, { size: 16, bold: true, color: p.hp <= 7 ? '#ff8a8a' : '#dfe7f2' });
  const pack = [0, 1, 2, 3].map((i) => `${i + 1}:${p.pack[i] ? GEAR[p.pack[i]].name : 'empty'}`).join('  ');
  y = panelText(ctx, [`PACK (4 slots, six tools):`, ...wrap(pack, 42)], px, y + 2,
    { size: 15, color: '#7dff9a', leading: 19 });
  y += 8;

  const choice = encounterChoice(state);
  if (choice) {
    const headline = wrap(`ENCOUNTER: ${choice.headline}`, 40);
    const options = choice.options.map((option) => wrap(option, 42));
    const boxH = headline.length * 20 + options.reduce((sum, lines) => sum + lines.length * 18, 0) + 14;
    ctx.fillStyle = 'rgba(255,93,93,0.13)';
    ctx.fillRect(px - 6, y - 4, pw + 12, boxH);
    y = panelText(ctx, headline, px, y,
      { size: 16, bold: true, color: '#ffb3b3', leading: 20 });
    for (const lines of options) {
      y = panelText(ctx, lines, px + 8, y, { size: 14.5, color: '#ffe9c9', leading: 18 });
    }
    y += 14;
  } else {
    y = panelText(ctx, wrap(
      'No foe is pressing you. Gear gates the danger ahead: shears/thorn, rope/river, lantern/dark, crampons/ice, cloak/cold, axe/rubble.',
      42), px, y, { size: 14.5, color: '#a9bcd4', leading: 18 });
    y += 8;
  }

  const logLines = state.log.slice(-5).flatMap((line) => wrap(line, 42));
  y = panelText(ctx, logLines.slice(-8), px, y, { size: 13.5, color: '#c6d3e4', leading: 17 });
  y = Math.max(y + 6, VIEW_H - 128);
  y = panelText(ctx, [
    'Keys: arrows/WASD move+bump · B brace · F throw ration',
    'E eat · G lantern flare · . wait · 1-4 swap gear · R new seed',
  ], px, y, { size: 13.5, color: '#8fa3bd', leading: 17 });
  panelText(ctx, [
    'Art: original ASCII drawn in code; no external asset pack used.',
    'An original roguelike. Death ends the run.',
  ], px, y + 38, { size: 12.5, color: '#6f8199', leading: 16 });

  const end = outcome(state);
  if (end) {
    ctx.fillStyle = 'rgba(5,8,15,0.88)';
    ctx.fillRect(70, 225, 790, 330);
    ctx.strokeStyle = state.phase === 'won' ? '#7dff9a' : '#ff8a8a';
    ctx.lineWidth = 3;
    ctx.strokeRect(70, 225, 790, 330);
    let ey = 258;
    end.forEach((line, i) => {
      ey = panelText(ctx, wrap(line, 58), 115, ey, {
        size: i === 0 ? 28 : 19, bold: i === 0,
        color: i === 0 ? (state.phase === 'won' ? '#7dff9a' : '#ff8a8a') : '#e8eef7',
        leading: i === 0 ? 36 : 27,
      });
      ey += 4;
    });
    panelText(ctx, [
      `Seed ${state.seed} · nine regions · one quest · one true clue`,
      'Art: original ASCII drawn in code; no external asset pack used.',
      'Press R for a new seed.',
    ], 115, ey + 12, { size: 15, color: '#9fd8ff', leading: 21 });
  }
}
