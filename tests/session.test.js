import test from 'node:test';
import assert from 'node:assert/strict';
import { login, sessionFetch, restore, logout } from '../src/session.js';

test('parallel expiry, retry boundaries, offline recovery and logout', async t => {
  globalThis.window = new EventTarget();
  const user = { id: 'one', role: 'technician' };
  let rotations = 0;
  let effects = 0;
  let retries = 0;
  const expired = () => new Response(null, { status: 401, headers: { 'X-Access-Expired': '1' } });
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    if (url.endsWith('/refresh') || url.endsWith('/login')) {
      if (url.endsWith('/refresh')) rotations++;
      await new Promise(resolve => setTimeout(resolve, 10));
      return Response.json({ data: { user, token: 'access-' + rotations, sessionId: 'one',
        idleUntil: new Date(Date.now() + 1800000), expiresAt: new Date(Date.now() + 604800000),
        serverTime: new Date(), accessSeconds: 900 } });
    }
    if (url.endsWith('/logout')) return Response.json({ data: {} });
    if (url === 'denied') return new Response(null, { status: 403 });
    if (url === 'offline') throw new TypeError('Network failure');
    if (url === 'always-expired') { retries++; return expired(); }
    if (init.headers.Authorization === 'Bearer access-0') return expired();
    if (init.method === 'POST') effects++;
    return Response.json({ data: {} });
  });
  await login('test', '');
  await Promise.all([sessionFetch('payment', { method: 'POST' }),
    ...Array.from({ length: 15 }, () => sessionFetch('list'))]);
  assert.equal(effects, 1);
  assert.equal(rotations, 1);
  assert.equal((await sessionFetch('denied')).status, 403);
  await assert.rejects(sessionFetch('offline', { method: 'POST' }), /Network failure/);
  assert.equal((await sessionFetch('list')).status, 200);
  assert.equal(rotations, 1);
  assert.equal((await sessionFetch('always-expired')).status, 401);
  assert.equal(retries, 2);
  await assert.rejects(restore(), /locked/);
  await login('test', '', user.id);
  await logout();
  await assert.rejects(sessionFetch('list'), /sign in/);
});
