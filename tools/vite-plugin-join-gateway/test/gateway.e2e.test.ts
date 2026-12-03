// E2E: a real Vite dev server with the gateway plugin, RealtimeKit's REST API faked by
// intercepting only api.cloudflare.com fetches inside this process.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createServer, type ViteDevServer } from 'vite';
import { joinGateway, type JoinGatewayOptions } from '../src/index';

const API = 'https://api.cloudflare.com/client/v4/accounts/acc-1/realtime/kit/app-1/meetings/mtg-1/participants';
const RTK_VARS = ['RTK_ACCOUNT', 'RTK_APP', 'RTK_MEETING', 'RTK_TOKEN_PATH'] as const;
const realFetch = globalThis.fetch;

type ApiCall = { url: string; init: RequestInit; body: Record<string, string> };
let apiCalls: ApiCall[];
let apiReply: () => Response;
let tmp: string;
let savedEnv: Record<string, string | undefined>;
let server: ViteDevServer | undefined;

function okReply(): Response {
  return Response.json({ success: true, data: { token: `tok-${apiCalls.length}` } });
}

beforeEach(() => {
  savedEnv = Object.fromEntries(RTK_VARS.map((k) => [k, process.env[k]]));
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'join-gw-'));
  const tokenFile = path.join(tmp, 'api-token');
  fs.writeFileSync(tokenFile, 'fake-api-secret\n');
  Object.assign(process.env, {
    RTK_ACCOUNT: 'acc-1',
    RTK_APP: 'app-1',
    RTK_MEETING: 'mtg-1',
    RTK_TOKEN_PATH: tokenFile,
  });
  apiCalls = [];
  apiReply = okReply;
  vi.stubGlobal('fetch', async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    if (!url.startsWith('https://api.cloudflare.com/')) return realFetch(input, init);
    apiCalls.push({ url, init, body: JSON.parse(String(init.body)) });
    return apiReply();
  });
});

afterEach(async () => {
  await server?.close();
  server = undefined;
  vi.unstubAllGlobals();
  for (const k of RTK_VARS) {
    if (savedEnv[k] === undefined) delete process.env[k];
    else process.env[k] = savedEnv[k];
  }
  fs.rmSync(tmp, { recursive: true, force: true });
});

async function start(base = '/', options?: JoinGatewayOptions): Promise<string> {
  server = await createServer({
    configFile: false,
    root: tmp,
    base,
    logLevel: 'silent',
    server: { port: 0, host: '127.0.0.1' },
    plugins: [joinGateway(options)],
  });
  await server.listen();
  const { port } = server.httpServer!.address() as AddressInfo;
  return `http://127.0.0.1:${port}`;
}

const get = (url: string) => realFetch(url, { redirect: 'manual' });

describe('join gateway', () => {
  it('guest: mints a participant with the guest preset and redirects to the Vite base', async () => {
    const origin = await start();
    const res = await get(`${origin}/join`);

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/?authToken=tok-1');
    expect(apiCalls).toHaveLength(1);
    const [call] = apiCalls;
    expect(call.url).toBe(API);
    expect(call.init.method).toBe('POST');
    expect(call.init.headers).toEqual({
      Authorization: 'Bearer fake-api-secret',
      'Content-Type': 'application/json',
    });
    expect(call.body.preset_name).toBe('group_call_participant');
    expect(call.body.name).toMatch(/^Guest-[0-9a-z]{1,4}$/);
    expect(call.body.custom_participant_id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('host: ?role=host uses the host preset', async () => {
    const origin = await start();
    const res = await get(`${origin}/join?role=host`);

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/?authToken=tok-1');
    expect(apiCalls[0].body.preset_name).toBe('group_call_host');
    expect(apiCalls[0].body.name).toMatch(/^Host-[0-9a-z]{1,4}$/);
  });

  it.each(['?role=hostess', '?role=hosts', '?xrole=host', '?role=guest&note=role=host'])(
    'role is matched exactly: %s is a guest',
    async (query) => {
      const origin = await start();
      const res = await get(`${origin}/join${query}`);

      expect(res.status).toBe(302);
      expect(apiCalls[0].body.preset_name).toBe('group_call_participant');
      expect(apiCalls[0].body.name).toMatch(/^Guest-[0-9a-z]{1,4}$/);
    },
  );

  it('URI-encodes the token in the Location', async () => {
    apiReply = () => Response.json({ success: true, data: { token: 'a+b/c=&d' } });
    const origin = await start();
    const res = await get(`${origin}/join`);

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/?authToken=a%2Bb%2Fc%3D%26d');
  });

  it('mints a fresh participant per request', async () => {
    const origin = await start();
    const a = await get(`${origin}/join`);
    const b = await get(`${origin}/join`);

    expect(a.headers.get('location')).not.toBe(b.headers.get('location'));
    expect(apiCalls[0].body.custom_participant_id).not.toBe(apiCalls[1].body.custom_participant_id);
  });

  it('legacy-path parity: under the example base the Location is unchanged from the original', async () => {
    const origin = await start('/default-meeting-ui/');
    const res = await get(`${origin}/join?role=host`);

    expect(res.status).toBe(302);
    expect(res.headers.get('location')).toBe('/default-meeting-ui/?authToken=tok-1');
  });

  it('redirectTo overrides the Vite base', async () => {
    const origin = await start('/', { redirectTo: '/meet/' });
    const res = await get(`${origin}/join`);

    expect(res.headers.get('location')).toBe('/meet/?authToken=tok-1');
  });

  it.each([
    ['API error message', () => Response.json({ success: false, error: { message: 'boom' } }), 'boom'],
    ['API failure without message', () => Response.json({ success: false }), 'RealtimeKit error'],
    ['non-JSON body', () => new Response('<html>bad gateway</html>', { status: 500 }), 'RealtimeKit error'],
    ['success without token', () => Response.json({ success: true, data: {} }), 'no authToken in RealtimeKit response'],
  ])('%s -> 502', async (_label, reply, message) => {
    apiReply = reply;
    const origin = await start();
    const res = await get(`${origin}/join`);

    expect(res.status).toBe(502);
    expect(await res.text()).toBe(`join gateway failed: ${message}`);
  });

  it.each(RTK_VARS)('no-op when %s is unset', async (missing) => {
    delete process.env[missing];
    const origin = await start();
    const res = await get(`${origin}/join`);

    expect(res.status).not.toBe(302);
    expect(res.status).not.toBe(502);
    expect(apiCalls).toHaveLength(0);
  });

  it('is serve-only (never part of a build)', () => {
    expect(joinGateway().apply).toBe('serve');
  });
});
