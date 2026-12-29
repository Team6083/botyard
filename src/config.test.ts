import { ConfigError } from '@team6083/ui';
import { describe, expect, it } from 'vitest';
import { parseConfig, withBase } from './config';

const valid = {
  apis: { partNumbers: { baseUrl: 'https://part-numbers.example.org' } },
  oidc: { authority: 'https://sso.example.org/realms/example', clientId: 'botyard-web' },
};

describe('parseConfig', () => {
  it('accepts valid config and defaults scope', () => {
    const c = parseConfig(valid);
    expect(c.oidc.scope).toBe('openid profile email');
    expect(c.apis.partNumbers.baseUrl).toBe('https://part-numbers.example.org');
  });
  it('takes an optional organization name, trimmed, never empty', () => {
    expect(parseConfig(valid).orgName).toBeUndefined();
    expect(parseConfig({ ...valid, orgName: '  Example Robotics Club ' }).orgName).toBe('Example Robotics Club');
    expect(() => parseConfig({ ...valid, orgName: '  ' })).toThrow(ConfigError);
  });
  it('requires apis.partNumbers', () => {
    expect(() => parseConfig({ ...valid, apis: {} })).toThrow(ConfigError);
    expect(() => parseConfig({ oidc: valid.oidc })).toThrow(ConfigError);
  });
  it('accepts work-orders, which may be left out', () => {
    const workOrders = { baseUrl: 'https://work-orders.example.org' };
    expect(parseConfig({ ...valid, apis: { ...valid.apis, workOrders } }).apis.workOrders).toEqual(workOrders);
    expect(parseConfig(valid).apis.workOrders).toBeUndefined();
  });
  it('accepts only known backends under apis', () => {
    expect(() => parseConfig({ ...valid, apis: { ...valid.apis, hub: { baseUrl: 'https://hub.example.org' } } })).toThrow(ConfigError);
    expect(() => parseConfig({ ...valid, apiBaseUrl: 'https://api.example.org' })).toThrow(ConfigError);
  });
  it('accepts http for local development but only an origin', () => {
    expect(parseConfig({ ...valid, apis: { partNumbers: { baseUrl: 'http://localhost:8081' } } }).apis.partNumbers.baseUrl).toBe('http://localhost:8081');
    for (const baseUrl of ['nope', 'https://part-numbers.example.org/api/v1', 'https://part-numbers.example.org/?a=1', 'https://u:p@part-numbers.example.org', 'ftp://part-numbers.example.org']) {
      expect(() => parseConfig({ ...valid, apis: { partNumbers: { baseUrl } } }), baseUrl).toThrow(ConfigError);
    }
  });
  it('rejects bad shapes', () => {
    expect(() => parseConfig({})).toThrow(ConfigError);
    expect(() => parseConfig({ ...valid, oidc: { authority: valid.oidc.authority, clientId: '' } })).toThrow(ConfigError);
  });
});

describe('withBase', () => {
  it('joins paths onto the base path', () => {
    expect(withBase('/auth/callback', '/')).toBe('/auth/callback');
    expect(withBase('/auth/callback', '/sub/')).toBe('/sub/auth/callback');
    expect(withBase('x', '/sub')).toBe('/sub/x');
  });
});

describe('parseConfig scope rules', () => {
  it('rejects offline_access and unknown keys', () => {
    expect(() => parseConfig({ ...valid, oidc: { ...valid.oidc, scope: 'openid offline_access' } })).toThrow(ConfigError);
    expect(() => parseConfig({ ...valid, typo: true })).toThrow(ConfigError);
  });
});
