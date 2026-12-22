// The site's own links ask before leaving an editor with unsaved changes: go() checks the leave guard. Run: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { bundle } from './helpers/bundle.mjs';

const pushed = [];
globalThis.window = { location: { hostname: 'localhost', pathname: '/', search: '', hash: '' }, history: { pushState: (_s, _t, href) => pushed.push(href) }, dispatchEvent: () => {} };
globalThis.PopStateEvent ??= class extends Event {};
const { go, setLeaveGuard } = await bundle('src/invitations/kit.tsx');

test('go() navigates only when the leave guard allows it', () => {
  go('/a');
  let allow = false, asked = 0;
  setLeaveGuard(() => { asked++; return allow; });
  go('/b');
  allow = true;
  go('/c');
  setLeaveGuard(null);
  go('/d');
  assert.deepEqual(pushed, ['/a', '/c', '/d']);
  assert.equal(asked, 2);
});
