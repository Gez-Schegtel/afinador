// SPDX-License-Identifier: GPL-3.0-or-later
/** Paneles opcionales de Práctica (Specs 012 y 014): instrumento en vivo, ChordPro y cejilla, exportación,
 * PDF, Beat-Mapper y revisiones. */

import type { Dispatch, SetStateAction } from 'react';
import type { ChordProDocument } from '../../core/music/chordpro';
import type { ActiveBeatSnapshot, PracticePreferences } from '../../audio/tab-audio-engine';
import type { BeatSyncMap } from '../../core/tabs/beat-sync';
import type { ScoreDocument, ScoreTrack } from '../../core/tabs/model';
import type { ScoreRevisionRecord } from '../../storage/tabs-db';
import { BeatMapperView } from './BeatMapperView';
import { ChordProView } from './ChordProView';
import { DiffViewer } from './DiffViewer';
import { ExportScorePanel } from './ExportScorePanel';
import { LiveFretboard } from './LiveFretboard';
import { PdfExportDialog } from './PdfExportDialog';
import { VirtualKeyboard } from './VirtualKeyboard';

export interface PracticeSidePanelsProps {
  readonly doc: ScoreDocument;
  readonly activeTrackIndex: number;
  readonly beatSyncMap: BeatSyncMap | null;
  readonly revisions: readonly ScoreRevisionRecord[];
  readonly onSaveBeatSyncMap: ((map: BeatSyncMap) => Promise<void>) | undefined;
  readonly onSaveRevision: ((label: string, snapshot: ScoreDocument) => Promise<void>) | undefined;
  readonly onDeleteRevision: ((revId: string) => Promise<void>) | undefined;
  readonly onRestoreRevision: ((snapshot: ScoreDocument, label: string) => void) | undefined;
  readonly prefs: PracticePreferences;
  readonly setPrefs: Dispatch<SetStateAction<PracticePreferences>>;
  readonly isPlaying: boolean;
  readonly setStatusMsg: Dispatch<SetStateAction<string | null>>;
  readonly showLiveInstrument: boolean;
  readonly showChordPro: boolean;
  readonly showBeatMapper: boolean;
  readonly showDiffViewer: boolean;
  readonly setShowDiffViewer: Dispatch<SetStateAction<boolean>>;
  readonly showExportPanel: boolean;
  readonly setShowExportPanel: Dispatch<SetStateAction<boolean>>;
  readonly showPdfDialog: boolean;
  readonly setShowPdfDialog: Dispatch<SetStateAction<boolean>>;
  readonly activeBeatDisplay: ActiveBeatSnapshot;
  readonly activeTrack: ScoreTrack | undefined;
  readonly togglePlayback: () => void;
  readonly jumpToBar: (barIdx: number) => void;
  readonly chordProDoc: ChordProDocument;
  readonly handleBeatMapperSynthControl: ({ playing, tick, speedRatio, synthVol, }: { playing: boolean; tick: number; speedRatio: number; synthVol: number }) => void;
}

export function PracticeSidePanels({
  doc,
  activeTrackIndex,
  beatSyncMap,
  revisions,
  onSaveBeatSyncMap,
  onSaveRevision,
  onDeleteRevision,
  onRestoreRevision,
  prefs,
  setPrefs,
  isPlaying,
  setStatusMsg,
  showLiveInstrument,
  showChordPro,
  showBeatMapper,
  showDiffViewer,
  setShowDiffViewer,
  showExportPanel,
  setShowExportPanel,
  showPdfDialog,
  setShowPdfDialog,
  activeBeatDisplay,
  activeTrack,
  togglePlayback,
  jumpToBar,
  chordProDoc,
  handleBeatMapperSynthControl,
}: PracticeSidePanelsProps) {
  return (
    <>
      {/* INSTRUMENTO EN VIVO (DIAPASÓN / TECLADO, OCULTO EN PERCUSIÓN) */}
      {showLiveInstrument && activeTrack && !activeTrack.isPercussion && (
        activeTrack.family === 'keyboard' || activeTrack.tuning.length === 0 ? (
          <VirtualKeyboard
            activeMidis={activeBeatDisplay.midis}
            leftHanded={prefs.leftHanded}
          />
        ) : (
          <LiveFretboard
            tuning={activeTrack.tuning}
            capo={activeTrack.capo}
            leftHanded={prefs.leftHanded}
            activeNotes={activeBeatDisplay.fretNotes}
            scaleContext={doc.scaleContext}
          />
        )
      )}

      {/* VISTA CHORDPRO Y CEJILLA MATEMÁTICA (CAPO 0–12) */}
      {showChordPro && (
        <ChordProView
          chordProDoc={chordProDoc}
          tuning={activeTrack?.tuning ?? []}
          leftHanded={prefs.leftHanded}
          onChangeLeftHanded={(left) =>
            setPrefs((p) => ({ ...p, leftHanded: left }))
          }
        />
      )}

      {/* PANEL BEAT-MAPPER, REVISIONES A/B Y EXPORTACIÓN OFFLINE (SPEC 014) */}
      {showExportPanel && (
        <ExportScorePanel
          doc={doc}
          activeTrackIndex={activeTrackIndex}
          defaultStaveProfile={prefs.staveProfile}
          onClose={() => setShowExportPanel(false)}
        />
      )}
      {showPdfDialog && (
        <PdfExportDialog doc={doc} activeTrackIndex={activeTrackIndex} defaultStaveProfile={prefs.staveProfile} onClose={() => setShowPdfDialog(false)} />
      )}

      {showBeatMapper && (
        <BeatMapperView
          doc={doc}
          initialSyncMap={beatSyncMap}
          onSaveSyncMap={onSaveBeatSyncMap ?? (async () => {})}
          onSynthControl={handleBeatMapperSynthControl}
        />
      )}

      {showDiffViewer && (
        <DiffViewer
          currentDoc={doc}
          revisions={revisions}
          onSaveSnapshot={async (label) => {
            await onSaveRevision?.(label, doc);
            setStatusMsg(`Instantánea «${label}» guardada.`);
          }}
          onDeleteRevision={async (revId) => {
            await onDeleteRevision?.(revId);
          }}
          onRestoreRevision={(snapshot, label) => {
            onRestoreRevision?.(snapshot, label);
            setStatusMsg(`Revisión «${label}» restaurada.`);
          }}
          onAuditionBar={(barIdx) => {
            jumpToBar(barIdx);
            if (!isPlaying) {
              togglePlayback();
            }
          }}
          onClose={() => setShowDiffViewer(false)}
        />
      )}
    </>
  );
}
