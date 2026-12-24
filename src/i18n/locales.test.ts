import { describe, expect, it } from 'vitest';
import { resources } from './index';

function entries(obj: unknown, prefix = ''): [string, string][] {
  if (obj === null || typeof obj !== 'object') return [[prefix, String(obj)]];
  return Object.entries(obj).flatMap(([k, v]) => entries(v, prefix ? `${prefix}.${k}` : k));
}

/** zh-TW has a single plural form, so en's `_one`/`_other` variants count as the base key. */
const keys = (obj: unknown) => [...new Set(entries(obj).map(([k]) => k.replace(/_(one|other)$/, '')))].sort();

describe('locales', () => {
  it('have identical keys in en and zh-TW', () => {
    expect(keys(resources['zh-TW'])).toEqual(keys(resources.en));
  });
  it('have no empty strings', () => {
    expect(entries(resources).filter(([, v]) => v.trim() === '')).toEqual([]);
  });
});
