// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Rutas de la app basadas en el fragmento (#) de la URL (Specs 006 y 008). Núcleo puro.
 * Funcionan igual en `/` (Capacitor/local) y en `/endurend-guitar-toolkit/` (GitHub Pages) sin reglas de servidor.
 */

export type ChordsTab = 'dictionary' | 'identify' | 'ear' | 'key' | 'progressions';
export type TabsSubRoute = 'library' | 'practice' | 'editor' | 'scales' | 'catalogs';

export interface ChordDictionaryParams {
  readonly root?: string;
  readonly qualityId?: string;
  readonly bass?: string;
  readonly tuningId?: string;
}

/** Tónica y escala con las que abrir el Gimnasio (Spec 035 §2.3: `?raiz=A&escala=aeolian`). */
export interface ScaleGymParams {
  readonly root?: string;
  readonly scaleId?: string;
}

export type AppRoute =
  | { readonly section: 'tuner' }
  | {
      readonly section: 'chords';
      readonly tab: ChordsTab;
      readonly params?: ChordDictionaryParams;
    }
  | { readonly section: 'metronome' }
  | {
      readonly section: 'tabs';
      readonly subRoute: TabsSubRoute;
      readonly params?: ScaleGymParams;
    };

export type SectionId = AppRoute['section'];

export const DEFAULT_ROUTE: AppRoute = { section: 'tuner' };

export const SECTION_ORDER: readonly SectionId[] = [
  'tuner',
  'chords',
  'metronome',
  'tabs',
];

export const SECTION_LABELS: Readonly<Record<SectionId, string>> = {
  tuner: 'Afinador',
  chords: 'Acordes',
  metronome: 'Metrónomo',
  tabs: 'Tablaturas',
};

export const CHORDS_TAB_LABELS: Readonly<Record<ChordsTab, string>> = {
  dictionary: 'Diccionario',
  identify: 'Identificar',
  ear: 'Oído',
  key: 'Tonalidad',
  progressions: 'Progresiones',
};

export const TABS_SUBROUTE_ORDER: readonly TabsSubRoute[] = [
  'library',
  'practice',
  'editor',
  'scales',
  'catalogs',
];

export const TABS_SUBROUTE_LABELS: Readonly<Record<TabsSubRoute, string>> = {
  library: 'Biblioteca',
  practice: 'Práctica',
  editor: 'Estudio',
  scales: 'Escalas',
  catalogs: 'Catálogos',
};

/** Ruta por defecto de cada sección (la que abre el botón de la barra de navegación). */
export function sectionRoute(section: SectionId): AppRoute {
  switch (section) {
    case 'chords':
      return { section: 'chords', tab: 'dictionary' };
    case 'metronome':
      return { section: 'metronome' };
    case 'tabs':
      return { section: 'tabs', subRoute: 'library' };
    default:
      return { section: 'tuner' };
  }
}

function normalizeSegment(segment: string): string {
  return segment
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function parseRoute(hash: string | null | undefined): AppRoute {
  const clean = (hash ?? '').replace(/^#/, '');
  const qIdx = clean.indexOf('?');
  const pathPart = qIdx >= 0 ? clean.slice(0, qIdx) : clean;
  const queryPart = qIdx >= 0 ? clean.slice(qIdx + 1) : '';
  const parts = pathPart
    .split('/')
    .map(normalizeSegment)
    .filter((p) => p.length > 0);

  switch (parts[0]) {
    case 'acordes': {
      const tab: ChordsTab =
        parts[1] === 'identificar'
          ? 'identify'
          : parts[1] === 'tonalidad'
            ? 'key'
            : parts[1] === 'oido'
              ? 'ear'
              : parts[1] === 'progresiones'
                ? 'progressions'
                : 'dictionary';
      if (tab === 'dictionary' && queryPart.length > 0) {
        const sp = new URLSearchParams(queryPart);
        const root = sp.get('raiz')?.trim() || undefined;
        const qualityId = sp.get('tipo')?.trim() || undefined;
        const bass = sp.get('bajo')?.trim() || undefined;
        const tuningId = sp.get('afinacion')?.trim() || undefined;
        if (root || qualityId || bass || tuningId) {
          return {
            section: 'chords',
            tab,
            params: {
              ...(root ? { root } : {}),
              ...(qualityId ? { qualityId } : {}),
              ...(bass ? { bass } : {}),
              ...(tuningId ? { tuningId } : {}),
            },
          };
        }
      }
      return { section: 'chords', tab };
    }
    case 'metronomo':
      return { section: 'metronome' };
    case 'tablaturas': {
      let subRoute: TabsSubRoute = 'library';
      if (parts[1] === 'practica') subRoute = 'practice';
      else if (parts[1] === 'estudio') subRoute = 'editor';
      else if (parts[1] === 'escalas') subRoute = 'scales';
      else if (parts[1] === 'catalogos') subRoute = 'catalogs';
      if (subRoute === 'scales' && queryPart.length > 0) {
        const sp = new URLSearchParams(queryPart);
        const root = sp.get('raiz')?.trim() || undefined;
        const scaleId = sp.get('escala')?.trim() || undefined;
        if (root || scaleId) {
          return {
            section: 'tabs',
            subRoute,
            params: { ...(root ? { root } : {}), ...(scaleId ? { scaleId } : {}) },
          };
        }
      }
      return { section: 'tabs', subRoute };
    }
    default:
      return DEFAULT_ROUTE;
  }
}

export function routeToHash(route: AppRoute): string {
  switch (route.section) {
    case 'chords': {
      if (route.tab === 'identify') return '#/acordes/identificar';
      if (route.tab === 'key') return '#/acordes/tonalidad';
      if (route.tab === 'ear') return '#/acordes/oido';
      if (route.tab === 'progressions') return '#/acordes/progresiones';
      const p = route.params;
      if (p && (p.root || p.qualityId || p.bass || p.tuningId)) {
        const sp = new URLSearchParams();
        if (p.root) sp.set('raiz', p.root);
        if (p.qualityId) sp.set('tipo', p.qualityId);
        if (p.bass) sp.set('bajo', p.bass);
        if (p.tuningId) sp.set('afinacion', p.tuningId);
        return `#/acordes/diccionario?${sp.toString()}`;
      }
      return '#/acordes/diccionario';
    }
    case 'metronome':
      return '#/metronomo';
    case 'tabs':
      switch (route.subRoute) {
        case 'practice':
          return '#/tablaturas/practica';
        case 'editor':
          return '#/tablaturas/estudio';
        case 'scales': {
          const p = route.params;
          if (p && (p.root || p.scaleId)) {
            const sp = new URLSearchParams();
            if (p.root) sp.set('raiz', p.root);
            if (p.scaleId) sp.set('escala', p.scaleId);
            return `#/tablaturas/escalas?${sp.toString()}`;
          }
          return '#/tablaturas/escalas';
        }
        case 'catalogs':
          return '#/tablaturas/catalogos';
        default:
          return '#/tablaturas';
      }
    default:
      return '#/afinador';
  }
}

export function sameRoute(a: AppRoute, b: AppRoute): boolean {
  return routeToHash(a) === routeToHash(b);
}
