// Wedding entourage validation and display, and the debut cotillion list.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { validateDetails } from '../shared/occasions/wedding.ts';
import { debut } from '../shared/occasions/debut.ts';
import { toDraft, checkDraft, previewDetails } from '../src/invitations/forms/wedding-draft.ts';
import { toDebutDraft, checkDebutDraft } from '../src/invitations/forms/debut-draft.ts';

const v = (name) => ({ name, address: name + ' St', mapUrl: '' });
const BASE = { partner1: 'Maria', partner2: 'Juan', eventDate: '2099-02-14', eventTime: '15:30', ceremony: v('San Agustin'), schedule: [] };
const ENT = [{ role: 'Principal sponsors', names: ['Mr. & Mrs. Cruz', 'Dr. Reyes'] }, { role: 'Best man', names: ['Paolo'] }];
const check = (entourage) => validateDetails({ ...BASE, entourage });

test('entourage is kept, empty groups are dropped, and it is omitted when empty', () => {
  assert.deepEqual(check([{ role: 'Principal sponsors', names: ['Mr. & Mrs. Cruz'] }]).details.entourage, [{ role: 'Principal sponsors', names: ['Mr. & Mrs. Cruz'] }]);
  assert.deepEqual(check([{ role: 'Best man', names: [' ', ''] }, ...ENT]).details.entourage, ENT);
  assert.equal('entourage' in check([{ role: '', names: [] }]).details, false);
  assert.deepEqual(validateDetails(BASE).details, BASE);
});

test('entourage limits give clear messages', () => {
  const g = (i) => ({ role: 'R' + i, names: ['A'] });
  assert.match(check(Array.from({ length: 16 }, (_, i) => g(i))).error, /at most 15 groups/);
  assert.equal(check(Array.from({ length: 15 }, (_, i) => g(i))).ok, true);
  assert.match(check([{ role: 'x'.repeat(41), names: ['A'] }]).error, /role is too long/);
  assert.match(check([{ role: '', names: ['A'] }]).error, /role is required/);
  assert.match(check([{ role: 'R', names: Array.from({ length: 41 }, (_, i) => 'N' + i) }]).error, /at most 40 names/);
  assert.equal(check([{ role: 'R', names: Array.from({ length: 40 }, (_, i) => 'N' + i) }]).ok, true);
  assert.match(check([{ role: 'R', names: ['n'.repeat(61)] }]).error, /too long/);
  assert.match(check('x').error, /must be a list/);
});

test('the wedding form round-trips the entourage as one name per line', () => {
  const draft = toDraft({ ...BASE, entourage: ENT });
  assert.equal(draft.entourage[0].names, 'Mr. & Mrs. Cruz\nDr. Reyes');
  assert.deepEqual(toDraft(draft).entourage, draft.entourage);
  assert.deepEqual(checkDraft(draft).details.entourage, ENT);
  assert.deepEqual(previewDetails(draft, toDraft(BASE)).entourage, ENT);
  assert.deepEqual(toDraft(BASE).entourage, []);
});

const NAMES = ['Classic', 'Garden', 'Modern', 'Portrait', 'Editorial', 'Minimal', 'ArtDeco', 'Filipiniana', 'Monogram', 'Blush', 'Starlight', 'Confetti', 'Pastel', 'Golden'];
const outdir = fileURLToPath(new URL('../node_modules/.cache/jlc-tests/entourage', import.meta.url));
await build({
  entryPoints: NAMES.map((n) => fileURLToPath(new URL(`../src/invitations/layouts/${n}.tsx`, import.meta.url))),
  bundle: true, platform: 'node', format: 'esm', jsx: 'automatic', packages: 'external', outdir, outExtension: { '.js': '.mjs' }, logLevel: 'warning',
});
const L = Object.fromEntries(await Promise.all(NAMES.map(async (n) => [n, (await import(pathToFileURL(`${outdir}/${n}.mjs`).href)).default])));
const scheme = { primary: '#8b1e3f', accent: '#c9a66b', background: '#fbf7f2', text: '#2b2b2b' };
const render = (name, details) => renderToStaticMarkup(createElement(L[name], { details, scheme, photos: [], style: {} }));

for (const name of NAMES.slice(0, 9)) {
  test(`${name}: shows the entourage under its heading, and nothing without one`, () => {
    const html = render(name, { ...BASE, entourage: ENT });
    for (const s of ['>Entourage<', 'Principal sponsors', 'Mr. &amp; Mrs. Cruz', 'Dr. Reyes', 'Best man', 'Paolo']) assert.ok(html.includes(s), `${name}: ${s}`);
    assert.doesNotMatch(render(name, BASE), /Entourage|inv-entourage/);
  });
}

const DEBUT = { debutante: 'Sofia', eventDate: '2099-05-01', eventTime: '18:00', venue: v('Ballroom'), schedule: [] };
test('debut: the cotillion is validated, edited and shown like the other traditions', () => {
  const draft = { ...toDebutDraft(DEBUT), cotillion: 'Paolo\n\nMiguel ' };
  assert.deepEqual(checkDebutDraft(draft).details.cotillion, ['Paolo', 'Miguel']);
  assert.equal(toDebutDraft(debut.validateDetails({ ...DEBUT, cotillion: ['Paolo'] }).details).cotillion, 'Paolo');
  assert.equal('cotillion' in checkDebutDraft(toDebutDraft(DEBUT)).details, false);
  assert.match(debut.validateDetails({ ...DEBUT, cotillion: Array.from({ length: 19 }, (_, i) => 'N' + i) }).error, /Cotillion can list at most 18/);
  for (const name of ['Blush', 'Starlight']) {
    const html = render(name, { ...DEBUT, cotillion: ['Paolo', 'Miguel'] });
    assert.ok(html.includes('>Cotillion<') && html.includes('Miguel'), name);
    assert.doesNotMatch(render(name, DEBUT), /Cotillion/);
  }
});
