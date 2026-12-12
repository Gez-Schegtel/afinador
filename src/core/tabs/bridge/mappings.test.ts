// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Traducción de técnicas y metadatos entre el modelo de la app y alphaTab. Cada valor del modelo
 * tiene que volver igual después de ir y volver: si una técnica se pierde acá, se pierde al guardar,
 * al exportar (Guitar Pro, MusicXML, MIDI) y al abrir en Práctica, sin ningún aviso.
 */
import * as alphaTab from '@coderline/alphatab/core';
import { describe, expect, it } from 'vitest';
import type {
  AccentType,
  BrushType,
  DynamicLevel,
  GraceType,
  HarmonicType,
  PickStroke,
  SlideInType,
  SlideOutType,
  VibratoType,
} from '../model';
import {
  decodeAlternateEndingsMask,
  encodeAlternateEndingsMask,
  inferTrackFamily,
  mapAccentFromAlphaTab,
  mapAccentToAlphaTab,
  mapBrushFromAlphaTab,
  mapBrushToAlphaTab,
  mapDirectionsFromMasterBar,
  mapDynamicFromAlphaTab,
  mapDynamicToAlphaTab,
  mapGraceFromAlphaTab,
  mapGraceToAlphaTab,
  mapHarmonicFromAlphaTab,
  mapHarmonicToAlphaTab,
  mapPickFromAlphaTab,
  mapPickToAlphaTab,
  mapSlideInFromAlphaTab,
  mapSlideInToAlphaTab,
  mapSlideOutFromAlphaTab,
  mapSlideOutToAlphaTab,
  mapVibratoFromAlphaTab,
  mapVibratoToAlphaTab,
} from './mappings';

/** `none` puede volver como `undefined` (técnica ausente); cualquier otro valor tiene que volver igual. */
function roundTrip<T extends string>(values: readonly T[], to: (v: T) => number, from: (n: number) => T | undefined) {
  for (const value of values) {
    const back = from(to(value));
    if (value === 'none') expect([value, undefined], value).toContain(back);
    else expect(back, value).toBe(value);
  }
}

describe('Técnicas: ida y vuelta modelo → alphaTab → modelo', () => {
  it('armónicos, slides, vibrato, rasgueo, púa, dinámicas, acentos y notas de adorno', () => {
    roundTrip<HarmonicType>(['natural', 'artificial', 'pinch', 'tap', 'semi'], mapHarmonicToAlphaTab, mapHarmonicFromAlphaTab);
    roundTrip<SlideInType>(['intoFromBelow', 'intoFromAbove'], mapSlideInToAlphaTab, mapSlideInFromAlphaTab);
    roundTrip<SlideOutType>(['shift', 'legato', 'outUp', 'outDown'], mapSlideOutToAlphaTab, mapSlideOutFromAlphaTab);
    roundTrip<VibratoType>(['none', 'slight', 'wide'], mapVibratoToAlphaTab, mapVibratoFromAlphaTab);
    roundTrip<BrushType>(
      ['none', 'brushUp', 'brushDown', 'arpeggioUp', 'arpeggioDown'],
      mapBrushToAlphaTab,
      mapBrushFromAlphaTab
    );
    roundTrip<PickStroke>(['none', 'up', 'down'], mapPickToAlphaTab, mapPickFromAlphaTab);
    roundTrip<DynamicLevel>(['ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff'], mapDynamicToAlphaTab, mapDynamicFromAlphaTab);
    roundTrip<AccentType>(['none', 'normal', 'heavy'], mapAccentToAlphaTab, mapAccentFromAlphaTab);
    roundTrip<GraceType>(['none', 'onBeat', 'beforeBeat'], mapGraceToAlphaTab, mapGraceFromAlphaTab);
  });

  it('una técnica ausente no inventa nada al ir a alphaTab', () => {
    expect(mapHarmonicToAlphaTab(undefined)).toBe(alphaTab.model.HarmonicType.None);
    expect(mapSlideInToAlphaTab(undefined)).toBe(alphaTab.model.SlideInType.None);
    expect(mapSlideOutToAlphaTab(undefined)).toBe(alphaTab.model.SlideOutType.None);
    expect(mapHarmonicFromAlphaTab(alphaTab.model.HarmonicType.None)).toBeUndefined();
  });
});

describe('Casillas de repetición (1.ª, 2.ª…)', () => {
  it('ida y vuelta de la máscara de bits, en orden y sin duplicados', () => {
    for (const endings of [[1], [2], [1, 2], [1, 3], [2, 3, 4], [1, 2, 3, 4, 5, 6, 7, 8]]) {
      expect(decodeAlternateEndingsMask(encodeAlternateEndingsMask(endings))).toEqual(endings);
    }
    expect(decodeAlternateEndingsMask(0)).toEqual([]);
  });
});

describe('Familia de cada pista al importar', () => {
  it('reconoce batería, bajo, guitarra y teclado por canal, programa, afinación o nombre', () => {
    const E_STANDARD = [40, 45, 50, 55, 59, 64];
    const BASS4 = [28, 33, 38, 43];
    expect(inferTrackFamily(undefined, 0, 9, [], 'Kit')).toBe('drums');
    expect(inferTrackFamily(undefined, 33, 0, BASS4, 'Pista 2')).toBe('bass');
    expect(inferTrackFamily(undefined, 25, 0, E_STANDARD, 'Pista 1')).toBe('guitar');
    expect(inferTrackFamily(undefined, 0, 0, [], 'Piano')).toBe('keyboard');
    // Sin programa General MIDI útil: decide la afinación y, si no alcanza, el nombre.
    expect(inferTrackFamily(undefined, 128, 0, E_STANDARD, 'Lead')).toBe('guitar');
    expect(inferTrackFamily(undefined, 128, 0, BASS4, 'Bajo')).toBe('bass');
    expect(inferTrackFamily(undefined, 128, 0, [], 'Batería')).toBe('drums');
    expect(inferTrackFamily(undefined, 128, 0, [], 'Voz')).toBe('other');
  });
});

describe('Indicaciones de estructura (D.C., D.S., Segno, Coda, Fine)', () => {
  it('traduce las de alphaTab y descarta lo que no son saltos', () => {
    const mb = new alphaTab.model.MasterBar();
    expect(mapDirectionsFromMasterBar(mb)).toBeUndefined();
    mb.directions = new Set([
      alphaTab.model.Direction.TargetSegno,
      alphaTab.model.Direction.JumpDalSegnoAlCoda,
      alphaTab.model.Direction.TargetCoda,
      alphaTab.model.Direction.TargetFine,
      alphaTab.model.Direction.JumpDaCapo,
    ]);
    expect(mapDirectionsFromMasterBar(mb)?.sort()).toEqual(['coda', 'dc', 'ds', 'fine', 'segno']);
  });
});
