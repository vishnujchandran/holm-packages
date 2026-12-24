import assert from 'node:assert/strict';
import { test } from 'node:test';
import handler from '../preview/api/main.js';

function get(path, signedIn, method = 'GET') {
  return handler.fetch(new Request('https://budget.test' + path, { method }), { holm: {
    auth: {
      isLoggedIn: () => signedIn,
      getMember: () => signedIn ? { id: 'synthetic' } : null,
      getLoginURL: back => '/auth/login?' + new URLSearchParams({ redirect: back }),
    },
    private: { read: name => name, readJSON: () => ({}) },
  } });
}
test('Start budgeting takes a guest through hosted login to the file picker', () => {
  const response = get('/api/start', false);
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), '/auth/login?redirect=%2Ffiles');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(get('/api/start', true).headers.get('location'), '/files');
  assert.equal(get('/api/start', false, 'POST').status, 405);
});
test('home is public for guests and redirects returning members to Files without rendering a welcome page', async () => {
  for (const path of ['/', '/index.html']) {
    for (const method of ['GET', 'HEAD']) {
      const guest = get(path, false, method);
      assert.equal(guest.status, 200);
      assert.equal(await guest.text(), method === 'HEAD' ? '' : 'welcome.html');
      const member = get(path, true, method);
      assert.equal(member.status, 303);
      assert.equal(member.headers.get('location'), '/files');
      assert.equal(await member.text(), '');
      for (const response of [guest, member]) {
        assert.equal(response.headers.get('cache-control'), 'no-store');
        assert.equal(response.headers.get('vary'), 'Cookie');
      }
    }
  }
});

test('signed-in workspace HTML already has working account actions before the session refresh', async () => {
  const response = handler.fetch(new Request('https://budget.test/files'), { holm: {
    auth: {
      isLoggedIn: () => true, getMember: () => ({ id: 'member' }),
      getAccountURL: back => '/auth/account?app=test&return=' + encodeURIComponent(back),
      getLogoutURL: () => '/auth/logout?app=test',
    },
    private: { read: () => '<a href="{{account-url}}">Account</a><button data-logout-url="{{logout-url}}">Sign out</button>', readJSON: () => ({}) },
  } });
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(await response.text(), '<a href="/auth/account?app=test&amp;return=%2Ffiles">Account</a><button data-logout-url="/auth/logout?app=test">Sign out</button>');
});

test('a direct budget navigation only serves the workspace shell to a member', async () => {
  assert.equal(await get('/budget', false).text(), 'welcome.html');
  const response = get('/budget', true);
  assert.equal(await response.text(), 'workspace.html');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('vary'), 'Cookie');
});
