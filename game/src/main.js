// Entry point: canvas, keyboard turns, seed from the URL (?seed=...), and the
// screenshot scenes (?shot=encounter|gear|return|end) the hand-in is judged by.

import { act, newRun } from './rules.js';
import { VIEW_H, VIEW_W, draw } from './render.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('game');
const status = document.getElementById('status');
const ctx = canvas.getContext('2d');

let seed = params.get('seed') || 'mountain-7';
let state = newRun(seed);
if (params.get('shot')) stageShot(params.get('shot'), state);

function paint() {
  const scale = Math.min(innerWidth / VIEW_W, innerHeight / VIEW_H);
  canvas.width = Math.round(VIEW_W * scale * devicePixelRatio);
  canvas.height = Math.round(VIEW_H * scale * devicePixelRatio);
  canvas.style.width = `${Math.round(VIEW_W * scale)}px`;
  canvas.style.height = `${Math.round(VIEW_H * scale)}px`;
  ctx.setTransform(canvas.width / VIEW_W, 0, 0, canvas.height / VIEW_H, 0, 0);
  draw(ctx, state);
  status.textContent = state.log[state.log.length - 1] ?? '';
}

const MOVES = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
  y: [-1, -1], u: [1, -1], b: [-1, 1], n: [1, 1],
};

addEventListener('keydown', (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  let handled = true;
  if (MOVES[key] && !(key === 'b' && event.shiftKey)) {
    const [dx, dy] = MOVES[key];
    act(state, { type: 'move', dx, dy });
  } else if (key === 'B' || event.key === 'B') act(state, { type: 'brace' });
  else if (key === 'f') act(state, { type: 'throw' });
  else if (key === 'e') act(state, { type: 'eat' });
  else if (key === 'g') act(state, { type: 'flare' });
  else if (key === '.') act(state, { type: 'wait' });
  else if (['1', '2', '3', '4'].includes(key)) act(state, { type: 'swap', index: Number(key) - 1 });
  else if (key === 'r') {
    seed = `mountain-${Math.floor(Math.random() * 100000)}`;
    state = newRun(seed);
    history.replaceState(null, '', `?seed=${seed}`);
  } else handled = false;
  if (handled) {
    event.preventDefault();
    paint();
  }
});

// Brace is capital B (b is the vi-key for down-left); say so where keys are listed.
addEventListener('resize', paint);
paint();
