// SPDX-License-Identifier: GPL-3.0-or-later
import type { SetStateAction } from 'react';
import {
  createCompleteBarRestsCommand,
  type CursorPosition,
  type ScoreCommand,
} from '../../../core/tabs/commands';
import type {
  MasterBar,
  ScoreBar,
  ScoreDocument,
  ScoreNote,
  ScoreTrack,
} from '../../../core/tabs/model';
import { inspectVoiceRhythm } from '../../../core/tabs/rest-completion';
import { formatBeatNotesLabel } from '../../../core/tabs/staff-notation';
import { RhythmTrafficLight } from '../RhythmTrafficLight';

interface EditorCaretGridProps {
  readonly doc: ScoreDocument;
  readonly cursor: CursorPosition;
  readonly activeTrack: ScoreTrack | undefined;
  readonly activeBar: ScoreBar | undefined;
  readonly activeNote: ScoreNote | undefined;
  readonly currentMasterBar: MasterBar | undefined;
  readonly stringCount: number;
  readonly onSetCursor: (action: SetStateAction<CursorPosition>) => void;
  readonly onDispatchCommand: (cmd: ScoreCommand, batchExtra?: ScoreCommand[]) => void;
  readonly onWriteFretAtCursor: (fret: number, customCursor?: CursorPosition) => void;
}

export function EditorCaretGrid({
  doc,
  cursor,
  activeTrack,
  activeBar,
  activeNote,
  currentMasterBar,
  stringCount,
  onSetCursor,
  onDispatchCommand,
  onWriteFretAtCursor,
}: EditorCaretGridProps) {
  return (
    <>
      {activeBar && currentMasterBar && (
        <RhythmTrafficLight
          barIndex={cursor.barIndex}
          bar={activeBar}
          voiceIndex={cursor.voiceIndex}
          timeSignature={currentMasterBar.timeSignature}
          onCompleteWithRests={() =>
            onDispatchCommand(
              createCompleteBarRestsCommand(
                cursor.trackIndex,
                cursor.barIndex,
                cursor.voiceIndex
              )
            )
          }
        />
      )}

      {/* Grilla inmediata de tablatura con Caret (<16ms sin esperar Web Worker) */}
      <section className="panel-card editor-grid-panel" aria-label="Editor rápido de compases">
        <div className="editor-bars-strip">
          {activeTrack?.bars.map((bar, bi) => {
            const mb = doc.masterBars[bi];
            const voice = bar.voices[cursor.voiceIndex] ?? bar.voices[0];
            const status = mb
              ? inspectVoiceRhythm(voice?.beats ?? [], mb.timeSignature).status
              : 'complete';
            return (
              <div
                key={bar.id}
                className={`editor-bar-box status-${status} ${bi === cursor.barIndex ? 'is-current-bar' : ''}`}
              >
                <div className="editor-bar-header">
                  <span>#{bi + 1}</span>
                  <span>
                    {mb ? `${mb.timeSignature.numerator}/${mb.timeSignature.denominator}` : '4/4'}
                  </span>
                </div>

                <div className="editor-beats-row">
                  {(voice?.beats ?? []).map((beat, bei) => {
                    const isUntabbed = !activeTrack.isPercussion && activeTrack.tuning.length === 0;
                    const dotsLabel = beat.dots === 2 ? '..' : beat.dots === 1 ? '.' : '';
                    const tupletLabel = beat.tuplet ? ` [${beat.tuplet.enter}]` : '';
                    return (
                      <div key={beat.id} className="editor-beat-col">
                        <span className="editor-beat-dur">
                          {beat.isRest ? `R/${beat.duration}` : `1/${beat.duration}`}
                          {dotsLabel}
                          {tupletLabel}
                        </span>
                        {Array.from({ length: stringCount }, (_, visualIdx) => {
                          const sIdx = activeTrack.isPercussion || isUntabbed ? 0 : stringCount - 1 - visualIdx;
                          const note = beat.notes.find((n) => n.stringIndex === sIdx);
                          const isCaret =
                            bi === cursor.barIndex &&
                            bei === cursor.beatIndex &&
                            sIdx === cursor.stringIndex;
                          const cellLabel = isUntabbed
                            ? formatBeatNotesLabel(beat, mb?.keySignature.fifths ?? 0, activeTrack)
                            : note
                              ? note.deadNote
                                ? 'X'
                                : activeTrack.isPercussion
                                  ? note.percussionArticulation ?? note.midi
                                  : note.fret
                              : activeTrack.tuning[sIdx] && isCaret
                                ? '·'
                                : '—';
                          return (
                            <button
                              key={sIdx}
                              type="button"
                              className={`editor-cell-btn ${isCaret ? 'is-caret' : ''}`}
                              onClick={() =>
                                onSetCursor({
                                  ...cursor,
                                  barIndex: bi,
                                  beatIndex: bei,
                                  stringIndex: sIdx,
                                })
                              }
                            >
                              {cellLabel}
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Teclado táctil rápido para móvil (<900px) */}
      <section className="panel-card editor-mobile-pad" aria-label="Teclado táctil de trastes">
        <div className="preset-chips">
          {Array.from({ length: 25 }, (_, f) => (
            <button
              key={f}
              type="button"
              className={`chip-btn ${activeNote?.fret === f ? 'is-active' : ''}`}
              onClick={() => onWriteFretAtCursor(f)}
            >
              {f}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
