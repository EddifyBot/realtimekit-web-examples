import type { Plugin } from 'vite';
import fs from 'node:fs';

export type JoinGatewayOptions = {
  /** Path the browser is redirected to (with `?authToken=`). Defaults to the Vite `base`. */
  redirectTo?: string;
};

// Dev-only join gateway plugin: /join[?role=host] mints a RealtimeKit participant token
// for the RTK_* meeting and redirects into the UI at the Vite base (or `redirectTo`).
// Inert unless the RTK_* env vars are set.
export const joinGateway = ({ redirectTo }: JoinGatewayOptions = {}): Plugin => ({
  name: 'dev-join-gateway',
  apply: 'serve',
  configureServer(server) {
    const { RTK_ACCOUNT: account, RTK_APP: app, RTK_MEETING: meeting, RTK_TOKEN_PATH: tokenFile } = process.env;
    if (!account || !app || !meeting || !tokenFile) return;

    const mintParticipant = async (role: 'host' | 'guest'): Promise<string> => {
      const url = `https://api.cloudflare.com/client/v4/accounts/${account}/realtime/kit/${app}/meetings/${meeting}/participants`;
      const name = (role === 'host' ? 'Host-' : 'Guest-') + Math.random().toString(36).slice(2, 6);
      const body = {
        name,
        preset_name: role === 'host' ? 'group_call_host' : 'group_call_participant',
        custom_participant_id: crypto.randomUUID(),
      };
      const resp = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${fs.readFileSync(tokenFile, 'utf8').trim()}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });
      const json: any = await resp.json().catch(() => null);
      if (!json?.success) throw new Error(json?.error?.message ?? 'RealtimeKit error');
      const authToken: string | undefined = json?.data?.token;
      if (!authToken) throw new Error('no authToken in RealtimeKit response');
      return authToken;
    };

    server.middlewares.use('/join', async (req, res) => {
      // Exact match, same semantics as the app's requestedRole(): only ?role=host is a host.
      const role = new URL(req.url ?? '', 'http://gateway.invalid').searchParams.get('role') === 'host' ? 'host' : 'guest';
      try {
        const authToken = await mintParticipant(role);
        res.statusCode = 302;
        res.setHeader('Location', `${redirectTo ?? server.config.base}?authToken=${encodeURIComponent(authToken)}`);
        res.end();
      } catch (err: any) {
        res.statusCode = 502;
        res.end(`join gateway failed: ${err?.message ?? err}`);
      }
    });
  },
});
