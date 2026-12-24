import { useState } from 'react';

/** What a dialog opened from a table row is about. The target stays while the dialog fades out. */
export function useDialogTarget<T>() {
  const [state, setState] = useState<{ target: T | null; open: boolean }>({ target: null, open: false });
  return {
    ...state,
    show: (target: T) => setState({ target, open: true }),
    close: () => setState((s) => ({ ...s, open: false })),
  };
}
