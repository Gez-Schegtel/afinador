// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import {
  BEAT_UNIT_NAMES,
  BEAT_UNIT_PLURALS,
  BEAT_UNIT_SYMBOLS,
  DEFAULT_METRONOME_SETTINGS,
  DEFAULT_VOLUME,
  INITIAL_TAP_TEMPO,
  LEGACY_V1_METERS,
  MAX_BPM,
  MIN_BPM,
  MetronomeTimeline,
  buildBarPattern,
  clampBpm,
  classifyMeter,
  cyclePulseAccent,
  defaultAccentsFor,
  groupingsFor,
  meterSpecFromSettings,
  recordTap,
  resolveMetronomeSettings,
  subdivisionOptionsFor,
  unitSeconds,
  validateCustomGrouping,
  type MetronomeSettings,
} from './meters';

const settings = (over: Partial<MetronomeSettings>): MetronomeSettings => ({
  ...DEFAULT_METRONOME_SETTINGS,
  ...over,
});

describe('Clasificación, agrupaciones y acentos (Spec 017)', () => {
  it('classifyMeter cubre todos los casos de §2.1 y casos borde', () => {
    expect(classifyMeter(7, 4)).toMatchObject({ kind: 'simple', beatUnit: 'quarter' });
    expect(classifyMeter(6, 8)).toMatchObject({ kind: 'compound', beatUnit: 'dotted-quarter' });
    expect(classifyMeter(11, 8)).toMatchObject({ kind: 'irregular', beatUnit: 'eighth' });
    expect(classifyMeter(2, 2)).toMatchObject({ kind: 'simple', beatUnit: 'half' });
    expect(classifyMeter(6, 16)).toMatchObject({ kind: 'compound', beatUnit: 'dotted-eighth' });
    expect(classifyMeter(3, 8)).toMatchObject({ kind: 'compound', beatUnit: 'dotted-quarter' });
    expect(classifyMeter(3, 8, true)).toMatchObject({ kind: 'compound', beatUnit: 'eighth' });
    expect(classifyMeter(7, 16)).toMatchObject({ kind: 'irregular', beatUnit: 'sixteenth' });
    expect(classifyMeter(6, 16, true)).toMatchObject({ kind: 'compound', beatUnit: 'sixteenth' });

    // Casos borde §2.1
    expect(classifyMeter(2, 8)).toMatchObject({ kind: 'irregular', beatUnit: 'eighth' });
    expect(classifyMeter(4, 8)).toMatchObject({ kind: 'irregular', beatUnit: 'eighth' });
    expect(classifyMeter(1, 4)).toMatchObject({ kind: 'simple', beatUnit: 'quarter' });
    expect(classifyMeter(1, 8)).toMatchObject({ kind: 'irregular', beatUnit: 'eighth' });

    // 6 figuras definidas
    expect(BEAT_UNIT_SYMBOLS.half).toBe('𝅗𝅥');
    expect(BEAT_UNIT_SYMBOLS['dotted-eighth']).toBe('♪.');
    expect(BEAT_UNIT_SYMBOLS.sixteenth).toBe('𝅘𝅥𝅯');
    expect(BEAT_UNIT_NAMES.half).toBe('blanca');
    expect(BEAT_UNIT_PLURALS['dotted-quarter']).toBe('negras con puntillo');
    expect(BEAT_UNIT_PLURALS.quarter).toBe('negras');
    expect(BEAT_UNIT_PLURALS.eighth).toBe('corcheas');
    expect(BEAT_UNIT_PLURALS.sixteenth).toBe('semicorcheas');
  });

  it('groupingsFor genera cantidades y orden exactos en irregulares, compuestos y simples', () => {
    const g5 = groupingsFor(5, 8);
    expect(g5).toEqual([
      [2, 3],
      [3, 2],
    ]);

    const g7 = groupingsFor(7, 8);
    expect(g7).toEqual([
      [2, 2, 3],
      [2, 3, 2],
      [3, 2, 2],
    ]);

    const g11 = groupingsFor(11, 8);
    expect(g11).toHaveLength(9);
    for (const g of g11) {
      expect(g.reduce((a, b) => a + b, 0)).toBe(11);
      expect(g.every((n) => n === 2 || n === 3)).toBe(true);
    }

    const g13 = groupingsFor(13, 8);
    expect(g13).toHaveLength(16);
    for (const g of g13) {
      expect(g.reduce((a, b) => a + b, 0)).toBe(13);
    }

    // Casos borde irregulares y compuestos
    expect(groupingsFor(1, 8)).toEqual([[1]]);
    expect(groupingsFor(2, 8)).toEqual([[2]]);
    expect(groupingsFor(4, 8)).toEqual([[2, 2]]);
    expect(groupingsFor(3, 8)).toEqual([[3]]);
    expect(groupingsFor(6, 8)).toEqual([[3, 3]]);
    expect(groupingsFor(12, 8)).toEqual([[3, 3, 3, 3]]);

    // Simples: preajustes en 2, 3 y 4
    expect(groupingsFor(5, 4)).toEqual([
      [2, 3],
      [3, 2],
    ]);
    const g74 = groupingsFor(7, 4);
    expect(g74).toContainEqual([4, 3]);
    expect(g74).toContainEqual([3, 4]);
    expect(g74).toContainEqual([2, 2, 3]);
    expect(groupingsFor(6, 4)).toContainEqual([3, 3]);
    expect(groupingsFor(6, 4)).toContainEqual([2, 2, 2]);
    // Simple grande acotado y exacto
    const g32 = groupingsFor(32, 4);
    expect(g32.length).toBeGreaterThan(0);
    for (const g of g32) {
      expect(g.reduce((a, b) => a + b, 0)).toBe(32);
    }
  });

  it('validateCustomGrouping valida «3+3+2+3» en 11/8 y lo rechaza en 12/8', () => {
    expect(validateCustomGrouping('3+3+2+3', 11)).toEqual({
      ok: true,
      grouping: [3, 3, 2, 3],
    });
    expect(validateCustomGrouping('3 + 3 + 2 + 3', 11)).toEqual({
      ok: true,
      grouping: [3, 3, 2, 3],
    });
    expect(validateCustomGrouping('3+3+2+3', 12).ok).toBe(false);
    expect(validateCustomGrouping('5+2', 7).ok).toBe(false);
    expect(validateCustomGrouping('0+4', 4).ok).toBe(false);
    expect(validateCustomGrouping('', 4).ok).toBe(false);
    expect(validateCustomGrouping('abc', 4).ok).toBe(false);
  });

  it('7/4 con agrupación 4+3 asigna fuerte en 1, fuerte suave (group) en 5 y normal en el resto', () => {
    const accents = defaultAccentsFor({
      numerator: 7,
      denominator: 4,
      grouping: [4, 3],
      countSmallUnit: false,
    });
    expect(accents).toEqual(['strong', 'normal', 'normal', 'normal', 'group', 'normal', 'normal']);

    const pattern = buildBarPattern(
      settings({
        numerator: 7,
        denominator: 4,
        grouping: [4, 3],
        accents,
      })
    );
    expect(pattern.slots.map((s) => s.kind)).toEqual([
      'accent',
      'beat',
      'beat',
      'beat',
      'group',
      'beat',
      'beat',
    ]);
  });

  it('4/4 con tresillos genera 12 clics por compás en instantes k · (60 / (3 · BPM))', () => {
    const bpm = 120;
    const s = settings({
      numerator: 4,
      denominator: 4,
      subdivision: 'triplets',
      bpm,
    });
    const pattern = buildBarPattern(s);
    expect(pattern.unitsPerBar).toBe(12);
    expect(pattern.slots.filter((sl) => sl.kind !== null)).toHaveLength(12);

    const timeline = new MetronomeTimeline(s, 0);
    const barSeconds = 4 * (60 / bpm);
    const clicks = timeline.collectUntil(barSeconds - 1e-9);
    expect(clicks).toHaveLength(12);
    clicks.forEach((c, k) => {
      expect(c.time).toBeCloseTo(k * (60 / (3 * bpm)), 12);
      expect(c.audible).toBe(true);
      if (k === 0) expect(c.kind).toBe('accent');
      else if (k % 3 === 0) expect(c.kind).toBe('beat');
      else expect(c.kind).toBe('subdivision');
    });

    // Opciones de subdivisión según §2.4
    expect(
      subdivisionOptionsFor({ numerator: 4, denominator: 4, grouping: [], countSmallUnit: false })
    ).toEqual(['none', 'eighths', 'triplets', 'sixteenths', 'sextuplets']);
    expect(
      subdivisionOptionsFor({ numerator: 6, denominator: 8, grouping: [3, 3], countSmallUnit: false })
    ).toEqual(['none', 'eighths']);
    expect(
      subdivisionOptionsFor({ numerator: 3, denominator: 8, grouping: [3], countSmallUnit: true })
    ).toEqual(['none', 'sixteenths']);
    expect(
      subdivisionOptionsFor({ numerator: 7, denominator: 8, grouping: [2, 2, 3], countSmallUnit: true })
    ).toEqual(['none', 'sixteenths']);
  });
});

describe('Patrones equivalentes a Spec 004 en el modelo v2', () => {
  it('4/4 simple sin subdivisión y con/sin acento en el primer tiempo', () => {
    const p = buildBarPattern(settings({ numerator: 4, denominator: 4 }));
    expect(p.unitsPerBar).toBe(4);
    expect(p.slots.map((s) => s.kind)).toEqual(['accent', 'beat', 'beat', 'beat']);

    const noAccent = buildBarPattern(
      settings({
        numerator: 4,
        denominator: 4,
        accents: ['normal', 'normal', 'normal', 'normal'],
      })
    );
    expect(noAccent.slots.map((s) => s.kind)).toEqual(['beat', 'beat', 'beat', 'beat']);
    expect(unitSeconds(meterSpecFromSettings(settings({ numerator: 4, denominator: 4 })), 120)).toBe(
      0.5
    );
  });

  it('6/8 a ♩. = 60: dos pulsos de negra con puntillo y corcheas de 1/3 s', () => {
    const s = settings({
      numerator: 6,
      denominator: 8,
      grouping: [3, 3],
      accents: ['strong', 'normal'],
      subdivision: 'eighths',
    });
    const spec = meterSpecFromSettings(s);
    const p = buildBarPattern(s);
    expect(p.unitsPerBar).toBe(6);
    expect(p.slots.map((sl) => sl.kind)).toEqual([
      'accent',
      'subdivision',
      'subdivision',
      'beat',
      'subdivision',
      'subdivision',
    ]);
    expect(unitSeconds(spec, 60)).toBeCloseTo(1 / 3, 12);
    expect(unitSeconds(spec, 60) * 3).toBeCloseTo(1, 12);

    const plain = buildBarPattern({ ...s, subdivision: 'none' });
    expect(plain.slots.filter((sl) => sl.kind !== null)).toHaveLength(2);
  });

  it('7/8 2+2+3, 2+3+2 y 3+2+2 a ♪ = 210', () => {
    const starts = (grouping: readonly number[]) =>
      buildBarPattern(
        settings({
          numerator: 7,
          denominator: 8,
          grouping,
          accents: ['strong', 'normal', 'normal'],
          subdivision: 'eighths',
        })
      )
        .slots.filter((sl) => sl.isPulseStart)
        .map((sl) => sl.unit + 1);

    expect(starts([2, 2, 3])).toEqual([1, 3, 5]);
    expect(starts([2, 3, 2])).toEqual([1, 3, 6]);
    expect(starts([3, 2, 2])).toEqual([1, 4, 6]);
    expect(
      unitSeconds({ numerator: 7, denominator: 8, grouping: [2, 2, 3], countSmallUnit: false }, 210)
    ).toBeCloseTo(60 / 210, 12);
  });
});

describe('Pulsos en silencio, subida progresiva y compases mudos (Spec 017)', () => {
  it('un pulso en silencio no genera clic audible pero sí evento visual', () => {
    const timeline = new MetronomeTimeline(
      settings({
        numerator: 4,
        denominator: 4,
        bpm: 120,
        accents: ['strong', 'mute', 'normal', 'normal'],
      }),
      0
    );
    const clicks = timeline.collectUntil(2 - 1e-9);
    expect(clicks).toHaveLength(4);
    expect(clicks[1]).toMatchObject({
      pulseIndex: 1,
      isPulseStart: true,
      audible: false,
      kind: null,
      time: 0.5,
    });
    expect(clicks.filter((c) => c.audible)).toHaveLength(3);
  });

  it('subida progresiva 60 → 80, +5 cada 2 compases cambia exacto en compases 3, 5, 7 y 9 y luego mantiene 80', () => {
    const timeline = new MetronomeTimeline(
      settings({
        numerator: 4,
        denominator: 4,
        bpm: 60,
        trainer: { enabled: true, from: 60, to: 80, step: 5, everyBars: 2 },
      }),
      0
    );

    const bpms = [60, 60, 65, 65, 70, 70, 75, 75, 80, 80, 80, 80];
    const barStarts: number[] = [];
    let t = 0;
    for (const b of bpms) {
      barStarts.push(t);
      t += 4 * (60 / b);
    }

    const clicks = timeline.collectUntil(t - 1e-9);
    expect(clicks).toHaveLength(12 * 4);

    bpms.forEach((expectedBpm, barIdx) => {
      const barClicks = clicks.filter((c) => c.barIndex === barIdx);
      expect(barClicks).toHaveLength(4);
      expect(barClicks[0]!.bpm).toBe(expectedBpm);
      expect(barClicks[0]!.time).toBeCloseTo(barStarts[barIdx]!, 10);
    });
  });

  it('compases mudos 2/1: los compases 1 y 2 suenan, el compás 3 calla manteniendo eventos visuales y el compás 4 vuelve a sonar', () => {
    const timeline = new MetronomeTimeline(
      settings({
        numerator: 4,
        denominator: 4,
        bpm: 120,
        gap: { enabled: true, playBars: 2, muteBars: 1 },
      }),
      0
    );
    const clicks = timeline.collectUntil(8 - 1e-9);
    expect(clicks).toHaveLength(16);

    const barClicks = (bar: number) => clicks.filter((c) => c.barIndex === bar);
    expect(barClicks(0).every((c) => c.audible && !c.barMuted)).toBe(true);
    expect(barClicks(1).every((c) => c.audible && !c.barMuted)).toBe(true);
    expect(barClicks(2).every((c) => !c.audible && c.barMuted && c.kind === null)).toBe(true);
    expect(barClicks(3).every((c) => c.audible && !c.barMuted)).toBe(true);
  });
});

describe('Línea de tiempo sin deriva (Spec 004 + Spec 017: 7/4 y 11/8)', () => {
  it('120 BPM en 4/4 durante 1000 clics: instantes exactos k · 0.5 s', () => {
    const timeline = new MetronomeTimeline(settings({ numerator: 4, denominator: 4, bpm: 120 }), 0);
    const clicks = timeline.collectUntil(500 - 1e-9);
    expect(clicks).toHaveLength(1000);
    clicks.forEach((c, k) => {
      expect(c.time).toBe(k * 0.5);
      expect(c.kind).toBe(k % 4 === 0 ? 'accent' : 'beat');
      expect(c.barIndex).toBe(Math.floor(k / 4));
    });
  });

  it('7/4 a 140 BPM durante 1000 clics: cero deriva acumulada', () => {
    const timeline = new MetronomeTimeline(
      settings({
        numerator: 7,
        denominator: 4,
        grouping: [4, 3],
        accents: ['strong', 'normal', 'normal', 'normal', 'group', 'normal', 'normal'],
        bpm: 140,
      }),
      0
    );
    const step = 60 / 140;
    const clicks = timeline.collectUntil(1000 * step - 1e-9);
    expect(clicks).toHaveLength(1000);
    clicks.forEach((c, k) => {
      expect(c.time).toBeCloseTo(k * step, 12);
      expect(c.barIndex).toBe(Math.floor(k / 7));
    });
  });

  it('11/8 (2+3+3+3 con subdivisión) a 220 BPM durante 1000 clics: cero deriva acumulada', () => {
    const timeline = new MetronomeTimeline(
      settings({
        numerator: 11,
        denominator: 8,
        grouping: [2, 3, 3, 3],
        accents: ['strong', 'normal', 'normal', 'normal'],
        subdivision: 'eighths',
        bpm: 220,
      }),
      0
    );
    const step = 60 / 220;
    const clicks = timeline.collectUntil(1000 * step - 1e-9);
    expect(clicks).toHaveLength(1000);
    clicks.forEach((c, k) => {
      expect(c.time).toBeCloseTo(k * step, 12);
      expect(c.barIndex).toBe(Math.floor(k / 11));
    });
  });

  it('un cambio de BPM se aplica desde el próximo clic sin saltos y un cambio estructural reinicia compás', () => {
    const timeline = new MetronomeTimeline(settings({ bpm: 60 }), 10);
    expect(timeline.collectUntil(12.5).map((c) => c.time)).toEqual([10, 11, 12]);
    timeline.update(settings({ bpm: 120 }), 12.6);
    const next = timeline.collectUntil(14.6);
    expect(next.map((c) => c.time)).toEqual([13, 13.5, 14, 14.5]);
    expect(next.map((c) => c.kind)).toEqual(['beat', 'accent', 'beat', 'beat']);

    const t2 = new MetronomeTimeline(settings({ numerator: 4, denominator: 4, bpm: 60 }), 0);
    t2.collectUntil(1.5);
    t2.update(
      settings({ numerator: 3, denominator: 4, accents: ['strong', 'normal', 'normal'], bpm: 60 }),
      1.2
    );
    const restarted = t2.collectUntil(5.5);
    expect(restarted.map((c) => c.kind)).toEqual(['accent', 'beat', 'beat', 'accent']);
    expect(restarted[0]!.time).toBe(2);
  });
});

describe('Validación y migración v1 → v2 (Spec 017)', () => {
  it('acota el BPM y normaliza valores inválidos a v2 por defecto', () => {
    expect(clampBpm(10)).toBe(MIN_BPM);
    expect(clampBpm(999)).toBe(MAX_BPM);
    expect(clampBpm(120.4)).toBe(120);
    expect(resolveMetronomeSettings(null)).toEqual(DEFAULT_METRONOME_SETTINGS);
    expect(resolveMetronomeSettings(null).volume).toBe(DEFAULT_VOLUME);

    const invalidMeterV1 = resolveMetronomeSettings({ meterId: '13/8' });
    expect(invalidMeterV1.numerator).toBe(4);
    expect(invalidMeterV1.denominator).toBe(4);

    const brokenIrregular = resolveMetronomeSettings({
      meterId: '7/8',
      groupingIndex: 5,
      bpm: 'x',
      accentFirst: false,
      subdivision: true,
    });
    expect(brokenIrregular).toEqual({
      ...DEFAULT_METRONOME_SETTINGS,
      numerator: 7,
      denominator: 8,
      grouping: [2, 2, 3],
      accents: ['normal', 'normal', 'normal'],
      subdivision: 'eighths',
    });
  });

  it('migra los 9 compases v1 con todas sus agrupaciones sin cambio de sonido', () => {
    const simulateV1 = (
      meterId: (typeof LEGACY_V1_METERS)[number]['id'],
      groupingIndex: number,
      accentFirst: boolean,
      subdivision: boolean,
      bpm: number
    ) => {
      const legacy = LEGACY_V1_METERS.find((m) => m.id === meterId)!;
      const grouping = legacy.groupings[groupingIndex]!;
      const uSec = legacy.kind === 'compound' ? 60 / (3 * bpm) : 60 / bpm;
      const subdivide = legacy.kind !== 'simple' && subdivision;
      const events: { time: number; kind: string }[] = [];
      for (let bar = 0; bar < 2; bar++) {
        let unit = 0;
        grouping.forEach((len) => {
          for (let i = 0; i < len; i++) {
            const kind =
              i === 0
                ? unit === 0 && accentFirst
                  ? 'accent'
                  : 'beat'
                : subdivide
                  ? 'subdivision'
                  : null;
            if (kind !== null) {
              events.push({
                time: (bar * grouping.reduce((a, b) => a + b, 0) + unit) * uSec,
                kind,
              });
            }
            unit++;
          }
        });
      }
      return events;
    };

    for (const legacy of LEGACY_V1_METERS) {
      for (let groupingIndex = 0; groupingIndex < legacy.groupings.length; groupingIndex++) {
        for (const accentFirst of [true, false]) {
          for (const subdivision of [true, false]) {
            const bpm = 115;
            const migrated = resolveMetronomeSettings({
              bpm,
              meterId: legacy.id,
              groupingIndex,
              accentFirst,
              subdivision,
            });
            expect(migrated.v).toBe(2);
            expect(migrated.numerator).toBe(legacy.numerator);
            expect(migrated.denominator).toBe(legacy.denominator);

            const pattern = buildBarPattern(migrated);
            const timeline = new MetronomeTimeline(migrated, 0);
            const uSec = unitSeconds(meterSpecFromSettings(migrated), bpm, migrated.subdivision);
            const horizon = 2 * pattern.unitsPerBar * uSec - 1e-9;
            const v2Clicks = timeline.collectUntil(horizon).map((c) => ({
              time: c.time,
              kind: c.kind,
            }));

            const expectedV1 = simulateV1(legacy.id, groupingIndex, accentFirst, subdivision, bpm);
            expect(
              v2Clicks,
              `${legacy.id} g=${groupingIndex} af=${accentFirst} sub=${subdivision}`
            ).toHaveLength(expectedV1.length);
            v2Clicks.forEach((c, idx) => {
              expect(c.kind).toBe(expectedV1[idx]!.kind);
              expect(c.time).toBeCloseTo(expectedV1[idx]!.time, 12);
            });
          }
        }
      }
    }
  });
});

describe('Tap tempo y rotación de acentos (Spec 017, etapa 2)', () => {
  it('toques cada 500 ms dan 120 BPM y una pausa > 2 s reinicia la cuenta', () => {
    let tap = INITIAL_TAP_TEMPO;
    tap = recordTap(tap, 0);
    expect(tap.bpm).toBeNull();

    tap = recordTap(tap, 500);
    expect(tap.bpm).toBe(120);

    tap = recordTap(tap, 1000);
    expect(tap.bpm).toBe(120);

    tap = recordTap(tap, 1500);
    expect(tap.bpm).toBe(120);

    // Cambia a 250 ms (240 BPM): al completar 4 intervalos nuevos, olvida los de 500 ms.
    tap = recordTap(tap, 1750);
    tap = recordTap(tap, 2000);
    tap = recordTap(tap, 2250);
    tap = recordTap(tap, 2500);
    expect(tap.bpm).toBe(240);

    // Pausa > 2000 ms reinicia el contador sin promediar contra el toque previo.
    tap = recordTap(tap, 4501);
    expect(tap.bpm).toBeNull();
    expect(tap.timestamps).toEqual([4501]);

    tap = recordTap(tap, 5101); // 600 ms -> 100 BPM
    expect(tap.bpm).toBe(100);

    // Recorta al rango 30-300 BPM.
    let fast = recordTap(INITIAL_TAP_TEMPO, 0);
    fast = recordTap(fast, 100); // 600 BPM -> 300
    expect(fast.bpm).toBe(MAX_BPM);

    let slow = recordTap(INITIAL_TAP_TEMPO, 0);
    slow = recordTap(slow, 2000); // 30 BPM
    expect(slow.bpm).toBe(MIN_BPM);
  });

  it('rota el acento de pulso fuerte → normal → silencio → fuerte (y group → normal)', () => {
    expect(cyclePulseAccent('strong')).toBe('normal');
    expect(cyclePulseAccent('normal')).toBe('mute');
    expect(cyclePulseAccent('mute')).toBe('strong');
    expect(cyclePulseAccent('group')).toBe('normal');
  });
});
