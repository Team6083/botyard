import { useSyncExternalStore } from 'react';

/** The build of a backend, as its last response reported it. For display only. */
export interface BackendBuild {
  version: string | null;
  commit: string | null;
}

export interface BuildStore {
  /** Reads X-App-Version and X-App-Commit; a response without them (such as a proxy's error page) changes nothing. */
  record: (res: Response) => void;
  get: () => BackendBuild | null;
  subscribe: (listener: () => void) => () => void;
}

export function createBuildStore(): BuildStore {
  let build: BackendBuild | null = null;
  const listeners = new Set<() => void>();
  return {
    record: (res) => {
      const version = res.headers.get('X-App-Version');
      const reported = res.headers.get('X-App-Commit');
      // The backend's placeholder for a build that does not know its commit.
      const commit = reported === 'unknown' ? null : reported;
      if (!version && !commit) return;
      if (build?.version === version && build.commit === commit) return;
      build = { version, commit };
      listeners.forEach((l) => l());
    },
    get: () => build,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const partNumbersBuild = createBuildStore();
export const workOrdersBuild = createBuildStore();

/** The build of a backend; null until it has answered a request. */
export function useBackendBuild(store: BuildStore): BackendBuild | null {
  return useSyncExternalStore(store.subscribe, store.get);
}
