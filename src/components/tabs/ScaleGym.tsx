// SPDX-License-Identifier: GPL-3.0-or-later
import { useState } from 'react';
import type { ScoreDocument } from '../../core/tabs/model';
import type { ChordDictionaryParams, ScaleGymParams } from '../../navigation/routes';
import type { NeckLabelMode } from './ScaleNeckMap';
import { ScaleGymControls } from './gym/ScaleGymControls';
import { ScaleGymPreview } from './gym/ScaleGymPreview';
import { togglePosition } from './gym/scale-gym-selection';
import { useScaleGymState } from './gym/useScaleGymState';

export interface ScaleGymProps {
  onPracticeDocument: (doc: ScoreDocument) => void;
  onSaveDocument: (doc: ScoreDocument) => Promise<void>;
  onEditDocument?: (doc: ScoreDocument) => void;
  onOpenInDictionary?: (params: ChordDictionaryParams) => void;
  /** Tónica y escala pedidas por la ruta (Spec 035 §2.3). */
  routeParams?: ScaleGymParams;
}

/** Consola procedimental del Gimnasio de Escalas, Modos y Arpegios (Specs 010, 015 y 016). */
export function ScaleGym({
  onPracticeDocument,
  onSaveDocument,
  onEditDocument,
  onOpenInDictionary,
  routeParams,
}: ScaleGymProps) {
  const gym = useScaleGymState(routeParams);
  // El aviso de Spec 029 §2.2 vale solo mientras siga elegida la misma posición de la misma escala.
  const noticeKeyFor = (pos: number) =>
    [gym.system, gym.scaleDef.id, gym.rootPitch, gym.tuningDef.id, gym.state.neckFrets, pos].join('|');
  const [rootNotice, setRootNotice] = useState<{ key: string; text: string } | null>(null);

  const handleSelectPosition = (nextPos: number, origin?: { exact: boolean }) => {
    gym.setState((prev) => ({ ...prev, position: nextPos }));
    setRootNotice(
      origin?.exact === false
        ? {
            key: noticeKeyFor(nextPos),
            text: `Ninguna posición empieza en esta nota; se eligió la Posición ${nextPos}, que la incluye.`,
          }
        : null
    );
  };

  const handleTogglePosition = (target: number) =>
    gym.setState((prev) => ({ ...prev, ...togglePosition(prev, target, gym.positions.length) }));

  const handleSave = async () => {
    const doc = gym.buildCurrentDoc();
    await onSaveDocument(doc);
    gym.setStatusMsg(`«${doc.title}» guardado en Mi Biblioteca.`);
  };

  return (
    <div className="gym-layout">
      <ScaleGymControls
        state={gym.state}
        setState={gym.setState}
        tuningDef={gym.tuningDef}
        scaleDef={gym.scaleDef}
        system={gym.system}
        sweepStringOptions={gym.sweepStringOptions}
        sweepStrings={gym.sweepStrings}
        sweepChordLabels={gym.sweepChordLabels}
        positions={gym.positions}
        position={gym.position}
        scope={gym.scope}
        canJoin={gym.canJoin}
        selected={gym.selected}
        joins={gym.joins}
        join={gym.join}
        relatives={gym.relatives}
        usesRelatives={gym.usesRelatives}
        relativeChords={gym.relativeChords}
        usesPattern={gym.usesPattern}
        progressionChords={gym.progressionChords}
        statusMsg={gym.statusMsg}
        onPractice={() => onPracticeDocument(gym.buildCurrentDoc())}
        onSave={handleSave}
        onEdit={onEditDocument ? () => onEditDocument(gym.buildCurrentDoc()) : undefined}
      />

      <ScaleGymPreview
        scaleDef={gym.scaleDef}
        rootPitch={gym.rootPitch}
        spelledNotes={gym.spelledNotes}
        tuningDef={gym.tuningDef}
        maxFret={gym.maxFret}
        positions={gym.positions}
        position={gym.position}
        chordPcs={gym.chordPcs}
        harmonyMode={gym.state.harmonyMode}
        labelMode={gym.state.labelMode}
        leftHanded={gym.leftHanded}
        verticalNeck={gym.state.verticalNeck}
        highlightNotes={gym.diagonalNotes}
        selection={
          gym.selectionSummary === undefined
            ? undefined
            : {
                positions: gym.selected,
                summary: gym.selectionSummary,
                onToggle: gym.scope === 'several' ? handleTogglePosition : undefined,
              }
        }
        relatives={gym.usesRelatives ? gym.relatives : null}
        length={gym.length}
        bpm={gym.state.bpm}
        neckNotice={rootNotice?.key === noticeKeyFor(gym.position) ? rootNotice.text : null}
        onChangeHarmonyMode={(harmonyMode) =>
          gym.setState((prev) => ({ ...prev, harmonyMode }))
        }
        onSelectRelativeScale={(scaleId, category, rootPc) =>
          gym.setState((prev) => ({
            ...prev,
            scaleId,
            category: category ?? prev.category,
            rootPc,
          }))
        }
        onOpenInDictionary={onOpenInDictionary}
        onSelectPosition={handleSelectPosition}
        onChangeLabelMode={(labelMode: NeckLabelMode) =>
          gym.setState((prev) => ({ ...prev, labelMode }))
        }
        onToggleLeftHanded={gym.handleToggleLeftHanded}
        onToggleVerticalNeck={(verticalNeck) =>
          gym.setState((prev) => ({ ...prev, verticalNeck }))
        }
      />
    </div>
  );
}
