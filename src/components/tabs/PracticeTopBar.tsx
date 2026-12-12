// SPDX-License-Identifier: GPL-3.0-or-later
/** Barra superior de Práctica (Spec 012): biblioteca, setlist, datos del tema, pista, Solo/Mute, notación,
 * tema, favorito, setlist, edición e impresión. */

import type { Dispatch, SetStateAction } from 'react';
import { SCORE_THEME_LABELS, type ScoreTheme } from '../../audio/alphatab-runtime';
import type { PracticePreferences, PracticeStaveMode } from '../../audio/tab-audio-engine';
import type { ScoreDocument } from '../../core/tabs/model';
import type { SetlistRecord } from '../../storage/tabs-db';
import type { TrackMixState } from './PracticeDrawers';

export interface PracticeTopBarProps {
  readonly doc: ScoreDocument;
  readonly activeTrackIndex: number;
  readonly onChangeTrackIndex: (index: number) => void;
  readonly isTemporary: boolean;
  readonly isFavorite: boolean;
  readonly setlists: readonly SetlistRecord[];
  readonly activeSetlist: SetlistRecord | null;
  readonly onBackToLibrary: () => void;
  readonly onNavigateSetlist: ((docId: string) => void) | undefined;
  readonly onKeepTemporaryDocument: ((doc: ScoreDocument) => Promise<void>) | undefined;
  readonly onToggleFavorite: (() => Promise<void>) | undefined;
  readonly onAddToSetlist: ((setlistId: string) => Promise<void>) | undefined;
  readonly onFilterByArtist: ((artist: string) => void) | undefined;
  readonly onOpenEditor: (() => void) | undefined;
  readonly prefs: PracticePreferences;
  readonly setPrefs: Dispatch<SetStateAction<PracticePreferences>>;
  readonly setShowPdfDialog: Dispatch<SetStateAction<boolean>>;
  readonly setlistPrevId: string | null;
  readonly setlistNextId: string | null;
  readonly applyTrackMix: (trackIdx: number, patch: Partial<TrackMixState>) => void;
  readonly openGuidedTuner: () => void;
  readonly activeMix: TrackMixState;
  readonly tuningBadgeText: string;
}

export function PracticeTopBar({
  doc,
  activeTrackIndex,
  onChangeTrackIndex,
  isTemporary,
  isFavorite,
  setlists,
  activeSetlist,
  onBackToLibrary,
  onNavigateSetlist,
  onKeepTemporaryDocument,
  onToggleFavorite,
  onAddToSetlist,
  onFilterByArtist,
  onOpenEditor,
  prefs,
  setPrefs,
  setShowPdfDialog,
  setlistPrevId,
  setlistNextId,
  applyTrackMix,
  openGuidedTuner,
  activeMix,
  tuningBadgeText,
}: PracticeTopBarProps) {
  return (
    <header className="panel-card practice-topbar">
      <div className="practice-topbar-left">
        <button type="button" className="chip-btn" onClick={onBackToLibrary}>
          ← Biblioteca
        </button>

        {activeSetlist && onNavigateSetlist && (
          <div className="practice-setlist-nav" aria-label={`Setlist ${activeSetlist.name}`}>
            <button
              type="button"
              className="chip-btn"
              disabled={!setlistPrevId}
              onClick={() => setlistPrevId && onNavigateSetlist(setlistPrevId)}
            >
              ◀ Ant.
            </button>
            <span className="origin-badge">{activeSetlist.name}</span>
            <button
              type="button"
              className="chip-btn"
              disabled={!setlistNextId}
              onClick={() => setlistNextId && onNavigateSetlist(setlistNextId)}
            >
              Sig. ▶
            </button>
          </div>
        )}

        <div className="practice-song-meta">
          <div className="library-item-title">
            <strong>{doc.title}</strong>
            <span className="origin-badge">
              {doc.origin.kind === 'factory'
                ? 'Fábrica'
                : doc.origin.kind === 'studio'
                  ? 'Estudio'
                  : doc.origin.kind === 'catalog'
                    ? doc.origin.sourceName
                    : isTemporary
                      ? 'Temporal'
                      : 'Mi Tab'}
            </span>
          </div>
          <div className="practice-song-sub">
            {doc.artist && (
              <button
                type="button"
                className="link-inline-btn"
                onClick={() => onFilterByArtist?.(doc.artist)}
              >
                {doc.artist}
              </button>
            )}
            <button
              type="button"
              className="link-inline-btn"
              onClick={openGuidedTuner}
              title="Abrir Afinador Guiado por Pista (T)"
            >
              {tuningBadgeText} · Afinar (T)
            </button>
          </div>
        </div>
      </div>

      <div className="practice-topbar-right">
        <label className="tabs-theme-label">
          <span>Pista</span>
          <select
            className="target-select tabs-theme-select"
            value={activeTrackIndex}
            onChange={(e) => onChangeTrackIndex(Number(e.target.value))}
            aria-label="Selector de pista"
          >
            {doc.tracks.map((t, idx) => (
              <option key={t.id} value={idx}>
                {t.isPercussion ? '🥁 ' : t.family === 'bass' ? '🎸 ' : '🎶 '}
                {t.name}
              </option>
            ))}
          </select>
        </label>

        <button
          type="button"
          className={`chip-btn ${activeMix.solo ? 'is-active' : ''}`}
          onClick={() => applyTrackMix(activeTrackIndex, { solo: !activeMix.solo })}
          title="Solo pista activa (S)"
        >
          S
        </button>
        <button
          type="button"
          className={`chip-btn ${activeMix.mute ? 'is-active' : ''}`}
          onClick={() => applyTrackMix(activeTrackIndex, { mute: !activeMix.mute })}
          title="Silenciar pista activa (Shift+M)"
        >
          M
        </button>

        <select
          className="target-select tabs-theme-select"
          value={prefs.staveProfile}
          onChange={(e) =>
            setPrefs((prev) => ({ ...prev, staveProfile: e.target.value as PracticeStaveMode }))
          }
          aria-label="Modo de notación"
        >
          <option value="Tab">Solo Tab</option>
          <option value="ScoreTab">Tab + Pentagrama</option>
          <option value="Score">Solo Pentagrama</option>
        </select>

        <select
          className="target-select tabs-theme-select"
          value={prefs.theme}
          onChange={(e) =>
            setPrefs((prev) => ({ ...prev, theme: e.target.value as ScoreTheme }))
          }
          aria-label="Tema de la partitura"
        >
          {(Object.keys(SCORE_THEME_LABELS) as ScoreTheme[]).map((k) => (
            <option key={k} value={k}>
              {SCORE_THEME_LABELS[k]}
            </option>
          ))}
        </select>

        {isTemporary && onKeepTemporaryDocument && (
          <button
            type="button"
            className="chip-btn is-active"
            onClick={() => void onKeepTemporaryDocument(doc)}
          >
            Conservar en Biblioteca
          </button>
        )}

        {onToggleFavorite && !isTemporary && (
          <button
            type="button"
            className={`chip-btn ${isFavorite ? 'is-active' : ''}`}
            onClick={() => void onToggleFavorite()}
            aria-label={isFavorite ? 'Quitar favorito' : 'Marcar favorito'}
          >
            {isFavorite ? '★' : '☆'}
          </button>
        )}

        {onAddToSetlist && !isTemporary && setlists.length > 0 && (
          <select
            className="target-select tabs-theme-select"
            defaultValue=""
            aria-label="Agregar tema a setlist"
            onChange={(e) => {
              if (e.target.value) void onAddToSetlist(e.target.value);
              e.target.value = '';
            }}
          >
            <option value="">+ Setlist…</option>
            {setlists.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        )}

        {onOpenEditor && (
          <button
            type="button"
            className="chip-btn is-active"
            onClick={onOpenEditor}
            title="Abrir en Modo Edición (E)"
          >
            Editar (E)
          </button>
        )}

        <button
          type="button"
          className="chip-btn"
          aria-haspopup="dialog"
          onClick={() => setShowPdfDialog(true)}
          title="Imprimir / Exportar PDF vectorial"
        >
          Imprimir / PDF
        </button>
      </div>
    </header>
  );
}
