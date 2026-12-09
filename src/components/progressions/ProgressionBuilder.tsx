// SPDX-License-Identifier: GPL-3.0-or-later
import { useId, useMemo, useState } from 'react';
import { appKeyEnharmonicNote, simplestKeyTonic, type KeyMode } from '../../core/music/key-finder';
import {
  MAX_CAPO,
  MAX_TRANSPOSE,
  MIN_TRANSPOSE,
  TEMPLATE_IDS,
  TEMPLATE_LABELS,
  degreeButtons,
  modalTemplate,
  modalTemplateEnharmonicNote,
  templateProgression,
  type TemplateId,
} from '../../core/music/progressions';
import { findScale } from '../../core/music/scales';
import { formatPitchName } from '../../core/music/spelling';
import { parseTonic, type ProgressionState } from '../../storage/progression-storage';
import { InfoTip } from '../InfoTip';
import { parseTypedChords, tonicPc, type SoundingProgression, type useProgressionState } from './useProgressionState';

type Actions = ReturnType<typeof useProgressionState>['actions'];

const STORAGE_SCALE_GYM_KEY = 'endurend_scale_gym';
const GYM_TEMPLATE = 'gym';

function readGymMode(): { rootPc: number; scaleId: string } | null {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_SCALE_GYM_KEY) ?? 'null') as {
      rootPc?: unknown;
      scaleId?: unknown;
    } | null;
    if (typeof raw?.rootPc !== 'number' || typeof raw.scaleId !== 'string') return null;
    return { rootPc: raw.rootPc, scaleId: raw.scaleId };
  } catch {
    return null;
  }
}

const modeName = (mode: KeyMode) => (mode === 'major' ? 'mayor' : 'menor');

interface ProgressionBuilderProps {
  readonly state: ProgressionState;
  readonly sounding: SoundingProgression;
  readonly actions: Actions;
  readonly toWritten: (symbol: string) => string;
}

/** Armado de la progresión (Spec 036 §2.2 y §2.4): tonalidad, grados, plantillas y cifrados. */
export function ProgressionBuilder({ state, sounding, actions, toWritten }: ProgressionBuilderProps) {
  const ids = useId();
  const [typed, setTyped] = useState('');
  const [typedError, setTypedError] = useState<string | null>(null);
  const [template, setTemplate] = useState<string>('pop');
  const pc = tonicPc(state);
  const degrees = useMemo(() => degreeButtons(sounding.key, state.size), [sounding.key, state.size]);
  const gym = useMemo(() => {
    const raw = readGymMode();
    const t = raw ? modalTemplate(raw.rootPc, raw.scaleId) : null;
    const scale = raw ? findScale(raw.scaleId) : undefined;
    return t && scale
      ? {
          ...t,
          label: `${formatPitchName(t.root)} ${scale.name}`,
          note: modalTemplateEnharmonicNote(t.root, scale.id, scale.name),
        }
      : null;
  }, []);
  // La tónica guardada (puede ser F♯ de una versión anterior o de la plantilla del Gimnasio).
  const stateTonic = parseTonic(state.tonic)!;
  const keyNote = appKeyEnharmonicNote(stateTonic, state.mode);
  const soundingNote = appKeyEnharmonicNote(sounding.key.tonic, sounding.key.mode);

  const addTyped = () => {
    const { valid, invalid } = parseTypedChords(typed);
    if (valid.length > 0) actions.addWritten(valid.map(toWritten));
    setTyped(invalid.join(' '));
    setTypedError(invalid.length > 0 ? `No reconocí: ${invalid.join(', ')}` : null);
  };

  const applyTemplate = () => {
    if (template === GYM_TEMPLATE) {
      if (gym) actions.replaceAll(gym.key, gym.chips);
      return;
    }
    const t = templateProgression(template as TemplateId, pc);
    actions.replaceAll(t.key, t.chips);
  };

  const soundingLabel = `${formatPitchName(sounding.key.tonic)} ${modeName(sounding.key.mode)}`;

  return (
    <div className="prog-builder">
      <fieldset className="prog-fieldset">
        <legend>Tonalidad</legend>
        <div className="prog-row">
          <label className="prog-field">
            <span>Tónica</span>
            <select
              value={pc}
              onChange={(e) =>
                actions.setKey(formatPitchName(simplestKeyTonic(Number(e.target.value), state.mode)), state.mode)
              }
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i}>
                  {formatPitchName(i === pc ? stateTonic : simplestKeyTonic(i, state.mode))}
                </option>
              ))}
            </select>
          </label>
          <label className="prog-field">
            <span>Modo</span>
            <select
              value={state.mode}
              onChange={(e) => {
                const mode = e.target.value as KeyMode;
                actions.setKey(formatPitchName(simplestKeyTonic(pc, mode)), mode);
              }}
            >
              <option value="major">Mayor</option>
              <option value="minor">Menor</option>
            </select>
          </label>
          <label className="prog-field">
            <span>Transponer</span>
            <select value={state.transpose} onChange={(e) => actions.setTranspose(Number(e.target.value))}>
              {Array.from({ length: MAX_TRANSPOSE - MIN_TRANSPOSE + 1 }, (_, i) => MIN_TRANSPOSE + i).map((t) => (
                <option key={t} value={t}>
                  {t > 0 ? `+${t}` : t === 0 ? '0' : `−${-t}`}
                </option>
              ))}
            </select>
          </label>
          <label className="prog-field">
            <span>Capo</span>
            <select value={state.capo} onChange={(e) => actions.setCapo(Number(e.target.value))}>
              {Array.from({ length: MAX_CAPO + 1 }, (_, i) => (
                <option key={i} value={i}>
                  {i === 0 ? 'Sin capo' : i}
                </option>
              ))}
            </select>
          </label>
        </div>
        {keyNote && (
          <p className="prog-note prog-key-note">
            Tonalidad: {formatPitchName(stateTonic)} {modeName(state.mode)}
            <InfoTip label="Por qué se escribe así" text={keyNote} />
          </p>
        )}
        {state.transpose !== 0 && (
          <p className="prog-note prog-key-note">
            Suena en {soundingLabel}.
            {soundingNote && <InfoTip label={`Por qué ${soundingLabel} se escribe así`} text={soundingNote} />}
          </p>
        )}
      </fieldset>

      <fieldset className="prog-fieldset">
        <legend>Agregar por grados</legend>
        <div className="prog-size" role="group" aria-label="Tipo de acorde">
          {([3, 4] as const).map((size) => (
            <button
              key={size}
              type="button"
              className={`chip-btn ${state.size === size ? 'is-active' : ''}`}
              aria-pressed={state.size === size}
              onClick={() => actions.setSize(size)}
            >
              {size === 3 ? 'Tríadas' : 'Séptimas'}
            </button>
          ))}
        </div>
        <div className="prog-degrees">
          {degrees.map((d) => (
            <button
              key={`${d.roman}-${d.symbol}`}
              type="button"
              className="prog-degree-btn"
              aria-label={`Agregar ${d.symbol} (${d.roman})`}
              onClick={() => actions.addWritten([toWritten(d.symbol)])}
            >
              <span className="prog-degree-roman">{d.roman}</span>
              <span className="prog-degree-symbol">{d.symbol}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset className="prog-fieldset">
        <legend>Plantillas y cifrados</legend>
        <div className="prog-row">
          <label className="prog-field prog-field-grow">
            <span>Plantilla</span>
            <select value={template} onChange={(e) => setTemplate(e.target.value)}>
              {TEMPLATE_IDS.map((id) => (
                <option key={id} value={id}>
                  {TEMPLATE_LABELS[id]}
                </option>
              ))}
              {gym && <option value={GYM_TEMPLATE}>Modo del Gimnasio ({gym.label})</option>}
            </select>
          </label>
          {template === GYM_TEMPLATE && gym?.note && (
            <InfoTip label={`Por qué ${gym.label} se escribe así`} text={gym.note} />
          )}
          <button type="button" className="chip-btn prog-inline-btn" onClick={applyTemplate}>
            Usar plantilla
          </button>
        </div>
        <form
          className="prog-row"
          onSubmit={(e) => {
            e.preventDefault();
            addTyped();
          }}
        >
          <label className="prog-field prog-field-grow" htmlFor={`${ids}-typed`}>
            <span>Escribí los acordes</span>
            <input
              id={`${ids}-typed`}
              type="text"
              value={typed}
              placeholder="C G Am F"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={typedError ? true : undefined}
              aria-describedby={typedError ? `${ids}-typed-error` : undefined}
              onChange={(e) => {
                setTyped(e.target.value);
                setTypedError(null);
              }}
            />
          </label>
          <button type="submit" className="chip-btn prog-inline-btn">
            Agregar
          </button>
        </form>
        {typedError && (
          <p id={`${ids}-typed-error`} className="prog-error" role="status">
            {typedError}
          </p>
        )}
      </fieldset>
    </div>
  );
}
