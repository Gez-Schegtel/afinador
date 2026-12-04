// SPDX-License-Identifier: GPL-3.0-or-later
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { type ChordQuality } from '../../core/music/chords';
import { type PitchName } from '../../core/music/spelling';
import {
  generateAllVoicings,
  orderVoicingsForPaging,
  type Voicing,
  type VoicingZone,
} from '../../core/music/voicings';

export const VOICING_PAGE_SIZE = 12;

export interface UseVoicingPagesOptions {
  readonly midis: readonly number[];
  readonly root: PitchName;
  readonly quality: ChordQuality;
  readonly bass?: PitchName;
  readonly zone: VoicingZone;
  readonly resetKey: string;
}

export interface UseVoicingPagesResult {
  readonly visibleVoicings: readonly Voicing[];
  readonly totalCount: number;
  readonly hasMore: boolean;
  readonly showMore: () => void;
  readonly registerCardRef: (index: number, el: HTMLElement | null) => void;
}

/**
 * Pagina de a 12 digitaciones sobre el catálogo completo del acorde (Spec 032 §2.1):
 * conserva el reparto por mástil al inicio, reinicia al cambiar acorde/bajo/zona y
 * mueve el foco a la primera digitación agregada al pulsar «Mostrar más».
 */
export function useVoicingPages({
  midis,
  root,
  quality,
  bass,
  zone,
  resetKey,
}: UseVoicingPagesOptions): UseVoicingPagesResult {
  const allForChord = useMemo(
    () => generateAllVoicings(midis, root, quality, { bass }),
    [midis, root, quality, bass]
  );

  const orderedVoicings = useMemo(
    () =>
      orderVoicingsForPaging(allForChord, {
        zone,
        pageSize: VOICING_PAGE_SIZE,
        tuningMidis: midis,
        root,
      }),
    [allForChord, zone, midis, root]
  );

  const [paging, setPaging] = useState<{ key: string; count: number }>({
    key: resetKey,
    count: VOICING_PAGE_SIZE,
  });
  const visibleCount = paging.key === resetKey ? paging.count : VOICING_PAGE_SIZE;

  const cardRefs = useRef<Map<number, HTMLElement>>(new Map());
  const pendingFocusIndexRef = useRef<number | null>(null);

  const registerCardRef = useCallback((index: number, el: HTMLElement | null) => {
    if (el) {
      cardRefs.current.set(index, el);
    } else {
      cardRefs.current.delete(index);
    }
  }, []);

  const showMore = useCallback(() => {
    const current = Math.min(visibleCount, orderedVoicings.length);
    if (current >= orderedVoicings.length) return;
    pendingFocusIndexRef.current = current;
    setPaging({
      key: resetKey,
      count: Math.min(current + VOICING_PAGE_SIZE, orderedVoicings.length),
    });
  }, [visibleCount, orderedVoicings.length, resetKey]);

  useEffect(() => {
    const idx = pendingFocusIndexRef.current;
    if (idx === null) return;
    pendingFocusIndexRef.current = null;
    if (visibleCount <= idx) return;
    cardRefs.current.get(idx)?.focus();
  }, [visibleCount, resetKey]);

  const clampedVisible = Math.min(visibleCount, orderedVoicings.length);
  const visibleVoicings = useMemo(
    () => orderedVoicings.slice(0, clampedVisible),
    [orderedVoicings, clampedVisible]
  );

  return {
    visibleVoicings,
    totalCount: orderedVoicings.length,
    hasMore: clampedVisible < orderedVoicings.length,
    showMore,
    registerCardRef,
  };
}
