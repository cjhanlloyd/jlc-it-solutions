// Page motion kit: reveal plan, and motion.css animates only transform/opacity, only when motion is allowed.
// Run: node --test tests/motion.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bundle } from './helpers/bundle.mjs';

const { revealPlan } = await bundle('src/invitations/motion.ts');
const css = readFileSync(new URL('../src/invitations/motion.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

// Top-level blocks as { head, body }; nested blocks stay inside body.
function blocks(text) {
  const out = []; let depth = 0, start = 0, head = '';
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') { if (depth++ === 0) { head = text.slice(start, i).trim(); start = i + 1; } }
    else if (text[i] === '}' && --depth === 0) { out.push({ head, body: text.slice(start, i) }); start = i + 1; }
  }
  return out;
}
const top = blocks(css);
const NO_PREF = '@media (prefers-reduced-motion: no-preference)';

test('revealPlan shows everything at once for reduced motion or no observer, else only what is in view', () => {
  const s = [{ n: 1 }, { n: 2 }, { n: 3 }];
  assert.deepEqual(revealPlan(s, { reducedMotion: true, hasObserver: true }), [true, true, true]);
  assert.deepEqual(revealPlan(s, { reducedMotion: false, hasObserver: false }), [true, true, true]);
  assert.deepEqual(revealPlan(s, { reducedMotion: false, hasObserver: true }), [false, false, false]);
  assert.deepEqual(revealPlan(s, { reducedMotion: false, hasObserver: true }, (x) => x.n === 1), [true, false, false]);
});

test('every keyframe animates only transform and opacity', () => {
  const frames = top.flatMap((b) => b.head === NO_PREF ? blocks(b.body) : [b]).filter((b) => b.head.startsWith('@keyframes'));
  assert.ok(frames.length >= 5, `${frames.length} keyframes`);
  for (const f of frames) for (const step of blocks(f.body)) {
    for (const decl of step.body.split(';').map((d) => d.trim()).filter(Boolean)) {
      assert.match(decl.split(':')[0].trim(), /^(transform|opacity)$/, `${f.head}: ${decl}`);
    }
  }
});

test('animations, hidden reveal states and the transitions that move sections sit inside the no-preference media query', () => {
  for (const b of top) {
    if (b.head === NO_PREF || b.head.startsWith('@media print')) continue;
    assert.ok(!/animation|transition|opacity\s*:\s*0|translate/.test(b.body), `outside no-preference: ${b.head}`);
  }
  const inside = top.filter((b) => b.head === NO_PREF).map((b) => b.body).join('');
  for (const cls of ['bl', 'fp', 'st', 'gl', 'dc', 'cf', 'nl', 'ny']) assert.ok(inside.includes(`.inv.${cls}::after`), `ambient for .${cls}`);
  for (const cls of ['cl', 'mn', 'md', 'ed', 'pt', 'mg', 'gd', 'ps', 'ln', 'sp']) assert.ok(!css.includes(`.inv.${cls}::after`), `no ambient for .${cls}`);
});

test('ambient layers never take taps and printing shows everything', () => {
  assert.match(css, /pointer-events:\s*none/);
  assert.ok(top.some((b) => b.head.startsWith('@media print') && /opacity:\s*1/.test(b.body)));
});
