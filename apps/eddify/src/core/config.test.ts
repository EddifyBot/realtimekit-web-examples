import { describe, expect, it } from 'vitest';
import { parseConfig } from './config';

const builtins = { BASE_URL: '/', MODE: 'development', DEV: true, PROD: false, SSR: false };

describe('parseConfig', () => {
  it('accepts the Vite built-ins alone (SDK default base)', () => {
    expect(parseConfig(builtins)).toEqual({ basePath: '/', rtkBaseURI: undefined });
  });

  it('maps VITE_BASE_URL to rtkBaseURI', () => {
    const env = { ...builtins, VITE_BASE_URL: 'staging.realtime.cloudflare.com' };
    expect(parseConfig(env).rtkBaseURI).toBe('staging.realtime.cloudflare.com');
  });

  it('fails fast on an unknown variable', () => {
    expect(() => parseConfig({ ...builtins, VITE_TYPO: 'x' })).toThrow(/VITE_TYPO/);
  });

  it('rejects an empty VITE_BASE_URL', () => {
    expect(() => parseConfig({ ...builtins, VITE_BASE_URL: '' })).toThrow(/VITE_BASE_URL/);
  });

  it('rejects a missing or mistyped built-in', () => {
    const { MODE: _omit, ...noMode } = builtins;
    expect(() => parseConfig(noMode)).toThrow(/MODE/);
    expect(() => parseConfig({ ...builtins, DEV: 'true' })).toThrow(/DEV/);
  });

  it('is pure: same input, same output, input untouched', () => {
    const env = Object.freeze({ ...builtins, VITE_BASE_URL: 'h' });
    expect(parseConfig(env)).toEqual(parseConfig(env));
  });
});
