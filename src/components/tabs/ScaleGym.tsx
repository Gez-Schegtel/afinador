// SPDX-License-Identifier: GPL-3.0-or-later
import type { ScoreDocument } from '../../core/tabs/model';
import type { ChordDictionaryParams } from '../../navigation/routes';
import type { NeckLabelMode } from './ScaleNeckMap';
import { ScaleGymControls } from './gym/ScaleGymControls';
import { ScaleGymPreview } from './gym/ScaleGymPreview';
import { useScaleGymState } from './gym/useScaleGymState';

export interface ScaleGymProps {
  onPracticeDocument: (doc: ScoreDocument) => void;
  onSaveDocument: (doc: ScoreDocument) => Promise<void>;
  onEditDocument?: (doc: ScoreDocument) => void;
  onOpenInDictionary?: (params: ChordDictionaryParams) => void;
}

/** Consola procedimental del Gimnasio de Escalas, Modos y Arpegios (Specs 010, 015 y 016). */
export function ScaleGym({
  onPracticeDocument,
  onSaveDocument,
  onEditDocument,
  onOpenInDictionary,
}: ScaleGymProps) {
  const gym = useScaleGymState();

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
        isNeckTour={gym.isNeckTour}
        canDiagonal={gym.canDiagonal}
        useDiagonal={gym.useDiagonal}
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
        highlightNotes={gym.useDiagonal ? gym.diagonalSequence : undefined}
        highlightSummary={gym.highlightSummary}
        tourNoteCount={gym.tourNoteCount}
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
        onSelectPosition={(nextPos) => gym.setState((prev) => ({ ...prev, position: nextPos }))}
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
