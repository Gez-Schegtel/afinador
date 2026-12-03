// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Hook de autoguardado con debounce (1,5 s) y volcado inmediato ante `visibilitychange`,
 * `pagehide`, desmontaje o recarga de PWA (Specs 013 y 023 §2.3).
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import type { ScoreDocument } from '../../../core/tabs/model';
import { registerBeforeReloadFlush, setActivityBusy } from '../../../shell/activity';

export type AutosaveStatus = 'saved' | 'saving' | 'cow';

interface UseEditorAutosaveOptions {
  readonly onAutosaveDocument: (doc: ScoreDocument) => Promise<void>;
  readonly onError?: (message: string) => void;
}

const AUTOSAVE_ACTIVITY_KEY = 'score-editor';
const AUTOSAVE_DEBOUNCE_MS = 1500;

export function useEditorAutosave({
  onAutosaveDocument,
  onError,
}: UseEditorAutosaveOptions) {
  const [autosaveStatus, setAutosaveStatus] = useState<AutosaveStatus>('saved');

  const mountedRef = useRef(true);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingDocRef = useRef<ScoreDocument | null>(null);
  const inFlightRef = useRef<Promise<void> | null>(null);
  const onAutosaveRef = useRef(onAutosaveDocument);
  const onErrorRef = useRef(onError);

  useEffect(() => {
    onAutosaveRef.current = onAutosaveDocument;
    onErrorRef.current = onError;
  }, [onAutosaveDocument, onError]);

  const flushAutosave = useCallback(async () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (inFlightRef.current) {
      await inFlightRef.current;
    }

    while (pendingDocRef.current) {
      const nextDoc = pendingDocRef.current;
      pendingDocRef.current = null;
      const task = onAutosaveRef
        .current(nextDoc)
        .then(() => {
          if (!pendingDocRef.current) {
            setActivityBusy(AUTOSAVE_ACTIVITY_KEY, false, 'unsaved');
            if (mountedRef.current) {
              setAutosaveStatus('saved');
            }
          }
        })
        .catch((err) => {
          setActivityBusy(AUTOSAVE_ACTIVITY_KEY, false, 'unsaved');
          if (mountedRef.current) {
            onErrorRef.current?.(
              err instanceof Error ? err.message : 'No se pudieron guardar los cambios.'
            );
          }
        });
      inFlightRef.current = task;
      await task;
      if (inFlightRef.current === task) {
        inFlightRef.current = null;
      }
    }
  }, []);

  const scheduleAutosave = useCallback(
    (updatedDoc: ScoreDocument) => {
      pendingDocRef.current = updatedDoc;
      setActivityBusy(AUTOSAVE_ACTIVITY_KEY, true, 'unsaved');
      setAutosaveStatus('saving');
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        void flushAutosave();
      }, AUTOSAVE_DEBOUNCE_MS);
    },
    [flushAutosave]
  );

  useEffect(() => {
    mountedRef.current = true;
    const unregisterFlush = registerBeforeReloadFlush(AUTOSAVE_ACTIVITY_KEY, flushAutosave);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        void flushAutosave();
      }
    };
    const handlePageHide = () => {
      void flushAutosave();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', handlePageHide);

    return () => {
      mountedRef.current = false;
      unregisterFlush();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', handlePageHide);
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      if (pendingDocRef.current) {
        void flushAutosave();
      } else {
        setActivityBusy(AUTOSAVE_ACTIVITY_KEY, false, 'unsaved');
      }
    };
  }, [flushAutosave]);

  return {
    autosaveStatus,
    setAutosaveStatus,
    scheduleAutosave,
    flushAutosave,
  };
}
