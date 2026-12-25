import { useRef, useState, type RefObject } from 'react';
import { flushSync } from 'react-dom';

/** Where the choice to dock the assembly tree beside the lines is kept, for this browser. */
export const ASSEMBLY_SIDEBAR_KEY = 'botyard.assemblySidebar';

/** Pinned unless this browser says otherwise. */
function storedPinned(): boolean {
  try {
    return window.localStorage.getItem(ASSEMBLY_SIDEBAR_KEY) !== 'unpinned';
  } catch {
    return true;
  }
}

/** Whether the assembly tree is docked (from `lg` up), and the two buttons that change it, each taking the focus after the other. */
export function useSidebarPin() {
  const [pinned, setPinned] = useState(storedPinned);
  const openerRef = useRef<HTMLButtonElement>(null);
  const unpinRef = useRef<HTMLButtonElement>(null);
  const change = (next: boolean, focus: RefObject<HTMLButtonElement | null>) => {
    // The other button can only take the focus once it shows.
    flushSync(() => setPinned(next));
    focus.current?.focus();
    try {
      window.localStorage.setItem(ASSEMBLY_SIDEBAR_KEY, next ? 'pinned' : 'unpinned');
    } catch {
      /* no storage: the choice lasts until the page is left */
    }
  };
  return { pinned, openerRef, unpinRef, pin: () => change(true, unpinRef), unpin: () => change(false, openerRef) };
}
