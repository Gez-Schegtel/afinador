// SPDX-License-Identifier: GPL-3.0-or-later
import { useCallback, useSyncExternalStore } from 'react';

/**
 * Sigue una media query de CSS sin `setState` en efectos. Sin `matchMedia` (Node, pruebas) devuelve
 * `false`, es decir, la vista de escritorio.
 */
export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (callback: () => void) => {
      if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return () => {};
      const mq = window.matchMedia(query);
      if (typeof mq.addEventListener !== 'function') return () => {};
      mq.addEventListener('change', callback);
      return () => mq.removeEventListener('change', callback);
    },
    [query]
  );
  const getSnapshot = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : false;
  return useSyncExternalStore(subscribe, getSnapshot, () => false);
}
