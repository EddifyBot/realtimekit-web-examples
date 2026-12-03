export type Role = 'host' | 'guest';

export interface Auth {
  /** Resolves with a RealtimeKit participant authToken for `role`. */
  getToken(role: Role): Promise<string>;
}

/** The subset of `window` the dev impl touches (injectable for tests). */
export type BrowserLike = {
  location: { href: string; assign(url: string): void };
  history: { replaceState(data: unknown, unused: string, url?: string): void };
};

/** Role the visitor asked for via `?role=host`; anything else is a guest. */
export function requestedRole(href: string): Role {
  return new URL(href).searchParams.get('role') === 'host' ? 'host' : 'guest';
}

/**
 * Dev impl: the join gateway redirects here with `?authToken=`. The token is consumed once
 * and stripped from the address bar; with no token the browser is sent to the gateway
 * (`/join` or `/join?role=host`) and the returned promise never settles (page unloads).
 */
export function createUrlParamAuth(browser: BrowserLike): Auth {
  let pending: Promise<string> | undefined;
  return {
    getToken(role) {
      return (pending ??= consume(browser, role));
    },
  };
}

function consume(browser: BrowserLike, role: Role): Promise<string> {
  const url = new URL(browser.location.href);
  const token = url.searchParams.get('authToken');
  if (token) {
    url.searchParams.delete('authToken');
    browser.history.replaceState(null, '', url.pathname + url.search + url.hash);
    return Promise.resolve(token);
  }
  browser.location.assign(role === 'host' ? '/join?role=host' : '/join');
  return new Promise<string>(() => {});
}
