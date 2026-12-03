// SPDX-License-Identifier: GPL-3.0-or-later
/** Banner de Afinador Guiado desde Tablaturas (Spec 012), extraído de `TunerSection.tsx`. */

import {
  effectiveGuidedStringMidi,
  guidedStringLabel,
  type GuidedTuningSession,
} from '../../core/music/guided-tuning';
import type { AppRoute } from '../../navigation/routes';

interface GuidedTuningBannerProps {
  readonly session: GuidedTuningSession;
  readonly onPlayStringTone: (midi: number) => void;
  readonly onNavigate: (route: AppRoute) => void;
  readonly onSelectString: (updated: GuidedTuningSession, midi: number) => void;
  readonly onExit: () => void;
}

export function GuidedTuningBanner({
  session,
  onPlayStringTone,
  onNavigate,
  onSelectString,
  onExit,
}: GuidedTuningBannerProps) {
  return (
    <section className="panel-card guided-tuning-card" aria-label="Afinador guiado por pista">
      <div className="tabs-toolbar">
        <div>
          <strong>Modo Guiado: {session.songTitle}</strong>
          <div className="tuning-changes">
            Pista: {session.trackName}
            {session.capo > 0 ? ` · Capo ${session.capo}` : ''}
          </div>
        </div>
        <div className="tabs-toolbar-actions">
          <button
            type="button"
            className="chip-btn"
            onClick={() =>
              onPlayStringTone(effectiveGuidedStringMidi(session, session.activeStringIndex))
            }
          >
            🔊 Escuchar cuerda
          </button>
          <button
            type="button"
            className="chip-btn is-active"
            onClick={() => onNavigate({ section: 'tabs', subRoute: 'practice' })}
          >
            ← Volver a la tablatura
          </button>
          <button type="button" className="chip-btn" onClick={onExit}>
            Salir del modo guiado
          </button>
        </div>
      </div>

      <div className="guided-strings-row">
        {session.tuning.map((_, idx) => {
          const done = session.completedStrings[idx] ?? false;
          const active = session.activeStringIndex === idx;
          return (
            <button
              key={idx}
              type="button"
              className={`chip-btn guided-string-btn ${active ? 'is-active' : ''} ${done ? 'is-done' : ''}`}
              onClick={() => {
                const updated = { ...session, activeStringIndex: idx };
                onSelectString(updated, effectiveGuidedStringMidi(updated, idx));
              }}
            >
              {done ? '✓ ' : ''}
              {guidedStringLabel(session, idx)}
            </button>
          );
        })}
      </div>
    </section>
  );
}
