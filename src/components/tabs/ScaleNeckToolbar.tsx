// SPDX-License-Identifier: GPL-3.0-or-later
/** Barra del diapasón completo del gimnasio: etiqueta de notas, mástil vertical y zurdo (Spec 015 §2.4). */

export type NeckLabelMode = 'degree' | 'note' | 'interval';

const LABEL_MODE_TITLES: Readonly<Record<NeckLabelMode, string>> = {
  degree: 'Grado',
  note: 'Nota',
  interval: 'Intervalo',
};

export interface ScaleNeckToolbarProps {
  readonly labelMode: NeckLabelMode;
  readonly leftHanded: boolean;
  readonly verticalNeck: boolean;
  readonly onChangeLabelMode: (mode: NeckLabelMode) => void;
  readonly onToggleLeftHanded: (leftHanded: boolean) => void;
  readonly onToggleVerticalNeck: (vertical: boolean) => void;
}

export function ScaleNeckToolbar({
  labelMode,
  leftHanded,
  verticalNeck,
  onChangeLabelMode,
  onToggleLeftHanded,
  onToggleVerticalNeck,
}: ScaleNeckToolbarProps) {
  return (
    <div className="neck-toolbar">
      <div className="neck-label-switch" role="group" aria-label="Etiqueta de notas">
        {(['degree', 'note', 'interval'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            className={labelMode === mode ? 'chip-btn is-active' : 'chip-btn'}
            aria-pressed={labelMode === mode}
            onClick={() => onChangeLabelMode(mode)}
          >
            {LABEL_MODE_TITLES[mode]}
          </button>
        ))}
      </div>
      <div className="neck-view-toggles">
        <button
          type="button"
          className={verticalNeck ? 'chip-btn is-active' : 'chip-btn'}
          aria-pressed={verticalNeck}
          onClick={() => onToggleVerticalNeck(!verticalNeck)}
        >
          Mástil vertical
        </button>
        <button
          type="button"
          className={leftHanded ? 'chip-btn is-active' : 'chip-btn'}
          aria-pressed={leftHanded}
          onClick={() => onToggleLeftHanded(!leftHanded)}
        >
          Zurdo
        </button>
      </div>
    </div>
  );
}
