// SPDX-License-Identifier: GPL-3.0-or-later
import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import * as alphaTab from '@coderline/alphatab/core';
import { createAlphaTabSettings } from '../../../audio/alphatab-runtime';
import { attachSoundFonts } from '../../../audio/score-soundfonts';
import { documentToAlphaTabScore } from '../../../core/tabs/alphatab-bridge';
import { withPreviewChordBacking } from '../../../core/tabs/chord-backing';
import type { ScoreDocument } from '../../../core/tabs/model';
import { audioArbitrator } from '../../../shell/audio-arbitrator';
import { getPrefersReducedMotion } from '../../../shell/usePrefersReducedMotion';

interface UseEditorPreviewOptions {
  readonly doc: ScoreDocument;
  readonly docRef: RefObject<ScoreDocument>;
  readonly activeTrackIndex: number;
  readonly staveProfile: alphaTab.StaveProfile;
  readonly playChordBacking?: boolean;
}

/**
 * La página sigue la partitura solo mientras suena, al cambiar de renglón. El seguimiento propio de
 * alphaTab también la mueve al terminar de dibujar, sin que suene nada: corría los botones del
 * Editor justo cuando se los tocaba y el toque se perdía.
 */
export function followWhilePlaying(
  container: HTMLElement,
  isPlaying: () => boolean
): alphaTab.IScrollHandler {
  let lastY: number | null = null;
  return {
    onBeatCursorUpdating(beat) {
      const { y } = beat.barBounds.masterBarBounds.realBounds;
      const changedSystem = y !== lastY;
      lastY = y;
      if (!changedSystem || !isPlaying()) return;
      window.scrollTo({
        top: container.getBoundingClientRect().top + window.scrollY + y,
        behavior: getPrefersReducedMotion() ? 'auto' : 'smooth',
      });
    },
    forceScrollTo() {},
    [Symbol.dispose]() {},
  };
}

/**
 * Vista previa de alphaTab con Worker en el Editor (Specs 013, 046 y 047).
 */
export function useEditorPreview({
  doc,
  docRef,
  activeTrackIndex,
  staveProfile,
  playChordBacking = false,
}: UseEditorPreviewOptions) {
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const previewApiRef = useRef<alphaTab.AlphaTabApi | null>(null);
  const staveProfileRef = useRef(staveProfile);
  const appliedProfileRef = useRef(staveProfile);
  const trackIdxRef = useRef(activeTrackIndex);
  const backingRef = useRef(playChordBacking);
  const [isPreviewPlaying, setIsPreviewPlaying] = useState(false);

  useEffect(() => {
    staveProfileRef.current = staveProfile;
  }, [staveProfile]);

  useEffect(() => {
    trackIdxRef.current = activeTrackIndex;
  }, [activeTrackIndex]);

  useEffect(() => {
    backingRef.current = playChordBacking;
  }, [playChordBacking]);

  useEffect(() => {
    const el = previewContainerRef.current;
    if (!el) return;
    const settings = createAlphaTabSettings('endurend-dark');
    settings.display.scale = 0.88;
    settings.display.staveProfile = staveProfileRef.current;
    // La vista previa de Estudio suele quedar debajo del editor interactivo en pantallas chicas.
    settings.core.enableLazyLoading = false;
    appliedProfileRef.current = staveProfileRef.current;
    const api = new alphaTab.AlphaTabApi(el, settings);
    previewApiRef.current = api;
    api.customScrollHandler = followWhilePlaying(
      el,
      () => api.playerState === alphaTab.synth.PlayerState.Playing
    );
    const soundFonts = attachSoundFonts(api);

    const unsubState = api.playerStateChanged.on((args) => {
      const playing = args.state === alphaTab.synth.PlayerState.Playing;
      setIsPreviewPlaying(playing);
      audioArbitrator.setActive('tabs', playing);
    });
    const unreg = audioArbitrator.register('tabs', {
      stop: () => {
        api.pause();
        audioArbitrator.setActive('tabs', false);
      },
    });
    const initialDoc = backingRef.current
      ? withPreviewChordBacking(docRef.current, trackIdxRef.current)
      : docRef.current;
    api.renderScore(documentToAlphaTabScore(initialDoc), [trackIdxRef.current]);

    return () => {
      unreg();
      audioArbitrator.release('tabs');
      unsubState();
      soundFonts.dispose();
      api.destroy();
      previewApiRef.current = null;
      setIsPreviewPlaying(false);
    };
  }, [docRef]);

  useEffect(() => {
    const api = previewApiRef.current;
    if (!api) return;
    const timer = setTimeout(() => {
      if (appliedProfileRef.current !== staveProfile) {
        api.settings.display.staveProfile = staveProfile;
        appliedProfileRef.current = staveProfile;
        api.updateSettings();
      }
      const previewDoc = playChordBacking
        ? withPreviewChordBacking(doc, activeTrackIndex)
        : doc;
      const ab = documentToAlphaTabScore(previewDoc);
      api.renderScore(ab, [activeTrackIndex]);
    }, 220);
    return () => clearTimeout(timer);
  }, [doc, activeTrackIndex, staveProfile, playChordBacking]);

  const togglePlayPreview = useCallback(() => {
    const api = previewApiRef.current;
    if (!api) return;
    if (isPreviewPlaying) {
      api.pause();
      return;
    }
    void audioArbitrator.acquire('tabs').then(() => api.play());
  }, [isPreviewPlaying]);

  return {
    previewContainerRef,
    isPreviewPlaying,
    togglePlayPreview,
  };
}
