// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_ROUTE,
  SECTION_ORDER,
  parseRoute,
  routeToHash,
  sameRoute,
  sectionRoute,
  type AppRoute,
} from './routes';

describe('Rutas por hash (Specs 006 y 008)', () => {
  it('parsea todas las rutas conocidas', () => {
    expect(parseRoute('#/afinador')).toEqual({ section: 'tuner' });
    expect(parseRoute('#/acordes')).toEqual({ section: 'chords', tab: 'dictionary' });
    expect(parseRoute('#/acordes/diccionario')).toEqual({
      section: 'chords',
      tab: 'dictionary',
    });
    expect(parseRoute('#/acordes/identificar')).toEqual({
      section: 'chords',
      tab: 'identify',
    });
    expect(parseRoute('#/metronomo')).toEqual({ section: 'metronome' });
    expect(parseRoute('#/Metrónomo/')).toEqual({ section: 'metronome' });
    expect(parseRoute('#/tablaturas')).toEqual({ section: 'tabs', subRoute: 'library' });
    expect(parseRoute('#/tablaturas/práctica')).toEqual({
      section: 'tabs',
      subRoute: 'practice',
    });
    expect(parseRoute('#/tablaturas/estudio')).toEqual({
      section: 'tabs',
      subRoute: 'editor',
    });
    expect(parseRoute('#/tablaturas/escalas')).toEqual({
      section: 'tabs',
      subRoute: 'scales',
    });
    expect(parseRoute('#/tablaturas/catálogos')).toEqual({
      section: 'tabs',
      subRoute: 'catalogs',
    });
  });

  it('abre el Afinador con hash vacío o desconocido', () => {
    expect(parseRoute('')).toEqual(DEFAULT_ROUTE);
    expect(parseRoute(null)).toEqual(DEFAULT_ROUTE);
    expect(parseRoute('#')).toEqual(DEFAULT_ROUTE);
    expect(parseRoute('#/configuracion')).toEqual(DEFAULT_ROUTE);
  });

  it('serializa ida y vuelta sin pérdidas', () => {
    const routes: AppRoute[] = [
      { section: 'tuner' },
      { section: 'chords', tab: 'dictionary' },
      { section: 'chords', tab: 'identify' },
      { section: 'metronome' },
      { section: 'tabs', subRoute: 'library' },
      { section: 'tabs', subRoute: 'practice' },
      { section: 'tabs', subRoute: 'editor' },
      { section: 'tabs', subRoute: 'scales' },
      { section: 'tabs', subRoute: 'catalogs' },
    ];
    for (const route of routes) {
      expect(parseRoute(routeToHash(route))).toEqual(route);
      expect(sameRoute(route, parseRoute(routeToHash(route)))).toBe(true);
    }
    for (const section of SECTION_ORDER) {
      expect(sectionRoute(section).section).toBe(section);
    }
  });

  it('parsea y serializa parámetros opcionales en la ruta del diccionario (Spec 016 §3)', () => {
    const parsed = parseRoute('#/acordes/diccionario?raiz=E%E2%99%AD&tipo=m7&afinacion=guitar6-drop-d');
    expect(parsed).toEqual({
      section: 'chords',
      tab: 'dictionary',
      params: { root: 'E♭', qualityId: 'm7', tuningId: 'guitar6-drop-d' },
    });

    const roundTrip = parseRoute(routeToHash(parsed));
    expect(roundTrip).toEqual(parsed);

    const encodedType = parseRoute('#/acordes/diccionario?raiz=C&tipo=maj7%235');
    expect(encodedType).toEqual({
      section: 'chords',
      tab: 'dictionary',
      params: { root: 'C', qualityId: 'maj7#5' },
    });

    const withBass = parseRoute(
      '#/acordes/diccionario?raiz=C&tipo=maj&bajo=E&afinacion=guitar6-standard'
    );
    expect(withBass).toEqual({
      section: 'chords',
      tab: 'dictionary',
      params: {
        root: 'C',
        qualityId: 'maj',
        bass: 'E',
        tuningId: 'guitar6-standard',
      },
    });
    expect(parseRoute(routeToHash(withBass))).toEqual(withBass);

    const sharpBass = parseRoute('#/acordes/diccionario?raiz=D&tipo=maj&bajo=F%E2%99%AF');
    expect(sharpBass).toEqual({
      section: 'chords',
      tab: 'dictionary',
      params: { root: 'D', qualityId: 'maj', bass: 'F♯' },
    });
    expect(parseRoute(routeToHash(sharpBass))).toEqual(sharpBass);
  });

  it('abre la pestaña «Tonalidad» de Acordes (Spec 035, enmienda de §2.1)', () => {
    expect(parseRoute('#/acordes/tonalidad')).toEqual({ section: 'chords', tab: 'key' });
    expect(routeToHash({ section: 'chords', tab: 'key' })).toBe('#/acordes/tonalidad');
    expect(parseRoute('#/acordes/oido')).toEqual({ section: 'chords', tab: 'ear' });
    expect(routeToHash({ section: 'chords', tab: 'ear' })).toBe('#/acordes/oido');
    expect(parseRoute('#/acordes/progresiones')).toEqual({ section: 'chords', tab: 'progressions' });
    expect(routeToHash({ section: 'chords', tab: 'progressions' })).toBe('#/acordes/progresiones');
  });

  it('lee y escribe la tónica y la escala del Gimnasio (Spec 035 §2.3)', () => {
    const parsed = parseRoute('#/tablaturas/escalas?raiz=A&escala=aeolian');
    expect(parsed).toEqual({
      section: 'tabs',
      subRoute: 'scales',
      params: { root: 'A', scaleId: 'aeolian' },
    });
    expect(routeToHash(parsed)).toBe('#/tablaturas/escalas?raiz=A&escala=aeolian');
    const flat: AppRoute = { section: 'tabs', subRoute: 'scales', params: { root: 'E♭', scaleId: 'ionian' } };
    expect(parseRoute(routeToHash(flat))).toEqual(flat);
    expect(parseRoute('#/tablaturas/escalas?otra=1')).toEqual({ section: 'tabs', subRoute: 'scales' });
    expect(parseRoute('#/tablaturas/biblioteca?raiz=A')).toEqual({ section: 'tabs', subRoute: 'library' });
  });
});
