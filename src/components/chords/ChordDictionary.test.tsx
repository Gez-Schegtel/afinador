// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DICTIONARY_ROOTS, findQuality } from '../../core/music/chords';
import { parsePitchName, samePitchName } from '../../core/music/spelling';
import { standardTuningFor, tuningMidis } from '../../core/music/tunings';
import { generateAllVoicings } from '../../core/music/voicings';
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
  it('en F mayor muestra 133211 primero con etiqueta «forma de E» (Spec 039)', () => {
    const fIndex = DICTIONARY_ROOTS.findIndex((r) => samePitchName(r, parsePitchName('F')));
    act(() => {
      root.render(<Harness initial={{ rootIndex: fIndex, qualityId: 'maj' }} />);
    });

    const cards = [...container.querySelectorAll('.voicing-card')];
    expect(cards.length).toBeGreaterThan(0);
    expect(cards[0]?.querySelector('.voicing-tab')?.textContent).toBe('133211');
    expect(cards[0]?.textContent).toContain('forma de E');
  });

  it('permite elegir inversiones (C/E) y bajos ajenos (C/D)', () => {
    act(() => {
      root.render(<Harness initial={{ rootIndex: 0, qualityId: 'maj' }} />);
    });

    const bassSelect = container.querySelector('select[aria-label="Bajo"]') as HTMLSelectElement | null;
    expect(bassSelect).not.toBeNull();

    chooseSelect(bassSelect!, 'third');
    expect(container.querySelector('.chord-symbol')?.textContent).toBe('C/E');
    expect(container.querySelector('.chord-tip-inv')?.textContent).toContain('1ª inversión');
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
    expect(container.querySelector('.chord-tip-inv')?.textContent).toContain('con bajo en D');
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

    const totalAm = generateAllVoicings(
      tuningMidis(standardTuningFor('guitar6')),
      DICTIONARY_ROOTS[aIndex]!,
      findQuality('min')!
    ).length;
    const countHeader = [...container.querySelectorAll('.calibration-label')].find((el) =>
      el.textContent?.startsWith('DIGITACIONES (')
    );
    const cards = [...container.querySelectorAll('.voicing-card')];
    expect(cards.length).toBeGreaterThan(0);
    expect(countHeader?.textContent).toBe(`DIGITACIONES (${cards.length} de ${totalAm})`);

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

describe('ChordDictionary — reparto por mástil y «Mostrar más digitaciones» (Spec 032)', () => {
  const std6 = tuningMidis(standardTuningFor('guitar6'));

  it('muestra 12 repartidas por el mástil, agrega de a 12 sin repetir y mueve el foco al botón al tocar «Mostrar más»', () => {
    const cTotal = generateAllVoicings(std6, parsePitchName('C'), findQuality('maj')!).length;
    expect(cTotal).toBeGreaterThan(24);

    act(() => {
      root.render(<Harness initial={{ rootIndex: 0, qualityId: 'maj' }} />);
    });

    const getHeader = () =>
      [...container.querySelectorAll('.calibration-label')].find((el) =>
        el.textContent?.startsWith('DIGITACIONES (')
      )?.textContent;
    const getTabs = () =>
      [...container.querySelectorAll('.voicing-card .voicing-tab')].map((el) => el.textContent);
    const getMoreBtn = () =>
      [...container.querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === 'Mostrar más digitaciones'
      );

    expect(getHeader()).toBe(`DIGITACIONES (12 de ${cTotal})`);
    const firstTabs = getTabs();
    expect(firstTabs).toHaveLength(12);
    expect(firstTabs[0]).toBe('x32010');
    expect(firstTabs).toContain('x35553');
    expect(firstTabs).toContain('8-10-10-9-8-8');
    expect(getMoreBtn()).toBeDefined();

    // Primer toque: agrega 12 (total 24), sin repetir, y el foco pasa a la tarjeta 12.
    act(() => {
      getMoreBtn()!.click();
    });
    const afterFirst = getTabs();
    expect(afterFirst).toHaveLength(Math.min(24, cTotal));
    expect(new Set(afterFirst).size).toBe(afterFirst.length);
    expect(getHeader()).toBe(`DIGITACIONES (${afterFirst.length} de ${cTotal})`);
    const twelfthCard = container.querySelectorAll('.voicing-card')[12];
    expect(document.activeElement).toBe(twelfthCard);

    // Sigue agregando hasta agotar y desaparece el botón.
    while (getMoreBtn()) {
      act(() => {
        getMoreBtn()!.click();
      });
    }
    const allShown = getTabs();
    expect(allShown).toHaveLength(cTotal);
    expect(new Set(allShown).size).toBe(cTotal);
    expect(getHeader()).toBe(`DIGITACIONES (${cTotal})`);
  });

  it('reinicia a 12 al cambiar acorde, bajo o zona, y funciona también en zonas filtradas', () => {
    act(() => {
      root.render(<Harness initial={{ rootIndex: 0, qualityId: 'maj' }} />);
    });

    const getMoreBtn = () =>
      [...container.querySelectorAll('button')].find(
        (b) => b.textContent?.trim() === 'Mostrar más digitaciones'
      );
    act(() => {
      getMoreBtn()!.click();
    });
    expect(container.querySelectorAll('.voicing-card')).toHaveLength(24);

    // Cambiar de acorde reinicia a 12.
    const rootSelect = container.querySelector('select[aria-label="Raíz"]') as HTMLSelectElement;
    const dIndex = DICTIONARY_ROOTS.findIndex((r) => samePitchName(r, parsePitchName('D')));
    chooseSelect(rootSelect, String(dIndex));
    expect(container.querySelectorAll('.voicing-card')).toHaveLength(12);
    const dTabs = [...container.querySelectorAll('.voicing-card .voicing-tab')].map(
      (el) => el.textContent
    );
    expect(dTabs).toContain('10-12-12-11-10-10');

    // Cambiar a zona '1-5' (que en D mayor tiene 12+?) -> Volver a C en zona '1-5' (18 en total).
    chooseSelect(rootSelect, '0');
    const zone15Btn = [...container.querySelectorAll<HTMLButtonElement>('.voicing-zone-bar button')].find(
      (b) => b.textContent?.includes('Trastes 1–5')
    )!;
    act(() => {
      zone15Btn.click();
    });
    const c15Total = generateAllVoicings(std6, parsePitchName('C'), findQuality('maj')!, {
      zone: '1-5',
    }).length;
    expect(c15Total).toBeGreaterThan(12);
    expect(container.querySelectorAll('.voicing-card')).toHaveLength(12);
    expect(getMoreBtn()).toBeDefined();

    act(() => {
      getMoreBtn()!.click();
    });
    expect(container.querySelectorAll('.voicing-card')).toHaveLength(c15Total);
    expect(getMoreBtn()).toBeUndefined();

    // Cambiar el bajo reinicia la cuenta visible.
    const allZoneBtn = [...container.querySelectorAll<HTMLButtonElement>('.voicing-zone-bar button')].find(
      (b) => b.textContent?.includes('Todas')
    )!;
    act(() => {
      allZoneBtn.click();
    });
    act(() => {
      getMoreBtn()!.click();
    });
    expect(container.querySelectorAll('.voicing-card')).toHaveLength(24);

    const bassSelect = container.querySelector('select[aria-label="Bajo"]') as HTMLSelectElement;
    chooseSelect(bassSelect, 'third');
    expect(container.querySelectorAll('.voicing-card').length).toBeLessThanOrEqual(12);
  });
});
