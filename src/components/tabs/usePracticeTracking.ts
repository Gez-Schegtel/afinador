// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Registro de práctica de Tablaturas (Spec 037 §2.1): cuenta el tiempo mientras la partitura se
 * reproduce y la velocidad máxima con una vuelta completa del bucle o de la partitura. Se suscribe
 * a los eventos de alphaTab por su cuenta, así `PracticePlayer.tsx` solo suma la llamada.
 */

import * as alphaTab from '@coderline/alphatab/core';
import { useEffect, type RefObject } from 'react';
import { INITIAL_ROUND, stepRound, type RoundEvent } from '../../core/practice/speed-round';
import type { ScoreDocument } from '../../core/tabs/model';
import { effectiveBpmAtSpeed } from '../../core/tabs/practice-state';
import { practiceTracker } from '../../shell/practice-tracker';

/** Los ejercicios del Gimnasio llevan la hora en el id: se agrupan por escala, raíz y sistema. */
export function practiceScoreKey(docId: string): string {
  return docId.startsWith('gym-') ? docId.replace(/-[0-9a-z]+$/, '') : docId;
}

export function usePracticeTracking(
  apiRef: RefObject<alphaTab.AlphaTabApi | null>,
  ready: boolean,
  doc: ScoreDocument
): void {
  useEffect(() => {
    const api = apiRef.current;
    if (!ready || !api) return;
    const score = { key: practiceScoreKey(doc.id), title: doc.title.trim() || 'Sin título' };
    const baseBpm = doc.masterBars[0]?.tempoChanges[0]?.bpm ?? 100;
    let round = INITIAL_ROUND;
    const step = (event: RoundEvent) => {
      const result = stepRound(round, event);
      round = result.state;
      const pct = result.completedPct;
      if (pct !== null) practiceTracker.scoreSpeed(score, pct, effectiveBpmAtSpeed(baseBpm, pct));
    };

    const offState = api.playerStateChanged.on((args) => {
      if (args.state === alphaTab.synth.PlayerState.Playing) practiceTracker.start('tabs', score);
      else practiceTracker.stop('tabs');
    });
    const offPosition = api.playerPositionChanged.on((args) => {
      const range = api.playbackRange;
      step({
        kind: 'position',
        tick: args.currentTick,
        pct: Math.round(api.playbackSpeed * 100),
        rangeStart: range?.startTick ?? 0,
        rangeEnd: api.isLooping && range ? range.endTick : null,
      });
    });
    const offFinished = api.playerFinished.on(() => step({ kind: 'finished' }));
    const offRange = api.playbackRangeChanged.on(() => step({ kind: 'reset' }));

    return () => {
      offState();
      offPosition();
      offFinished();
      offRange();
      practiceTracker.stop('tabs');
    };
  }, [apiRef, ready, doc]);
}
