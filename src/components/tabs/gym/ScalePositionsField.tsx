// SPDX-License-Identifier: GPL-3.0-or-later
/** Qué posiciones entran en el ejercicio y cómo se unen (Spec 049 §2.1 y §2.2). */
import {
  formatPositionLabel,
  formatStartRoot,
  type ScalePosition,
} from '../../../core/tabs/scale-fingering';
import {
  POSITION_JOIN_LABELS,
  type PositionJoin,
  type TonalCenter,
} from '../../../core/tabs/scale-multi-position';
import { POSITION_SCOPE_LABELS, type PositionScope } from './scale-gym-selection';

interface ScalePositionsFieldProps {
  readonly positions: readonly ScalePosition[];
  readonly stringCount: number;
  readonly scope: PositionScope;
  /** Hay más de una posición para elegir y la digitación admite unirlas. */
  readonly canJoin: boolean;
  readonly position: number;
  /** Posiciones que entran en el ejercicio. */
  readonly selected: readonly number[];
  readonly join: PositionJoin;
  readonly joins: readonly PositionJoin[];
  readonly relatives: readonly [TonalCenter, TonalCenter] | null;
  readonly onChangeScope: (scope: PositionScope) => void;
  readonly onChangePosition: (position: number) => void;
  readonly onTogglePosition: (position: number) => void;
  readonly onChangeJoin: (join: PositionJoin) => void;
}

export function ScalePositionsField({
  positions,
  stringCount,
  scope,
  canJoin,
  position,
  selected,
  join,
  joins,
  relatives,
  onChangeScope,
  onChangePosition,
  onTogglePosition,
  onChangeJoin,
}: ScalePositionsFieldProps) {
  // El nombre completo no entra en el selector ni en celular ni en la columna de 380 px de
  // escritorio: la forma CAGED queda en la leyenda del diapasón (Spec 029 §2.4, auditoría U3).
  const positionOptionText = (pos: ScalePosition) =>
    pos.shapeName
      ? formatPositionLabel(
          pos.index,
          pos.minFret,
          pos.maxFret,
          undefined,
          pos.startRoot ? formatStartRoot(pos.startRoot, stringCount) : undefined
        )
      : pos.label;

  const joinHelp: Readonly<Record<PositionJoin, string>> = {
    chained: 'Sube por una posición y baja por la siguiente, sin cortar; después vuelve.',
    'one-by-one': 'Toca el patrón melódico completo en cada posición, en orden.',
    relatives: relatives
      ? `Las mismas notas, con otro descanso: una posición termina en ${relatives[0].label} y la siguiente en ${relatives[1].label}.`
      : '',
    diagonal: 'Cambia de posición en cada cuerda, de una punta a la otra del mástil, y vuelve.',
  };

  return (
    <div className="gym-positions">
      {canJoin && (
        <div className="gym-field">
          <span id="gym-scope-label">Posiciones</span>
          <div className="gym-scope" role="group" aria-labelledby="gym-scope-label">
            {(Object.keys(POSITION_SCOPE_LABELS) as PositionScope[]).map((option) => (
              <button
                key={option}
                type="button"
                className={option === scope ? 'chip-btn is-active' : 'chip-btn'}
                aria-pressed={option === scope}
                onClick={() => onChangeScope(option)}
              >
                {POSITION_SCOPE_LABELS[option]}
              </button>
            ))}
          </div>
        </div>
      )}

      {scope === 'one' && (
        <>
          <label className="gym-field">
            <span>Posición</span>
            <select
              className="target-select gym-position-select"
              value={position}
              onChange={(e) => onChangePosition(Number(e.target.value))}
            >
              {positions.map((pos) => (
                <option key={pos.index} value={pos.index}>
                  {positionOptionText(pos)}
                </option>
              ))}
            </select>
          </label>
          {positions.some((p) => p.startRoot) && (
            <p className="tuning-changes gym-hint">
              También podés tocar una tónica del mástil para empezar desde ahí.
            </p>
          )}
        </>
      )}

      {scope === 'several' && (
        <>
          <div className="gym-position-toggles" role="group" aria-label="Posiciones elegidas">
            {positions.map((pos) => {
              const isOn = selected.includes(pos.index);
              return (
                <button
                  key={pos.index}
                  type="button"
                  className={isOn ? 'chip-btn is-active' : 'chip-btn'}
                  aria-pressed={isOn}
                  aria-label={`Posición ${pos.index}, trastes ${pos.minFret} a ${pos.maxFret}`}
                  onClick={() => onTogglePosition(pos.index)}
                >
                  {pos.index}
                </button>
              );
            })}
          </div>
          <p className="tuning-changes gym-hint">
            {selected.length > 1
              ? 'También podés marcarlas y desmarcarlas tocando el mástil.'
              : 'Marcá otra posición, acá o en el mástil, para unirlas.'}
          </p>
        </>
      )}

      {selected.length > 1 && (
        <>
          <label className="gym-field">
            <span>Cómo unirlas</span>
            <select
              className="target-select"
              value={join}
              onChange={(e) => onChangeJoin(e.target.value as PositionJoin)}
            >
              {joins.map((option) => (
                <option key={option} value={option}>
                  {POSITION_JOIN_LABELS[option]}
                </option>
              ))}
            </select>
          </label>
          <p className="tuning-changes gym-hint">{joinHelp[join]}</p>
        </>
      )}
    </div>
  );
}
