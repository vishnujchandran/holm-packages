import assert from 'node:assert/strict';
import { test } from 'node:test';
import handler from '../preview/api/main.js';

const origin = 'https://adapter.test';
function session(member, back = '/', loggedIn = Boolean(member)) {
  const auth = {
    isLoggedIn: () => loggedIn,
    getMember: () => member,
    getLoginURL: path => '/auth/login?' + new URLSearchParams({ redirect: path }),
    getAccountURL: path => '/auth/account?' + new URLSearchParams({ redirect: path }),
    getLogoutURL: () => '/auth/logout',
  };
  return handler.fetch(new Request(origin + '/api/me?' + new URLSearchParams({ return: back })), { holm: { auth } });
}
test('guest gets a fresh login destination for the current route, not a profile', async () => {
  const back = '/reports?type=expense#period';
  const response = session(null, back);
  assert.equal(response.headers.get('cache-control'), 'no-store');
  const data = await response.json();
  assert.deepEqual(Object.keys(data).sort(), ['login', 'signedIn']);
  assert.equal(new URL(data.login, origin).searchParams.get('redirect'), back);
});
test('unsafe return paths fall back to the app root', async () => {
  for (const back of ['https://other.test', '//other.test', '/.//other.test', '/auth/logout', '/api/me', '/%2fother.test', '/\\other.test']) {
    const { login } = await session(null, back).json();
    assert.equal(new URL(login, origin).searchParams.get('redirect'), '/');
  }
});
test('member projection keeps the versioned host avatar and drops private fields', async () => {
  const picture = origin + '/_holm/members/demo/avatar?v=1';
  const { picture: result, signedIn, ...rest } = await session({ id: 'demo', name: 'Demo', email: 'private@example.test', picture }).json();
  assert.equal(result, picture);
  assert.equal(signedIn, true);
  assert.deepEqual(Object.keys(rest).sort(), ['account', 'logout']);
  assert.equal((await session({ picture: 'https://other.test/photo' }).json()).picture, null);
  assert.equal(session(null, '/', true).status, 503);
});
