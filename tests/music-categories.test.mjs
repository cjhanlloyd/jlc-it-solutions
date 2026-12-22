// Music categories and each design's default track, on the real-SQL harness.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { makeD1, makeR2 } from './helpers/d1.mjs';
import { bundle } from './helpers/bundle.mjs';

const { onRequest: musicFn } = await bundle('functions/api/admin/music/[[path]].ts');
const { onRequest: designsFn } = await bundle('functions/api/admin/designs/[[path]].ts');
const { onRequest: publicFn } = await bundle('functions/api/invitations/[[path]].ts');
const { signAdminToken } = await bundle('server/crypto.ts');

const SECRET = 'jwt-secret';
let db, r2;
beforeEach(() => {
  db = makeD1();
  r2 = makeR2();
  db.exec.prepare("INSERT INTO admins (email, fullName, role, status, verified, createdAt) VALUES ('adm@jlc.test', 'adm', 'Administrator', 'Active', 1, 't')").run();
  db.exec.prepare("INSERT INTO admins (email, fullName, role, status, verified, createdAt) VALUES ('ed@jlc.test', 'ed', 'Editor', 'Active', 1, 't')").run();
  db.exec.prepare("INSERT INTO products_designs (id, slug, name, layout_key, price_centavos, color_schemes, product_type, packages, active) VALUES (7, 'rose', 'Rose', 'classic', 99900, '[]', 'wedding_invitation', '[]', 1)").run();
});

const call = async (fn, path, body, as = 'adm') => {
  const headers = as ? { Authorization: 'Bearer ' + await signAdminToken(`${as}@jlc.test`, SECRET) } : {};
  return fn({ request: new Request('https://shop.test' + path, { method: body ? 'POST' : 'GET', body: body && JSON.stringify(body), headers }),
    env: { DB: db, PHOTOS: r2, JWT_SECRET: SECRET }, waitUntil() {} });
};
const mp3 = `data:audio/mpeg;base64,${Buffer.from([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0]).toString('base64')}`;
const create = async (patch = {}) => {
  const res = await call(musicFn, '/api/admin/music', { action: 'create', title: 'Waltz', credit: 'A', file: mp3, ...patch });
  assert.equal(res.status, 200, await res.clone().text());
  return (await res.json()).id;
};
const publicTracks = async () => (await (await call(publicFn, '/api/invitations/music', undefined, null)).json()).tracks;
const publicDesign = async () => (await (await call(publicFn, '/api/invitations/designs', undefined, null)).json()).designs.find((d) => d.slug === 'rose');
const setDefault = (trackId, as) => call(designsFn, '/api/admin/designs', { action: 'music', id: 7, trackId }, as);

test('tracks carry a category: general by default, one of four, kept when an update leaves it out', async () => {
  const a = await create();
  const b = await create({ category: 'wedding' });
  assert.equal((await call(musicFn, '/api/admin/music', { action: 'create', title: 'x', credit: '', file: mp3, category: 'jazz' })).status, 400);
  assert.deepEqual((await publicTracks()).map((t) => [t.id, t.category]), [[a, 'general'], [b, 'wedding']]);
  assert.equal((await call(musicFn, '/api/admin/music', { action: 'update', id: b, title: 'W', credit: '', active: true })).status, 200);
  assert.equal((await call(musicFn, '/api/admin/music', { action: 'update', id: a, title: 'G', credit: '', active: true, category: 'debut' })).status, 200);
  assert.equal((await call(musicFn, '/api/admin/music', { action: 'update', id: a, title: 'G', credit: '', active: true, category: 'nope' })).status, 400);
  const admin = (await (await call(musicFn, '/api/admin/music')).json()).tracks;
  assert.deepEqual(admin.map((t) => [t.id, t.category]), [[a, 'debut'], [b, 'wedding']]);
});

test('a design default track is set and cleared by admins, shown to customers only while the track is active', async () => {
  const id = await create({ category: 'wedding' });
  assert.equal((await publicDesign()).defaultMusic, null);
  assert.equal((await setDefault(id, 'ed')).status, 403);
  assert.equal((await setDefault(999)).status, 400);
  assert.equal((await setDefault(id)).status, 200);
  assert.equal((await publicDesign()).defaultMusic, id);
  const one = await (await call(designsFn, '/api/admin/designs/7')).json();
  assert.equal(one.design?.defaultMusic ?? one.defaultMusic, id);
  await call(musicFn, '/api/admin/music', { action: 'update', id, title: 'W', credit: '', active: false });
  assert.equal((await publicDesign()).defaultMusic, null);
  assert.equal((await setDefault(null)).status, 200);
  assert.equal(db.exec.prepare('SELECT default_music FROM products_designs WHERE id = 7').get().default_music, null);
});

test("the picker lists the invitation's occasion first, then General, leaving empty groups out", async () => {
  const { trackGroups } = await bundle('src/invitations/studio/PremiumExtras.tsx');
  const t = (id, category) => ({ id, title: String(id), credit: '', url: '', category });
  const groups = trackGroups([t(1, 'wedding'), t(2, 'general'), t(3, 'debut'), t(4, 'debut'), t(5)], 'debut');
  assert.deepEqual(groups.map(([c, l]) => [c, l.map((x) => x.id)]), [['debut', [3, 4]], ['general', [2, 5]], ['wedding', [1]]]);
});
