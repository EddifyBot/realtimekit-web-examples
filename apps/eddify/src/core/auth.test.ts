import { describe, expect, it, vi } from 'vitest';
import { createUrlParamAuth, requestedRole, type BrowserLike } from './auth';

function fakeBrowser(href: string) {
  const browser = {
    location: { href, assign: vi.fn() },
    history: { replaceState: vi.fn() },
  } satisfies BrowserLike;
  return browser;
}

const settled = async (p: Promise<unknown>) => {
  let done = false;
  p.then(() => (done = true));
  await new Promise((r) => setTimeout(r, 0));
  return done;
};

describe('createUrlParamAuth (dev impl)', () => {
  it('consumes ?authToken and strips only it from the address bar', async () => {
    const b = fakeBrowser('https://x.test/?authToken=abc&keep=1#h');
    await expect(createUrlParamAuth(b).getToken('guest')).resolves.toBe('abc');
    expect(b.history.replaceState).toHaveBeenCalledWith(null, '', '/?keep=1#h');
    expect(b.location.assign).not.toHaveBeenCalled();
  });

  it('consumes once: a repeated call reuses the token instead of redirecting', async () => {
    const b = fakeBrowser('https://x.test/?authToken=abc');
    const auth = createUrlParamAuth(b);
    await auth.getToken('guest');
    b.location.href = 'https://x.test/'; // address bar after stripping
    await expect(auth.getToken('guest')).resolves.toBe('abc');
    expect(b.location.assign).not.toHaveBeenCalled();
  });

  it.each([
    ['guest', '/join'],
    ['host', '/join?role=host'],
  ] as const)('no token: %s is redirected to %s and the promise stays pending', async (role, target) => {
    const b = fakeBrowser('https://x.test/');
    const token = createUrlParamAuth(b).getToken(role);
    expect(b.location.assign).toHaveBeenCalledWith(target);
    expect(b.history.replaceState).not.toHaveBeenCalled();
    expect(await settled(token)).toBe(false);
  });

  it('treats an empty ?authToken= as absent', () => {
    const b = fakeBrowser('https://x.test/?authToken=');
    void createUrlParamAuth(b).getToken('guest');
    expect(b.location.assign).toHaveBeenCalledWith('/join');
  });
});

describe('requestedRole', () => {
  it('is host only for ?role=host', () => {
    expect(requestedRole('https://x.test/?role=host')).toBe('host');
    expect(requestedRole('https://x.test/?role=admin')).toBe('guest');
    expect(requestedRole('https://x.test/')).toBe('guest');
  });
});
