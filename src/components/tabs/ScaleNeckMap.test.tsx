// SPDX-License-Identifier: GPL-3.0-or-later
// @vitest-environment happy-dom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { chordPitchClasses, findQuality } from '../../core/music/chords';
import { findScale } from '../../core/music/scales';
import { parsePitchName } from '../../core/music/spelling';
import { findTuning } from '../../core/music/tunings';
import {
  buildFretboardScaleMap,
  listScalePositions,
} from '../../core/tabs/scale-fingering';
import { ScaleNeckMap, type NeckLabelMode, type NeckSelection } from './ScaleNeckMap';
import { positionHitRanges } from './scale-neck-geometry';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function buildFixture(opts?: {
  tuningId?: string;
  scaleId?: string;
  root?: string;
  maxFret?: number;
  activePosition?: number;
  labelMode?: NeckLabelMode;
  leftHanded?: boolean;
  verticalNeck?: boolean;
  selection?: NeckSelection;
  relativeRootPc?: number;
}) {
  const tuningDef = findTuning(opts?.tuningId ?? 'guitar6-standard')!;
  const scaleDef = findScale(opts?.scaleId ?? 'pentatonic-minor')!;
  const rootPitch = parsePitchName(opts?.root ?? 'A');
  const maxFret = opts?.maxFret ?? 22;
  const positions = listScalePositions({
    tuning: tuningDef.notes,
    root: rootPitch,
    scale: scaleDef,
    system: 'caged',
    maxFret,
  });
  const fullMap = buildFretboardScaleMap(tuningDef.notes, rootPitch, scaleDef, maxFret);
  const q = findQuality(scaleDef.droneQualityId);
  const chordPcs = q ? new Set(chordPitchClasses(rootPitch, q)) : new Set<number>();

  const onSelectPosition = vi.fn<(position: number, origin?: { exact: boolean }) => void>();
  const onChangeLabelMode = vi.fn<(mode: NeckLabelMode) => void>();
  const onToggleLeftHanded = vi.fn<(leftHanded: boolean) => void>();
  const onToggleVerticalNeck = vi.fn<(vertical: boolean) => void>();

  act(() => {
    root.render(
      <ScaleNeckMap
        tuning={tuningDef.notes}
        maxFret={maxFret}
        fullMap={fullMap}
        positions={positions}
        activePosition={opts?.activePosition ?? 1}
        chordPcs={chordPcs}
        scaleName={scaleDef.name}
        rootLabel={opts?.root ?? 'A'}
        labelMode={opts?.labelMode ?? 'degree'}
        leftHanded={opts?.leftHanded ?? false}
        verticalNeck={opts?.verticalNeck ?? false}
        selection={opts?.selection}
        relativeRootPc={opts?.relativeRootPc}
        onSelectPosition={onSelectPosition}
        onChangeLabelMode={onChangeLabelMode}
        onToggleLeftHanded={onToggleLeftHanded}
        onToggleVerticalNeck={onToggleVerticalNeck}
      />
    );
  });

  return {
    positions,
    onSelectPosition,
    onChangeLabelMode,
    onToggleLeftHanded,
    onToggleVerticalNeck,
  };
}

describe('ScaleNeckMap (Spec 015 §2.4)', () => {
  it('dibuja el mástil completo 0..maxFret con todas las marcas de trastes y puntos dobles', () => {
    buildFixture({ maxFret: 24 });
    const fretNums = [...container.querySelectorAll('[data-fret-number]')].map((el) =>
      el.getAttribute('data-fret-number')
    );
    expect(fretNums).toEqual(Array.from({ length: 25 }, (_, i) => String(i)));

    for (const fret of [3, 5, 7, 9, 15, 17, 19, 21]) {
      const dots = container.querySelectorAll(`[data-fret-inlay="${fret}"]`);
      expect(dots).toHaveLength(1);
    }
    for (const fret of [12, 24]) {
      const dots = container.querySelectorAll(`[data-fret-inlay="${fret}"]`);
      expect(dots).toHaveLength(2);
    }
  });

  it('tocar una franja de posición llama a onSelectPosition con esa posición', () => {
    const { positions, onSelectPosition } = buildFixture({ activePosition: 1 });
    const bands = [...container.querySelectorAll('[data-position-band]')];
    expect(bands).toHaveLength(positions.length);
    const band1 = container.querySelector('[data-position-band="1"]')!;
    const band3 = container.querySelector('[data-position-band="3"]')!;
    expect(band1.getAttribute('aria-pressed')).toBe('true');
    expect(band3.getAttribute('aria-pressed')).toBe('false');

    act(() => {
      band3.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onSelectPosition).toHaveBeenCalledWith(3);
  });

  it('el conmutador cambia entre Grado, Nota (con ortografía de escala) e Intervalo', () => {
    const { onChangeLabelMode } = buildFixture({ labelMode: 'degree' });
    const degreeTexts = [...container.querySelectorAll('[data-note-label]')].map(
      (el) => el.textContent
    );
    expect(degreeTexts).toContain('1');
    expect(degreeTexts).toContain('♭3');
    expect(degreeTexts).toContain('♭7');

    const noteBtn = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Nota')!;
    const intervalBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Intervalo'
    )!;
    act(() => noteBtn.click());
    expect(onChangeLabelMode).toHaveBeenCalledWith('note');
    act(() => intervalBtn.click());
    expect(onChangeLabelMode).toHaveBeenCalledWith('interval');

    // Vista en modo Nota (A menor pentatónica), con letras inglesas (Spec 039)
    buildFixture({ labelMode: 'note' });
    const noteTextsA = [...container.querySelectorAll('[data-note-label]')].map((el) => el.textContent);
    expect(noteTextsA).toContain('A');
    expect(noteTextsA).toContain('C');
    expect(noteTextsA).toContain('E');

    // Ortografía de escala: Si♭ mayor debe mostrar Si♭ y Mi♭, nunca La♯ o Re♯
    buildFixture({ scaleId: 'ionian', root: 'Bb', labelMode: 'note' });
    const noteTextsBb = [...container.querySelectorAll('[data-note-label]')].map(
      (el) => el.textContent
    );
    expect(noteTextsBb).toContain('B♭');
    expect(noteTextsBb).toContain('E♭');
    expect(noteTextsBb).not.toContain('A♯');
    expect(noteTextsBb).not.toContain('D♯');

    // Vista en modo Intervalo (La menor pentatónica)
    buildFixture({ labelMode: 'interval' });
    const intervalTexts = [...container.querySelectorAll('[data-note-label]')].map(
      (el) => el.textContent
    );
    expect(intervalTexts).toContain('T');
    expect(intervalTexts).toContain('3m');
    expect(intervalTexts).toContain('4J');
    expect(intervalTexts).toContain('5J');
    expect(intervalTexts).toContain('7m');
  });

  it('botones ◀ ▶ y flechas del teclado ← / → navegan entre posiciones', () => {
    const { onSelectPosition } = buildFixture({ activePosition: 1 });
    const prevBtn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Posición anterior')
    )!;
    const nextBtn = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Posición siguiente')
    )!;
    expect(prevBtn.disabled).toBe(true);
    expect(nextBtn.disabled).toBe(false);

    act(() => nextBtn.click());
    expect(onSelectPosition).toHaveBeenCalledWith(2);

    const middle = buildFixture({ activePosition: 3 });
    const prevBtn3 = [...container.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Posición anterior')
    )!;
    expect(prevBtn3.disabled).toBe(false);
    act(() => prevBtn3.click());
    expect(middle.onSelectPosition).toHaveBeenCalledWith(2);

    const viewport = container.querySelector('.neck-viewport') as HTMLDivElement;
    act(() => {
      viewport.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      viewport.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    });
    expect(middle.onSelectPosition).toHaveBeenCalledWith(4);
    expect(middle.onSelectPosition).toHaveBeenCalledWith(2);
  });

  it('soporta modo Zurdo y Mástil vertical espejando los ejes correctamente', () => {
    buildFixture({ leftHanded: true, verticalNeck: false, maxFret: 22 });
    const fret0X = Number(
      container.querySelector('[data-fret-number="0"]')?.getAttribute('x') ?? NaN
    );
    const fret22X = Number(
      container.querySelector('[data-fret-number="22"]')?.getAttribute('x') ?? NaN
    );
    expect(fret0X).toBeGreaterThan(fret22X);

    const vert = buildFixture({ leftHanded: true, verticalNeck: true, maxFret: 22 });
    const svg = container.querySelector('.scale-fretboard-svg');
    expect(svg?.classList.contains('is-vertical')).toBe(true);
    // En vertical para zurdos, la cuerda 0 (más grave) queda a la derecha de la cuerda 5 (más aguda)
    const str0X = Number(
      container.querySelector('[data-string-header="0"]')?.getAttribute('x') ?? NaN
    );
    const str5X = Number(
      container.querySelector('[data-string-header="5"]')?.getAttribute('x') ?? NaN
    );
    expect(str0X).toBeGreaterThan(str5X);

    const leftBtn = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Zurdo')!;
    const vertBtn = [...container.querySelectorAll('button')].find(
      (b) => b.textContent === 'Mástil vertical'
    )!;
    act(() => {
      leftBtn.click();
      vertBtn.click();
    });
    expect(vert.onToggleLeftHanded).toHaveBeenCalledWith(false);
    expect(vert.onToggleVerticalNeck).toHaveBeenCalledWith(false);
  });

  it('el SVG con franjas enfocables usa role="group" (no role="img", Spec 028)', () => {
    buildFixture({ verticalNeck: false, maxFret: 22 });
    const horizSvg = container.querySelector('svg.scale-fretboard-svg:not(.neck-sticky-strings)');
    expect(horizSvg?.getAttribute('role')).toBe('group');
    expect(horizSvg?.getAttribute('aria-label')).toContain('Mapa completo');
    expect(horizSvg?.querySelector('[data-position-band][tabindex="0"]')).not.toBeNull();

    buildFixture({ verticalNeck: true, maxFret: 22 });
    const vertSvg = container.querySelector('svg.scale-fretboard-svg:not(.neck-sticky-strings)');
    expect(vertSvg?.getAttribute('role')).toBe('group');
    expect(vertSvg?.getAttribute('aria-label')).toContain('Mapa vertical');
    expect(vertSvg?.querySelector('[data-position-band][tabindex="0"]')).not.toBeNull();
  });
});

describe('ScaleNeckMap: tocar una tónica para empezar desde ahí (Spec 029 §2.2)', () => {
  const rootTarget = (key: string) => container.querySelector<SVGElement>(`[data-root-target="${key}"]`);

  for (const [mode, opts] of [
    ['horizontal', { leftHanded: false, verticalNeck: false }],
    ['zurdo', { leftHanded: true, verticalNeck: false }],
    ['vertical', { leftHanded: false, verticalNeck: true }],
    ['vertical zurdo', { leftHanded: true, verticalNeck: true }],
  ] as const) {
    it(`en mástil ${mode}, clic y Enter en la tónica de la 5.ª cuerda traste 7 eligen la Posición 4 de E blues`, () => {
      const { onSelectPosition } = buildFixture({ scaleId: 'blues-minor', root: 'E', ...opts });
      const target = rootTarget('1:7')!;
      expect(target).not.toBeNull();
      expect(target.getAttribute('role')).toBe('button');
      expect(target.getAttribute('tabindex')).toBe('0');
      expect(target.getAttribute('aria-label')).toBe('Tónica E, 5.ª cuerda, traste 7. Empezar desde aquí');

      act(() => {
        target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
      expect(onSelectPosition).toHaveBeenLastCalledWith(4, { exact: true });

      onSelectPosition.mockClear();
      act(() => {
        rootTarget('0:12')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      });
      expect(onSelectPosition).toHaveBeenCalledTimes(1);
      expect(onSelectPosition).toHaveBeenLastCalledWith(6, { exact: true });
    });
  }

  it('cada tónica del mástil tiene nombre accesible, también al aire', () => {
    buildFixture({ scaleId: 'blues-minor', root: 'E' });
    const targets = [...container.querySelectorAll('[data-root-target]')];
    expect(targets.length).toBeGreaterThan(6);
    for (const t of targets) {
      expect(t.getAttribute('aria-label')).toMatch(
        /^Tónica E, [1-6]\.ª cuerda(, traste \d+| al aire)\. Empezar desde aquí$/
      );
    }
    expect(rootTarget('0:0')!.getAttribute('aria-label')).toBe(
      'Tónica E, 6.ª cuerda al aire. Empezar desde aquí'
    );
  });

  it('una tónica que no empieza ninguna posición elige la de menor número que la contiene y lo avisa', () => {
    const { positions, onSelectPosition } = buildFixture({ scaleId: 'blues-minor', root: 'E' });
    const containing = positions.filter((p) => p.notes.some((n) => n.stringIndex === 5 && n.fret === 12));
    act(() => {
      rootTarget('5:12')!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onSelectPosition).toHaveBeenLastCalledWith(Math.min(...containing.map((p) => p.index)), {
      exact: false,
    });
  });

  it('las franjas siguen eligiendo la posición sin pasar por la tónica', () => {
    const { onSelectPosition } = buildFixture({ scaleId: 'blues-minor', root: 'E' });
    act(() => {
      container
        .querySelector('[data-position-band="3"]')!
        .dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    expect(onSelectPosition).toHaveBeenCalledWith(3);
  });
});

describe('ScaleNeckMap con varias posiciones (Spec 049 §2.1)', () => {
  const pressed = () =>
    [...container.querySelectorAll('[data-position-band][aria-pressed="true"]')].map((el) =>
      Number(el.getAttribute('data-position-band'))
    );

  it.each([false, true])('resalta todas las elegidas y tocar el mástil marca o desmarca (vertical: %s)', (verticalNeck) => {
    const onToggle = vi.fn<(position: number) => void>();
    const { positions, onSelectPosition } = buildFixture({
      verticalNeck,
      selection: { positions: [3, 4], summary: 'Posiciones 3 y 4 · trastes 5–10', onToggle },
    });
    expect(pressed()).toEqual([3, 4]);
    // Opacas, todas las notas de las dos posiciones y ninguna otra.
    const chosen = new Set(positions.slice(2, 4).flatMap((p) => p.notes.map((n) => `${n.stringIndex}:${n.fret}`)));
    const opaque = [...container.querySelectorAll('[data-note-dot]')]
      .filter((el) => el.getAttribute('fill-opacity') === '1')
      .map((el) => el.getAttribute('data-note-dot')!);
    expect(new Set(opaque)).toEqual(chosen);

    for (const target of [4, 6]) {
      act(() => {
        container.querySelector(`[data-position-hit="${target}"]`)!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      });
    }
    act(() => {
      container.querySelector('[data-position-band="1"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    });
    expect(onToggle.mock.calls).toEqual([[4], [6], [1]]);
    expect(onSelectPosition).not.toHaveBeenCalled();
  });

  it('con varias posiciones no hay flechas, ni botones de anterior y siguiente, ni tónicas tocables', () => {
    const { onSelectPosition } = buildFixture({
      selection: { positions: [3, 4], summary: 'Posiciones 3 y 4 · trastes 5–10', onToggle: vi.fn<(p: number) => void>() },
    });
    act(() => {
      container.querySelector('.neck-viewport')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    });
    expect(onSelectPosition).not.toHaveBeenCalled();
    expect(container.querySelectorAll('.neck-nav-bar button')).toHaveLength(0);
    expect(container.querySelectorAll('[data-root-target]')).toHaveLength(0);
    expect(container.querySelector('.neck-nav-summary')?.textContent).toBe('Posiciones 3 y 4 · trastes 5–10');
    expect(container.querySelector('.neck-viewport')?.getAttribute('aria-label')).not.toContain('flechas');
  });

  it('con «Todo el mástil» las franjas solo informan: no son botones', () => {
    buildFixture({ selection: { positions: [1, 2, 3, 4, 5, 6, 7, 8, 9], summary: 'Todo el mástil' } });
    expect(container.querySelectorAll('[data-position-band]').length).toBeGreaterThan(5);
    expect(container.querySelectorAll('[data-position-band][role]')).toHaveLength(0);
    expect(container.querySelectorAll('[data-position-hit]')).toHaveLength(0);
  });

  it('cada traste del mástil marca una sola posición: la que tiene el centro más cerca', () => {
    const { positions } = buildFixture();
    const ranges = [...positionHitRanges(positions).values()];
    ranges.forEach(([from, to], i) => {
      expect(to - from).toBeGreaterThanOrEqual(1);
      if (i > 0) expect(from).toBeGreaterThanOrEqual(ranges[i - 1]![1]);
    });
  });

  it('distingue la tónica de la relativa por forma además de por color', () => {
    buildFixture({ relativeRootPc: 0 });
    const shapes = (selector: string) => container.querySelectorAll(selector).length;
    const relative = [...container.querySelectorAll('[data-note-shape="relative-root-square"]')];
    expect(relative.length).toBeGreaterThan(4);
    expect(shapes('[data-note-shape="root-ring"]')).toBeGreaterThan(4);
    expect(relative.every((el) => el.getAttribute('fill') === 'var(--led-red)')).toBe(true);
  });
});
