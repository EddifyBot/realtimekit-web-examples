import { z } from 'zod';

// Every env read funnels through here. Strict: an unknown variable fails fast instead of
// being silently ignored. Vite built-ins (BASE_URL, MODE, DEV, PROD, SSR) are declared.
const EnvSchema = z.strictObject({
  BASE_URL: z.string(),
  MODE: z.string(),
  DEV: z.boolean(),
  PROD: z.boolean(),
  SSR: z.boolean(),
  /** RealtimeKit SDK base host (e.g. staging.realtime.cloudflare.com); SDK default when unset. */
  VITE_BASE_URL: z.string().min(1).optional(),
});

export type AppConfig = {
  basePath: string;
  rtkBaseURI: string | undefined;
};

export function parseConfig(env: unknown): AppConfig {
  const result = EnvSchema.safeParse(env);
  if (!result.success) {
    throw new Error(`Invalid app environment:\n${z.prettifyError(result.error)}`);
  }
  return { basePath: result.data.BASE_URL, rtkBaseURI: result.data.VITE_BASE_URL };
}

let cached: AppConfig | undefined;

/** The app's config; the single `import.meta.env` read in the codebase. */
export function getConfig(): AppConfig {
  return (cached ??= parseConfig(import.meta.env));
}
