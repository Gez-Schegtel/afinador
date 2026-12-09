// SPDX-License-Identifier: GPL-3.0-or-later
import { useCallback, useEffect, useRef, useState } from 'react';
import { ChordIdentifier } from '../components/chords/ChordIdentifier';
import { KeyFinderPanel } from '../components/chords/KeyFinderPanel';
import { EarTrainer } from '../components/ear/EarTrainer';
import { ProgressionsPanel } from '../components/progressions/ProgressionsPanel';
import {
  ChordDictionary,
  applyDictionaryRouteParams,
  resolveDictionaryState,
  type DictionaryState,
} from '../components/chords/ChordDictionary';
import {
  CHORDS_TAB_LABELS,
  routeToHash,
  type ChordDictionaryParams,
  type ChordsTab,
} from '../navigation/routes';
import type { ChordReading } from '../core/music/chord-identify';
import { formatPitchName, pitchClassOf } from '../core/music/spelling';
import { findTuning } from '../core/music/tunings';
import { HeaderSubtitle, useAppShell } from '../shell/AppShell';
import { getCurrentCustomTunings } from '../shell/useCustomTunings';

const STORAGE_DICTIONARY_KEY = 'afinador_chords_dictionary';
const TABS: readonly ChordsTab[] = ['dictionary', 'identify', 'ear', 'key', 'progressions'];

function loadDictionaryState(params?: ChordDictionaryParams): DictionaryState {
  const customTunings = getCurrentCustomTunings();
  try {
    const raw = localStorage.getItem(STORAGE_DICTIONARY_KEY);
    return applyDictionaryRouteParams(
      resolveDictionaryState(raw ? JSON.parse(raw) : null, customTunings),
      params,
      customTunings
    );
  } catch {
    return applyDictionaryRouteParams(
      resolveDictionaryState(null, customTunings),
      params,
      customTunings
    );
  }
}

interface ChordsSectionProps {
  tab: ChordsTab;
  dictionaryParams?: ChordDictionaryParams;
}

/**
 * Sección Acordes: Diccionario (Spec 003), Identificar (Spec 005), Oído (Spec 034), Tonalidad
 * (Spec 035) y Progresiones (Spec 036).
 */
export function ChordsSection({ tab, dictionaryParams }: ChordsSectionProps) {
  const [dictionary, setDictionary] = useState<DictionaryState>(() =>
    loadDictionaryState(dictionaryParams)
  );
  const appliedParamsRef = useRef<ChordDictionaryParams | undefined>(dictionaryParams);

  useEffect(() => {
    if (!dictionaryParams || dictionaryParams === appliedParamsRef.current) return;
    appliedParamsRef.current = dictionaryParams;
    setDictionary((prev) =>
      applyDictionaryRouteParams(prev, dictionaryParams, getCurrentCustomTunings())
    );
  }, [dictionaryParams]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_DICTIONARY_KEY, JSON.stringify(dictionary));
    } catch {
      // Ignorar si el almacenamiento está restringido
    }
  }, [dictionary]);

  const updateDictionary = useCallback((patch: Partial<DictionaryState>) => {
    setDictionary((prev) =>
      resolveDictionaryState({ ...prev, ...patch }, getCurrentCustomTunings())
    );
  }, []);

  // Si la barra de pestañas se desplaza a lo ancho (celular angosto), la activa queda a la vista.
  const tabsNavRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const nav = tabsNavRef.current;
    const active = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !active || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollLeft = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
  }, [tab]);

  const { navigate } = useAppShell();
  const openDictionary = useCallback(
    (nextParams: ChordDictionaryParams) => {
      appliedParamsRef.current = undefined;
      setDictionary((prev) => applyDictionaryRouteParams(prev, nextParams, getCurrentCustomTunings()));
      navigate({ section: 'chords', tab: 'dictionary', params: nextParams });
    },
    [navigate]
  );
  const openInDictionary = useCallback(
    (reading: ChordReading, tuningId: string) => {
      const isGuitar =
        findTuning(tuningId, getCurrentCustomTunings())?.instrument.startsWith('guitar') ?? false;
      const hasAlternateBass = pitchClassOf(reading.bass) !== pitchClassOf(reading.root);
      openDictionary({
        root: formatPitchName(reading.root),
        qualityId: reading.quality.id,
        ...(hasAlternateBass ? { bass: formatPitchName(reading.bass) } : {}),
        ...(isGuitar ? { tuningId } : {}),
      });
    },
    [openDictionary]
  );

  return (
    <>
      <HeaderSubtitle>
        {tab === 'identify'
          ? 'Marcá una forma en el mástil y te digo qué acorde es'
          : tab === 'key'
            ? 'Escribí los acordes de un tema y te digo en qué tonalidad está'
            : tab === 'ear'
              ? 'Entrená el oído: intervalos, acordes y modos'
              : tab === 'progressions'
                ? 'Armá una progresión y tocá encima con el metrónomo'
                : 'Diccionario de acordes con digitaciones'}
      </HeaderSubtitle>

      <nav ref={tabsNavRef} className="sub-tabs chords-subtabs" aria-label="Herramientas de acordes">
        {TABS.map((t) => (
          <a
            key={t}
            href={routeToHash({ section: 'chords', tab: t })}
            className={`sub-tab ${tab === t ? 'is-active' : ''}`}
            aria-current={tab === t ? 'page' : undefined}
          >
            {CHORDS_TAB_LABELS[t]}
          </a>
        ))}
      </nav>

      {tab === 'dictionary' && <ChordDictionary state={dictionary} onChange={updateDictionary} />}
      {tab === 'identify' && <ChordIdentifier onOpenInDictionary={openInDictionary} />}
      {tab === 'ear' && <EarTrainer />}
      {tab === 'progressions' && <ProgressionsPanel onOpenInDictionary={openDictionary} />}
      {tab === 'key' && (
        <KeyFinderPanel
          onOpenInGym={(params) => navigate({ section: 'tabs', subRoute: 'scales', params })}
        />
      )}
    </>
  );
}

export default ChordsSection;
