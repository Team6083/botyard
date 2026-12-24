import { toaster } from '@team6083/ui';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

interface Options<T> {
  /** What the dialog was opened with. */
  current: T;
  /** Reads the latest from the server; rejects when that fails. */
  load: () => Promise<T | undefined>;
  onLoaded: (latest: T) => void;
  /** It does not exist any more. */
  onGone?: () => void;
}

/**
 * The versioned resource a dialog works from: as it was when the dialog opened, until the user loads the latest after
 * a version conflict. A background refresh therefore never slips a newer version under old input.
 */
export function useBase<T>({ current, load, onLoaded, onGone }: Options<T>) {
  const { t } = useTranslation();
  const [base, setBase] = useState(current);
  const [loading, setLoading] = useState(false);
  const run = async () => {
    setLoading(true);
    try {
      const latest = await load();
      if (latest === undefined) {
        onGone?.();
        return;
      }
      setBase(latest);
      onLoaded(latest);
    } catch {
      // The conflict stays on screen, with its button.
      toaster.error({ title: t('loadFailed') });
    } finally {
      setLoading(false);
    }
  };
  return { base, loading, loadLatest: () => void run() };
}
