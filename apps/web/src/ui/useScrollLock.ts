import { useEffect } from 'preact/hooks';

let lockCount = 0;
let savedOverflow = '';

/**
 * Reference-counted body scroll lock so nested modals/viewer
 * never allow background page scrolling until all popups close.
 */
export function useScrollLock(active = true): void {
  useEffect(() => {
    if (!active) return;
    if (lockCount === 0) {
      savedOverflow = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    lockCount++;
    return () => {
      lockCount = Math.max(0, lockCount - 1);
      if (lockCount === 0) {
        document.body.style.overflow = savedOverflow;
      }
    };
  }, [active]);
}
