import { describe, expect, it, vi } from 'vitest';
import { createBuildStore } from './builds';

const res = (headers: Record<string, string>, status = 200) => new Response('{}', { status, headers });

describe('createBuildStore', () => {
  it('keeps the build of the last response, failures included, and tells listeners only about changes', () => {
    const store = createBuildStore();
    const listener = vi.fn();
    store.subscribe(listener);
    expect(store.get()).toBeNull();
    store.record(res({ 'X-App-Version': '1.2.0', 'X-App-Commit': 'abc' }));
    store.record(res({ 'X-App-Version': '1.2.0', 'X-App-Commit': 'abc' }));
    expect(listener).toHaveBeenCalledTimes(1);
    store.record(res({ 'X-App-Version': '1.3.0', 'X-App-Commit': 'def' }, 403));
    expect(store.get()).toEqual({ version: '1.3.0', commit: 'def' });
    expect(listener).toHaveBeenCalledTimes(2);
  });
  it('ignores a response without the headers', () => {
    const store = createBuildStore();
    store.record(res({ 'X-App-Version': '1.2.0', 'X-App-Commit': 'abc' }));
    store.record(res({}, 502));
    expect(store.get()).toEqual({ version: '1.2.0', commit: 'abc' });
  });
  it('drops the placeholder commit of a development build', () => {
    const store = createBuildStore();
    store.record(res({ 'X-App-Version': 'dev', 'X-App-Commit': 'unknown' }));
    expect(store.get()).toEqual({ version: 'dev', commit: null });
  });
});
