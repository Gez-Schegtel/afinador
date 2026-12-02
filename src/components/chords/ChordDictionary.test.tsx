// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DICTIONARY_ROOTS } from '../../core/music/chords';
import { parsePitchName, samePitchName } from '../../core/music/spelling';
import { audioArbitrator } from '../../shell/audio-arbitrator';
import {
  ChordDictionary,
  DEFAULT_DICTIONARY_STATE,
  applyDictionaryRouteParams,
  resolveDictionaryState,
  type DictionaryState,
} from './ChordDictionary';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  localStorage.clear();
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function Harness({ initial }: { initial?: Partial<DictionaryState> }) {
  const [state, setState] = useState<DictionaryState>(() =>
    resolveDictionaryState({ ...DEFAULT_DICTIONARY_STATE, ...initial })
  );
  return (
    <ChordDictionary
      state={state}
      onChange={(patch) => setState((prev) => resolveDictionaryState({ ...prev, ...patch }))}
    />
  );
}

function chooseSelect(select: HTMLSelectElement, value: string): void {
  act(() => {
    select.value = value;
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
}

describe('ChordDictionary (Spec 018)', () => {
  it('en Fa mayor muestra 133211 primero con etiqueta «forma de Mi»', () => {
    const fIndex = DICTIONARY_ROOTS.findIndex((r) => samePitchName(r, parsePitchName('F')));
    act(() => {
      root.render(<Harness initial={{ rootIndex: fIndex, qualityId: 'maj' }} />);
    });

    const cards = [...container.querySelectorAll('.voicing-card')];
    expect(cards.length).toBeGreaterThan(0);
    expect(cards[0]?.querySelector('.voicing-tab')?.textContent).toBe('133211');
    expect(cards[0]?.textContent).toContain('forma de Mi');
  });

  it('permite elegir inversiones (C/E) y bajos ajenos (C/D)', () => {
    act(() => {
      root.render(<Harness initial={{ rootIndex: 0, qualityId: 'maj' }} />);
    });

    const bassSelect = container.querySelector('select[aria-label="Bajo"]') as HTMLSelectElement | null;
    expect(bassSelect).not.toBeNull();

    chooseSelect(bassSelect!, 'third');
    expect(container.querySelector('.chord-symbol')?.textContent).toBe('C/E');
    expect(container.querySelector('.chord-name')?.textContent).toContain('1ª inversión');
    const ceTabs = [...container.querySelectorAll('.voicing-card .voicing-tab')].map(
      (el) => el.textContent
    );
    expect(ceTabs[0]).toBe('032010');

    chooseSelect(bassSelect!, 'custom');
    const customBass = container.querySelector(
      'select[aria-label="Nota del bajo"]'
    ) as HTMLSelectElement | null;
    expect(customBass).not.toBeNull();
    chooseSelect(customBass!, 'D');
    expect(container.querySelector('.chord-symbol')?.textContent).toBe('C/D');
    expect(container.querySelector('.chord-name')?.textContent).toContain('con bajo en Re');
    const cdTabs = [...container.querySelectorAll('.voicing-card .voicing-tab')].map(
      (el) => el.textContent
    );
    expect(cdTabs).toContain('xx0010');
  });

  it('filtra las digitaciones por zona del mástil', () => {
    act(() => {
      root.render(<Harness initial={{ rootIndex: 0, qualityId: 'maj' }} />);
    });

    const zoneButtons = [...container.querySelectorAll<HTMLButtonElement>('.voicing-zone-bar button')];
    const zone12Btn = zoneButtons.find((b) => b.textContent?.includes('12 y más'));
    expect(zone12Btn).toBeDefined();

    act(() => {
      zone12Btn!.click();
    });

    const positions = [...container.querySelectorAll('.voicing-position')].map(
      (el) => el.textContent ?? ''
    );
    expect(positions.length).toBeGreaterThan(0);
    for (const label of positions) {
      const m = /Traste\s+(\d+)/.exec(label);
      expect(m).not.toBeNull();
      expect(Number(m![1])).toBeGreaterThanOrEqual(12);
    }
  });

  it('applyDictionaryRouteParams resuelve parámetro ?bajo= y limpia al abrir otro acorde', () => {
    const base = resolveDictionaryState({
      ...DEFAULT_DICTIONARY_STATE,
      zone: '12+',
      bass: 'third',
    });

    const ce = applyDictionaryRouteParams(base, { root: 'C', qualityId: 'maj', bass: 'E' });
    expect((ce as { bass?: string }).bass).toBe('third');
    expect((ce as { zone?: string }).zone).toBe('all');

    const cd = applyDictionaryRouteParams(base, { root: 'C', qualityId: 'maj', bass: 'D' });
    expect((cd as { bass?: string }).bass).toBe('D');

    const plainAm = applyDictionaryRouteParams(ce, { root: 'A', qualityId: 'min' });
    expect((plainAm as { bass?: string }).bass).toBe('root');

    // Persistencia y fallback seguro en resolveDictionaryState (Spec 018 §2.7):
    const persisted = resolveDictionaryState({
      tuningId: 'guitar6-standard',
      rootIndex: 0,
      qualityId: 'maj',
      bass: 'third',
      zone: '5-9',
      labelMode: 'note',
    });
    expect(persisted.bass).toBe('third');
    expect(persisted.zone).toBe('5-9');
    // Tipo sin 7ª limpia un preset 'seventh' heredado:
    expect(resolveDictionaryState({ ...persisted, bass: 'seventh', qualityId: 'maj' }).bass).toBe(
      'root'
    );
  });

  it('botón «Escuchar» respeta el micrófono activo en AudioArbitrator', () => {
    const stopTuner = vi.fn();
    const unreg = audioArbitrator.register('tuner', { stop: stopTuner });
    audioArbitrator.setActive('tuner', true);

    try {
      act(() => {
        root.render(<Harness initial={{ rootIndex: 0, qualityId: 'maj' }} />);
      });
      const playBtn = container.querySelector('.voicing-card .voicing-play-btn') as HTMLButtonElement | null;
      expect(playBtn).not.toBeNull();
      act(() => {
        playBtn!.click();
      });
      expect(stopTuner).not.toHaveBeenCalled();
      expect(audioArbitrator.isActive('tuner')).toBe(true);
      expect(audioArbitrator.isActive('tone')).toBe(false);
    } finally {
      audioArbitrator.setActive('tuner', false);
      unreg();
    }
  });

  it('cambia raíz y tipo, verifica cantidad de diagramas y conmuta GRADOS ↔ NOTAS (Spec 022 §2.2)', () => {
    act(() => {
      root.render(<Harness initial={{ rootIndex: 0, qualityId: 'maj' }} />);
    });

    const rootSelect = container.querySelector('select[aria-label="Raíz"]') as HTMLSelectElement;
    const typeSelect = container.querySelector(
      'select[aria-label="Tipo de acorde"]'
    ) as HTMLSelectElement;

    const aIndex = DICTIONARY_ROOTS.findIndex((r) => samePitchName(r, parsePitchName('A')));
    chooseSelect(rootSelect, String(aIndex));
    chooseSelect(typeSelect, 'min');

    expect(container.querySelector('.chord-symbol')?.textContent).toBe('Am');

    const countHeader = [...container.querySelectorAll('.calibration-label')].find((el) =>
      el.textContent?.startsWith('DIGITACIONES (')
    );
    const cards = [...container.querySelectorAll('.voicing-card')];
    expect(cards.length).toBeGreaterThan(0);
    expect(countHeader?.textContent).toBe(`DIGITACIONES (${cards.length})`);

    // En Am (1 ♭3 5), en modo GRADOS la primera tarjeta muestra '♭3'
    const firstCard = cards[0]!;
    const readDotLabels = () =>
      [...firstCard.querySelectorAll('.chord-diagram .cd-dot-label')].map((el) => el.textContent);
    expect(readDotLabels()).toContain('♭3');

    const notesBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'NOTAS'
    )!;
    const degreesBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent?.trim() === 'GRADOS'
    )!;

    act(() => {
      notesBtn.click();
    });
    expect(readDotLabels()).toContain('C');
    expect(readDotLabels()).not.toContain('♭3');

    act(() => {
      degreesBtn.click();
    });
    expect(readDotLabels()).toContain('♭3');
  });
});
