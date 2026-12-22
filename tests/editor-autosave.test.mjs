// The editor's autosave scheduler: rapid changes merge, one request at a time, queued changes follow, failures retry.
import test from 'node:test';
import assert from 'node:assert/strict';
import { changedFields, createSaver } from '../src/invitations/editor/useAutosave.ts';

// Manual timers: run() fires whatever is due
function fakeTimers() {
  const due = new Map();
  let id = 0;
  return {
    timers: { set: (fn, ms) => { due.set(++id, { fn, ms }); return id; }, clear: (i) => due.delete(i) },
    pending: () => [...due.values()].map((d) => d.ms),
    run: () => { const all = [...due.values()]; due.clear(); for (const d of all) d.fn(); },
  };
}
const tick = () => new Promise((r) => setImmediate(r));

test('rapid changes merge into one save after the delay', async () => {
  const t = fakeTimers();
  const sent = [];
  const s = createSaver(async (c) => { sent.push(c); return 'ok'; }, { delayMs: 800, timers: t.timers });
  s.change({ details: 1 });
  s.change({ style: 'a' });
  s.change({ details: 2 });
  assert.deepEqual(sent, []);
  assert.deepEqual(t.pending(), [800]);
  t.run();
  await tick();
  assert.deepEqual(sent, [{ details: 2, style: 'a' }]);
});

test('never sends while a save is in flight; queued changes go after it, merged', async () => {
  const t = fakeTimers();
  const sent = [];
  let finish;
  const s = createSaver((c) => { sent.push(c); return new Promise((r) => { finish = r; }); }, { delayMs: 800, timers: t.timers });
  s.change({ photos: ['a'] });
  t.run();
  assert.equal(sent.length, 1);
  s.change({ details: 1 });
  t.run(); // due while the first is in flight
  s.change({ photos: ['a', 'b'] });
  t.run();
  assert.equal(sent.length, 1);
  finish('ok');
  await tick();
  assert.deepEqual(sent[1], { details: 1, photos: ['a', 'b'] });
  assert.equal(sent.length, 2);
});

test('a failed save keeps its changes and retries with back-off', async () => {
  const t = fakeTimers();
  const sent = [];
  const states = [];
  let answer = 'retry';
  const s = createSaver(async (c) => { sent.push(c); return answer; }, { delayMs: 800, timers: t.timers, onState: (x) => states.push(x) });
  s.change({ details: 1 });
  t.run();
  await tick();
  assert.equal(states.at(-1), 'error');
  assert.deepEqual(t.pending(), [1600]);
  s.change({ style: 'b' });
  t.run();
  await tick();
  assert.deepEqual(sent[1], { details: 1, style: 'b' });
  assert.deepEqual(t.pending(), [3200]);
  answer = 'ok';
  t.run();
  await tick();
  assert.equal(states.at(-1), 'saved');
  assert.deepEqual(t.pending(), []);
});

test('flush waits for the in-flight and queued saves, and reports a failure', async () => {
  const t = fakeTimers();
  const sent = [];
  let finish;
  let answer = 'ok';
  const s = createSaver((c) => { sent.push(c); return answer === 'hold' ? new Promise((r) => { finish = r; }) : Promise.resolve(answer); }, { delayMs: 800, timers: t.timers });
  answer = 'hold';
  s.change({ a: 1 });
  t.run();
  answer = 'ok';
  s.change({ b: 2 });
  const done = s.flush();
  finish('ok');
  assert.equal(await done, true);
  assert.deepEqual(sent, [{ a: 1 }, { b: 2 }]);
  assert.deepEqual(t.pending(), []);
  answer = 'fail';
  s.change({ c: 3 });
  assert.equal(await s.flush(), false);
  assert.equal(await s.flush(), false); // tries again, still refused
  assert.deepEqual(sent.slice(2), [{ c: 3 }, { c: 3 }]);
  assert.equal(await createSaver(async () => 'ok', { delayMs: 800, timers: t.timers }).flush(), true); // nothing to save
});

test('changedFields returns only the keys whose value changed', () => {
  const photos = ['x'];
  assert.deepEqual(changedFields({ photos, details: { a: 1 }, style: { f: 1 } }, { photos, details: { a: 1 }, style: { f: 2 }, logo: 'k' }), { style: { f: 2 }, logo: 'k' });
  assert.deepEqual(changedFields({ details: { a: 1 } }, { details: undefined }), { details: undefined });
});
