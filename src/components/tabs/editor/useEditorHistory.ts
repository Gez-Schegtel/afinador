// SPDX-License-Identifier: GPL-3.0-or-later
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import type { ScoreCommand } from '../../../core/tabs/commands';
import { CommandHistory } from '../../../core/tabs/history';
import type { ScoreDocument } from '../../../core/tabs/model';

interface UseEditorHistoryOptions {
  readonly doc: ScoreDocument;
  readonly docRef: RefObject<ScoreDocument>;
  readonly onReplaceDocument: (nextDoc: ScoreDocument) => void;
  readonly scheduleAutosave: (doc: ScoreDocument) => void;
  readonly setAutosaveStatus: (status: 'saved' | 'saving' | 'cow') => void;
  readonly setStatusMsg: (msg: string | null) => void;
}

export function useEditorHistory({
  doc,
  docRef,
  onReplaceDocument,
  scheduleAutosave,
  setAutosaveStatus,
  setStatusMsg,
}: UseEditorHistoryOptions) {
  const historyRef = useRef(new CommandHistory());
  const [historyMeta, setHistoryMeta] = useState({
    lastDocId: doc.id,
    canUndo: false,
    canRedo: false,
  });

  const prevOriginRef = useRef(doc.id);
  useEffect(() => {
    if (doc.id !== prevOriginRef.current && doc.origin.sourceId !== prevOriginRef.current) {
      historyRef.current.clear();
    }
    prevOriginRef.current = doc.id;
  }, [doc.id, doc.origin.sourceId]);

  const syncHistoryMeta = useCallback((nextDocId: string) => {
    setHistoryMeta({
      lastDocId: nextDocId,
      canUndo: historyRef.current.canUndo(),
      canRedo: historyRef.current.canRedo(),
    });
  }, []);

  const clearHistoryForDoc = useCallback(
    (docId: string) => {
      historyRef.current.clear();
      syncHistoryMeta(docId);
    },
    [syncHistoryMeta]
  );

  const dispatchCommand = useCallback(
    (cmd: ScoreCommand, batchExtra?: ScoreCommand[]) => {
      let baseDoc = docRef.current;
      let cowNotice = false;
      if (baseDoc.origin.kind === 'factory' || baseDoc.origin.kind === 'catalog') {
        baseDoc = {
          ...baseDoc,
          id: `studio-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          origin: {
            kind: 'studio',
            sourceId: baseDoc.id,
            sourceName: baseDoc.title,
            importedAt: new Date().toISOString(),
          },
        };
        cowNotice = true;
      }

      const nextDoc =
        batchExtra && batchExtra.length > 0
          ? historyRef.current.dispatchBatch(baseDoc, cmd.label, [cmd, ...batchExtra])
          : historyRef.current.dispatch(baseDoc, cmd);

      docRef.current = nextDoc;
      syncHistoryMeta(nextDoc.id);
      onReplaceDocument(nextDoc);
      scheduleAutosave(nextDoc);
      if (cowNotice) {
        setAutosaveStatus('cow');
        setStatusMsg('Copia editable creada en «Mis Tabs / Estudio» sin alterar el original.');
      }
      return nextDoc;
    },
    [docRef, onReplaceDocument, scheduleAutosave, setAutosaveStatus, setStatusMsg, syncHistoryMeta]
  );

  const handleUndo = useCallback(() => {
    const { doc: undoneDoc } = historyRef.current.undo(docRef.current);
    docRef.current = undoneDoc;
    syncHistoryMeta(undoneDoc.id);
    onReplaceDocument(undoneDoc);
    scheduleAutosave(undoneDoc);
  }, [docRef, onReplaceDocument, scheduleAutosave, syncHistoryMeta]);

  const handleRedo = useCallback(() => {
    const { doc: redoneDoc } = historyRef.current.redo(docRef.current);
    docRef.current = redoneDoc;
    syncHistoryMeta(redoneDoc.id);
    onReplaceDocument(redoneDoc);
    scheduleAutosave(redoneDoc);
  }, [docRef, onReplaceDocument, scheduleAutosave, syncHistoryMeta]);

  const isSameHistorySession =
    doc.id === historyMeta.lastDocId || doc.origin.sourceId === historyMeta.lastDocId;

  return {
    canUndo: isSameHistorySession && historyMeta.canUndo,
    canRedo: isSameHistorySession && historyMeta.canRedo,
    clearHistoryForDoc,
    dispatchCommand,
    handleUndo,
    handleRedo,
  };
}
