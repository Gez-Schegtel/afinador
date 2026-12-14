// SPDX-License-Identifier: GPL-3.0-or-later
import { useState, type SetStateAction } from 'react';
import {
  createCompleteBarRestsCommand,
  createDeleteBarCommand,
  createDeleteNoteOrBeatCommand,
  createInsertBeatCommand,
  createInsertOrAppendBarCommand,
  createInsertTupletGroupCommand,
  createSetBeatDurationCommand,
  createSetNoteTechniqueCommand,
  createShiftStringCommand,
  createUpdateBeatPropsCommand,
  createUpdateMasterBarCommand,
  type CursorPosition,
  type ScoreCommand,
} from '../../../core/tabs/commands';
import { DURATION_OPTIONS, DYNAMICS, TUPLET_OPTIONS } from '../../../core/tabs/editor-shortcuts';
import type {
  DynamicLevel,
  MasterBar,
  ScoreBeat,
  ScoreNote,
  ScoreTrack,
} from '../../../core/tabs/model';
import type { BaseDuration, DotCount, TupletRatio } from '../../../core/tabs/rhythm';
import { EditorStructureControls } from './EditorStructureControls';

interface EditorPaletteProps {
  readonly cursor: CursorPosition;
  readonly activeTrack?: ScoreTrack;
  readonly selectedNoteId?: string;
  readonly stickyDuration: BaseDuration;
  readonly stickyDots: DotCount;
  readonly stickyTuplet: TupletRatio | undefined;
  readonly activeBeat: ScoreBeat | undefined;
  readonly activeNote: ScoreNote | undefined;
  readonly currentMasterBar: MasterBar | undefined;
  readonly masterBarCount: number;
  readonly trackCount: number;
  readonly maxFret: number;
  readonly showInspector: boolean;
  readonly showInstrumentInput: boolean;
  readonly showSplitChordPro: boolean;
  readonly onSetStickyDuration: (d: BaseDuration) => void;
  readonly onSetStickyDots: (d: DotCount) => void;
  readonly onSetStickyTuplet: (t: TupletRatio | undefined) => void;
  readonly onDispatchCommand: (cmd: ScoreCommand, batchExtra?: ScoreCommand[]) => void;
  readonly onSetCursor: (action: SetStateAction<CursorPosition>) => void;
  readonly onOpenChordModal?: () => void;
  readonly onOpenBendModal: () => void;
  readonly onToggleInspector: () => void;
  readonly onToggleInstrumentInput: () => void;
  readonly onToggleSplitChordPro: () => void;
}

export function EditorPalette({
  cursor,
  activeTrack,
  selectedNoteId,
  stickyDuration,
  stickyDots,
  stickyTuplet,
  activeBeat,
  activeNote,
  currentMasterBar,
  masterBarCount,
  trackCount,
  maxFret,
  showInspector,
  showInstrumentInput,
  showSplitChordPro,
  onSetStickyDuration,
  onSetStickyDots,
  onSetStickyTuplet,
  onDispatchCommand,
  onSetCursor,
  onOpenChordModal,
  onOpenBendModal,
  onToggleInspector,
  onToggleInstrumentInput,
  onToggleSplitChordPro,
}: EditorPaletteProps) {
  // Borrador del tempo mientras se escribe: un valor intermedio («», «1», «12») no se acota ni se
  // aplica; el tempo cambia apenas el número es válido y, al salir, se acota a 25–350 (Q8).
  const [bpmDraft, setBpmDraft] = useState<string | null>(null);
  const applyBpm = (bpm: number) =>
    onDispatchCommand(createUpdateMasterBarCommand(cursor.barIndex, { bpm }));

  const activeTupletId = stickyTuplet
    ? `${stickyTuplet.enter}:${stickyTuplet.in}`
    : 'normal';
  const groupRatio: TupletRatio = stickyTuplet ?? { enter: 3, in: 2 };
  const isTripletGroup = !stickyTuplet || (stickyTuplet.enter === 3 && stickyTuplet.in === 2);

  return (
    <aside className="panel-card editor-palette" aria-label="Paleta contextual de edición">
      <strong>Duración activa</strong>
      <div className="preset-chips">
        {DURATION_OPTIONS.map((opt, optIdx) => (
          <button
            key={opt.dur}
            type="button"
            className={`chip-btn ${stickyDuration === opt.dur ? 'is-active' : ''}`}
            title={`${opt.label} (tecla ${optIdx + 1} en partitura)`}
            onClick={() => {
              onSetStickyDuration(opt.dur);
              onDispatchCommand(createSetBeatDurationCommand(cursor, { duration: opt.dur }));
            }}
          >
            {opt.symbol} {opt.shortName}
          </button>
        ))}
        <button
          type="button"
          className={`chip-btn ${stickyDots > 0 ? 'is-active' : ''}`}
          onClick={() => {
            const d: DotCount = stickyDots === 0 ? 1 : stickyDots === 1 ? 2 : 0;
            onSetStickyDots(d);
            onDispatchCommand(createSetBeatDurationCommand(cursor, { dots: d }));
          }}
        >
          Puntillo ({stickyDots})
        </button>
        <button
          type="button"
          className={`chip-btn ${activeBeat?.isRest ? 'is-active' : ''}`}
          onClick={() =>
            onDispatchCommand(
              createSetBeatDurationCommand(cursor, { isRest: !(activeBeat?.isRest ?? false) })
            )
          }
        >
          Silencio (R)
        </button>
        <button
          type="button"
          className={`chip-btn ${stickyTuplet?.enter === 3 && stickyTuplet?.in === 2 ? 'is-active' : ''}`}
          onClick={() => {
            const next = stickyTuplet ? undefined : { enter: 3, in: 2 };
            onSetStickyTuplet(next);
            onDispatchCommand(createSetBeatDurationCommand(cursor, { tuplet: next ?? null }));
          }}
        >
          Tresillo (3)
        </button>
      </div>

      <div className="gym-row-2">
        <label className="gym-field">
          <span>Grupo irregular</span>
          <select
            className="target-select"
            value={activeTupletId}
            onChange={(e) => {
              const found = TUPLET_OPTIONS.find((t) => t.id === e.target.value);
              const nextRatio = found?.ratio ?? undefined;
              onSetStickyTuplet(nextRatio);
              onDispatchCommand(
                createSetBeatDurationCommand(cursor, { tuplet: nextRatio ?? null })
              );
            }}
          >
            {TUPLET_OPTIONS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <div className="gym-field">
          <span>Grupo completo</span>
          <button
            type="button"
            className="chip-btn"
            onClick={() => {
              onSetStickyTuplet(groupRatio);
              onDispatchCommand(createInsertTupletGroupCommand(cursor, stickyDuration, groupRatio));
            }}
          >
            {isTripletGroup ? '+ Tresillo' : `+ Grupo (${groupRatio.enter}:${groupRatio.in})`}
          </button>
        </div>
      </div>

      <strong>Pulsos y Compases</strong>
      <div className="preset-chips">
        <button
          type="button"
          className="chip-btn"
          onClick={() =>
            onDispatchCommand(
              createInsertBeatCommand(cursor, stickyDuration, stickyDots, stickyTuplet)
            )
          }
        >
          + Pulso (Ins)
        </button>
        <button
          type="button"
          className="chip-btn"
          onClick={() => onDispatchCommand(createDeleteNoteOrBeatCommand(cursor, true))}
        >
          Borrar pulso
        </button>
        <button
          type="button"
          className="chip-btn"
          onClick={() =>
            onDispatchCommand(
              createCompleteBarRestsCommand(cursor.trackIndex, cursor.barIndex, cursor.voiceIndex)
            )
          }
        >
          Completar silencios
        </button>
        <button
          type="button"
          className="chip-btn"
          onClick={() => onDispatchCommand(createInsertOrAppendBarCommand(cursor.barIndex))}
        >
          + Compás
        </button>
        <button
          type="button"
          className="chip-btn"
          disabled={masterBarCount <= 1}
          onClick={() => {
            onDispatchCommand(createDeleteBarCommand(cursor.barIndex));
            onSetCursor((c) => ({ ...c, barIndex: Math.max(0, c.barIndex - 1), beatIndex: 0 }));
          }}
        >
          - Compás
        </button>
      </div>

      <strong>Técnicas de Nota</strong>
      <div className="preset-chips">
        <button
          type="button"
          className={`chip-btn ${activeNote?.hammerOrPull ? 'is-active' : ''}`}
          disabled={!activeNote}
          onClick={() =>
            activeNote &&
            onDispatchCommand(
              createSetNoteTechniqueCommand(cursor, {
                hammerOrPull: !activeNote.hammerOrPull,
              })
            )
          }
        >
          H/P
        </button>
        <button
          type="button"
          className={`chip-btn ${activeNote?.slideOut ? 'is-active' : ''}`}
          disabled={!activeNote}
          onClick={() =>
            activeNote &&
            onDispatchCommand(
              createSetNoteTechniqueCommand(cursor, {
                slideOut: activeNote.slideOut ? undefined : 'legato',
              })
            )
          }
        >
          Slide
        </button>
        <button
          type="button"
          className={`chip-btn ${activeNote?.vibrato && activeNote.vibrato !== 'none' ? 'is-active' : ''}`}
          disabled={!activeNote}
          onClick={() =>
            activeNote &&
            onDispatchCommand(
              createSetNoteTechniqueCommand(cursor, {
                vibrato: activeNote.vibrato === 'none' ? 'slight' : 'none',
              })
            )
          }
        >
          Vibrato
        </button>
        <button
          type="button"
          className={`chip-btn ${activeNote?.palmMute ? 'is-active' : ''}`}
          disabled={!activeNote}
          onClick={() =>
            activeNote &&
            onDispatchCommand(
              createSetNoteTechniqueCommand(cursor, { palmMute: !activeNote.palmMute })
            )
          }
        >
          PM
        </button>
        <button
          type="button"
          className={`chip-btn ${activeNote?.letRing ? 'is-active' : ''}`}
          disabled={!activeNote}
          onClick={() =>
            activeNote &&
            onDispatchCommand(
              createSetNoteTechniqueCommand(cursor, { letRing: !activeNote.letRing })
            )
          }
        >
          Let Ring
        </button>
        <button
          type="button"
          className={`chip-btn ${activeNote?.deadNote ? 'is-active' : ''}`}
          disabled={!activeNote}
          onClick={() =>
            activeNote &&
            onDispatchCommand(
              createSetNoteTechniqueCommand(cursor, { deadNote: !activeNote.deadNote })
            )
          }
        >
          Dead (X)
        </button>
        <button
          type="button"
          className={`chip-btn ${activeNote?.ghostNote ? 'is-active' : ''}`}
          disabled={!activeNote}
          onClick={() =>
            activeNote &&
            onDispatchCommand(
              createSetNoteTechniqueCommand(cursor, { ghostNote: !activeNote.ghostNote })
            )
          }
        >
          Ghost
        </button>
        <button
          type="button"
          className={`chip-btn ${activeNote?.harmonic ? 'is-active' : ''}`}
          disabled={!activeNote}
          onClick={() =>
            activeNote &&
            onDispatchCommand(
              createSetNoteTechniqueCommand(cursor, {
                harmonic: activeNote.harmonic ? undefined : 'natural',
              })
            )
          }
        >
          Armónico
        </button>
        <button
          type="button"
          className={`chip-btn ${activeNote?.tieDestination ? 'is-active' : ''}`}
          disabled={!activeNote}
          onClick={() =>
            activeNote &&
            onDispatchCommand(
              createSetNoteTechniqueCommand(cursor, {
                tieDestination: !activeNote.tieDestination,
              })
            )
          }
        >
          Ligadura (L)
        </button>
        <button
          type="button"
          className="chip-btn"
          disabled={!activeNote}
          onClick={() => onDispatchCommand(createShiftStringCommand(cursor, 1, maxFret))}
        >
          Alt+↑ Cuerda
        </button>
        <button
          type="button"
          className="chip-btn"
          disabled={!activeNote}
          onClick={() => onDispatchCommand(createShiftStringCommand(cursor, -1, maxFret))}
        >
          Alt+↓ Cuerda
        </button>
      </div>

      <EditorStructureControls
        cursor={cursor}
        activeTrack={activeTrack}
        activeNote={activeNote}
        selectedNoteId={selectedNoteId}
        currentMasterBar={currentMasterBar}
        maxFret={maxFret}
        onDispatchCommand={onDispatchCommand}
      />

      <strong>Estructura, Acordes y Dinámica</strong>
      <div className="gym-row-2">
        <label className="gym-field">
          <span>BPM compás</span>
          <input
            type="number"
            className="target-select"
            min={25}
            max={350}
            value={bpmDraft ?? currentMasterBar?.tempoChanges[0]?.bpm ?? 100}
            onChange={(e) => {
              const bpm = Number(e.target.value);
              setBpmDraft(e.target.value);
              if (e.target.value !== '' && bpm >= 25 && bpm <= 350) applyBpm(bpm);
            }}
            onBlur={() => {
              const bpm = Number(bpmDraft);
              if (bpmDraft && Number.isFinite(bpm) && (bpm < 25 || bpm > 350)) applyBpm(bpm);
              setBpmDraft(null);
            }}
          />
        </label>
        <label className="gym-field">
          <span>Dinámica</span>
          <select
            className="target-select"
            value={activeBeat?.dynamic ?? 'mf'}
            onChange={(e) =>
              onDispatchCommand(
                createUpdateBeatPropsCommand(cursor, {
                  dynamic: e.target.value as DynamicLevel,
                })
              )
            }
          >
            {DYNAMICS.map((dyn) => (
              <option key={dyn} value={dyn}>
                {dyn}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="editor-chord-field-row">
        <label className="gym-field">
          <span>Acorde pulso</span>
          <input
            type="text"
            className="target-select"
            placeholder="Ej. Amaj7(♯11)"
            value={activeBeat?.chordSymbol ?? ''}
            onChange={(e) =>
              onDispatchCommand(
                createUpdateBeatPropsCommand(cursor, { chordSymbol: e.target.value })
              )
            }
          />
        </label>
        {onOpenChordModal && (
          <button
            type="button"
            className="chip-btn"
            aria-label="Elegir acorde para el pulso"
            onClick={onOpenChordModal}
          >
            Elegir…
          </button>
        )}
      </div>

      <div className="gym-row-2">
        <label className="gym-field">
          <span>Sección</span>
          <input
            type="text"
            className="target-select"
            placeholder="Intro / Riff"
            value={currentMasterBar?.section?.text ?? ''}
            onChange={(e) =>
              onDispatchCommand(
                createUpdateMasterBarCommand(cursor.barIndex, {
                  sectionText: e.target.value || null,
                })
              )
            }
          />
        </label>
        <label className="gym-field">
          <span>Letra bajo pulso</span>
          <input
            type="text"
            className="target-select"
            placeholder="Sílaba…"
            value={activeBeat?.lyrics ?? ''}
            onChange={(e) =>
              onDispatchCommand(createUpdateBeatPropsCommand(cursor, { lyrics: e.target.value }))
            }
          />
        </label>
      </div>

      <div className="tabs-toolbar-actions">
        <button
          type="button"
          className={`chip-btn ${cursor.voiceIndex === 0 ? 'is-active' : ''}`}
          onClick={() => onSetCursor((c) => ({ ...c, voiceIndex: 0, beatIndex: 0 }))}
          title="Voz 1 (Ctrl+1)"
        >
          Voz 1
        </button>
        <button
          type="button"
          className={`chip-btn ${cursor.voiceIndex === 1 ? 'is-active' : ''}`}
          onClick={() => onSetCursor((c) => ({ ...c, voiceIndex: 1, beatIndex: 0 }))}
          title="Voz 2 / Polifonía (Ctrl+2)"
        >
          Voz 2
        </button>
        <button
          type="button"
          className={`chip-btn ${(activeNote?.bendPoints.length ?? 0) > 0 ? 'is-active' : ''}`}
          disabled={!activeNote && !activeBeat}
          onClick={onOpenBendModal}
        >
          Curva Bend / Whammy
        </button>
        <button
          type="button"
          className={`chip-btn ${showInspector ? 'is-active' : ''}`}
          onClick={onToggleInspector}
        >
          Pistas ({trackCount})
        </button>
        <button
          type="button"
          className={`chip-btn ${showInstrumentInput ? 'is-active' : ''}`}
          onClick={onToggleInstrumentInput}
        >
          Diapasón / Teclado
        </button>
        <button
          type="button"
          className={`chip-btn ${showSplitChordPro ? 'is-active' : ''}`}
          onClick={onToggleSplitChordPro}
        >
          Editor ChordPro
        </button>
      </div>
    </aside>
  );
}
