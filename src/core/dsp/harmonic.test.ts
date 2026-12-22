// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { DetectionController } from './detection-controller';
import { WindowedDtft } from './dtft';
import { AnalysisFrontEnd, ANALYSIS_HOP_SIZE, ANALYSIS_WINDOW_SIZE } from './frontend';
import { HarmonicAnalyzer } from './harmonic';
import { MPMDetector } from './mpm';

/**
 * Spec 044 §9: guitarra eléctrica desenchufada frente al celular, como en el video del 22/12/2026.
 * El ruido grave de la sala (debajo de ~400 Hz) queda muy por encima de la nota y tapa los primeros
 * armónicos; los de más arriba sobresalen de su propio entorno.
 */
const SR = 48000;
const GUITAR_HZ = [82.407, 110, 146.832, 195.998, 246.942, 329.628];
const cents = (hz: number, ref: number) => 1200 * Math.log2(hz / ref);

function uniformNoise(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return (s / 4294967296) * 2 - 1;
  };
}

/** Ruido de sala: retumbe por debajo de ~200 Hz (24 dB/octava) más un fondo parejo. */
function room(n: number, rumbleRms: number, floorRms: number, seed = 3): Float32Array {
  const next = uniformNoise(seed);
  const out = new Float32Array(n);
  const a = 1 - Math.exp((-2 * Math.PI * 200) / SR);
  const state = [0, 0, 0, 0];
  let energy = 0;
  for (let i = 0; i < n; i++) {
    let v = next();
    for (let p = 0; p < 4; p++) v = state[p]! += a * (v - state[p]!);
    out[i] = v;
    energy += v * v;
  }
  const gain = rumbleRms / Math.sqrt(energy / n);
  for (let i = 0; i < n; i++) out[i] = out[i]! * gain + floorRms * Math.sqrt(3) * next();
  return out;
}

interface StringTone {
  readonly hz: number;
  readonly inharmonicity: number;
  /** Amplitud del armónico k. */
  readonly level: (k: number) => number;
  /** Amplitud, relativa al armónico, del parcial doble de las entorchadas (B/4). */
  readonly phantom?: number;
  readonly from?: number;
  readonly to?: number;
}

function addString(out: Float32Array, tone: StringTone): Float32Array {
  const start = Math.round((tone.from ?? 0) * SR);
  const end = Math.min(out.length, Math.round((tone.to ?? Infinity) * SR));
  const add = (hz: number, amplitude: number, phase: number) => {
    const w = (2 * Math.PI * hz) / SR;
    for (let i = start; i < end; i++) out[i] = out[i]! + amplitude * Math.sin(w * (i - start) + phase);
  };
  for (let k = 1; k <= 20; k++) {
    const partial = (b: number) => k * tone.hz * Math.sqrt(1 + b * k * k);
    if (partial(tone.inharmonicity) > 4500) break;
    add(partial(tone.inharmonicity), tone.level(k), k);
    if (tone.phantom && k >= 8) add(partial(tone.inharmonicity / 4), tone.level(k) * tone.phantom, 2 * k);
  }
  return out;
}

/** Lecturas crudas del camino del worklet (sin estabilizador), desde el segundo cuadro lleno. */
function read(signal: Float32Array, strings: readonly number[] | null = null): { t: number; hz: number | null }[] {
  const frontEnd = new AnalysisFrontEnd(SR);
  const detector = new MPMDetector(ANALYSIS_WINDOW_SIZE);
  const controller = new DetectionController();
  if (strings) controller.setStrings(strings);
  const readings: { t: number; hz: number | null }[] = [];
  for (let i = 0; i < signal.length; i++) {
    if (!frontEnd.push(signal[i]!)) continue;
    const result = detector.detect(frontEnd.frame, frontEnd.analysisRate, controller.options());
    controller.observe(result, frontEnd.frame, ANALYSIS_HOP_SIZE);
    readings.push({ t: (i + 1) / SR, hz: result.frequency });
  }
  return readings;
}

/** Amplitudes de una cuerda floja en graves: crece con la frecuencia y cae desde ~1,5 kHz. */
const thinString = (hz: number) => (k: number) => 0.00045 * Math.min(1, (k * hz) / 500) * Math.min(1, 1500 / (k * hz));

describe('reconocimiento por armónicos con ruido grave de sala', () => {
  for (const [name, hz, inharmonicity, phantom] of [
    ['1.ª (Mi4)', 329.628, 0.4e-4, 0],
    ['2.ª (Si3)', 246.942, 0.4e-4, 0],
    ['3.ª (Sol3)', 195.998, 1e-4, 0.4],
    ['4.ª (Re3)', 146.832, 0.5e-4, 0.4],
    ['5.ª (La2)', 110, 0.8e-4, 0.4],
    ['6.ª (Mi2)', 82.407, 1.3e-4, 0.4],
  ] as const) {
    it(`lee la ${name} con un retumbe 12 dB más fuerte que la cuerda, en Cromático y en Cuerdas`, () => {
      const tuned = hz * Math.pow(2, 7 / 1200);
      const signal = room(1.2 * SR, 0.004, 3e-5);
      addString(signal, { hz: tuned, inharmonicity, phantom, level: thinString(hz) });
      for (const strings of [null, GUITAR_HZ]) {
        const readings = read(signal, strings).filter((r) => r.t > 0.25);
        const right = readings.filter((r) => r.hz !== null && Math.abs(cents(r.hz, tuned)) < 6);
        expect(right.length / readings.length).toBeGreaterThan(0.95);
      }
    });
  }

  it('lee igual con el micrófono 30 dB más bajo: el ruido parejo ya no sube el límite de volumen', () => {
    const signal = addString(room(1.2 * SR, 0.004, 3e-5), { hz: 195.998, inharmonicity: 1e-4, phantom: 0.4, level: thinString(195.998) });
    const readings = read(signal.map((v) => v * 0.03)).filter((r) => r.t > 0.25);
    const right = readings.filter((r) => r.hz !== null && Math.abs(cents(r.hz, 195.998)) < 6);
    expect(right.length / readings.length).toBeGreaterThan(0.95);
  });

  it('un zumbido eléctrico débil (50 o 60 Hz y su doble) no se muestra como nota; una cuerda igual de débil, sí', () => {
    const steady = (hz: number) =>
      addString(room(2 * SR, 2e-5, 1e-5), { hz, inharmonicity: 0, level: (k) => 4e-4 / k });
    for (const hz of [50, 60, 100, 120]) {
      expect(read(steady(hz)).filter((r) => r.t > 0.25 && r.hz !== null), `${hz} Hz`).toHaveLength(0);
    }
    expect(read(steady(110)).filter((r) => r.t > 0.25).every((r) => r.hz !== null && Math.abs(cents(r.hz, 110)) < 3)).toBe(true);
  }, 90_000);

  it('cuerdas de bajo (Si0 a Sol2) sin fundamental en el micrófono: sin octavas de más', () => {
    for (const hz of [30.868, 41.203, 55, 73.416, 97.999]) {
      const signal = addString(room(1.2 * SR, 0.0005, 3e-5), {
        hz,
        inharmonicity: 0.5e-4,
        level: (k) => (0.01 * Math.min(1, ((k * hz) / 150) ** 2)) / k,
      });
      const readings = read(signal).filter((r) => r.t > 0.25);
      const right = readings.filter((r) => r.hz !== null && Math.abs(cents(r.hz, hz)) < 6);
      expect(right.length / readings.length, `${hz} Hz`).toBeGreaterThan(0.95);
    }
  }, 90_000);

  it('sin nota no inventa lecturas: 4 s de retumbe y 4 s de fondo parejo', () => {
    for (const signal of [room(4 * SR, 0.004, 3e-5), room(4 * SR, 1e-5, 0.002)]) {
      for (const strings of [null, GUITAR_HZ]) {
        expect(read(signal, strings).filter((r) => r.hz !== null).length).toBeLessThanOrEqual(1);
      }
    }
  }, 90_000);

  it('al tocar la 1.ª con la 2.ª todavía sonando pasa a la nueva en menos de 0,3 s, también en Cuerdas', () => {
    const signal = room(2 * SR, 0.002, 3e-5);
    const quieter = thinString(246.942);
    addString(signal, { hz: 246.942, inharmonicity: 0.4e-4, level: (k) => 0.35 * quieter(k) });
    addString(signal, { hz: 329.628, inharmonicity: 0.4e-4, level: thinString(329.628), from: 1 });
    for (const strings of [null, GUITAR_HZ]) {
      const readings = read(signal, strings);
      const before = readings.filter((r) => r.t > 0.4 && r.t < 1);
      const after = readings.filter((r) => r.t > 1.3);
      expect(before.every((r) => r.hz !== null && Math.abs(cents(r.hz, 246.942)) < 5)).toBe(true);
      expect(after.every((r) => r.hz !== null && Math.abs(cents(r.hz, 329.628)) < 5)).toBe(true);
    }
  }, 90_000);

  it('una nota que se corta deja de leerse en menos de 0,3 s aunque siga el ruido', () => {
    const signal = addString(room(2 * SR, 0.004, 3e-5), {
      hz: 195.998,
      inharmonicity: 1e-4,
      level: thinString(195.998),
      to: 1,
    });
    const after = read(signal).filter((r) => r.t > 1.3);
    expect(after.filter((r) => r.hz !== null)).toHaveLength(0);
  });
});

describe('HarmonicAnalyzer', () => {
  const N = ANALYSIS_WINDOW_SIZE;
  const frameOf = (amplitudes: readonly number[], hz: number, inharmonicity = 0) => {
    const frame = new Float64Array(N);
    const next = uniformNoise(9);
    for (let i = 0; i < N; i++) {
      let v = 1e-5 * next();
      amplitudes.forEach((a, h) => {
        const k = h + 1;
        v += a * Math.sin((2 * Math.PI * k * hz * Math.sqrt(1 + inharmonicity * k * k) * i) / SR + k);
      });
      frame[i] = v;
    }
    return frame;
  };
  const analyze = (analyzer: HarmonicAnalyzer, frame: Float64Array, min = 25, max = 2000) => {
    const dtft = new WindowedDtft(N);
    dtft.load(frame);
    return analyzer.analyze(dtft, SR, min, max) ? analyzer.frequency : null;
  };

  it('no sube ni baja una octava: fundamental ausente, armónicos pares dominantes o faltantes por la púa', () => {
    const spectra: Record<string, number[]> = {
      'sin fundamental': [0, 0.5, 1, 0.8, 0.6, 0.5, 0.4, 0.3],
      'pares dominantes': [0.2, 1, 0.2, 1, 0.2, 0.8, 0.2, 0.6],
      'púa en 1/4 (sin 4.º ni 8.º)': [1, 0.8, 0.6, 0, 0.4, 0.3, 0.2, 0],
    };
    for (const [name, spectrum] of Object.entries(spectra)) {
      for (const hz of [82.407, 110, 195.998, 329.628]) {
        const found = analyze(new HarmonicAnalyzer(N), frameOf(spectrum.map((a) => a * 0.01), hz));
        expect(found, `${name}, ${hz} Hz`).not.toBeNull();
        expect(Math.abs(cents(found!, hz)), `${name}, ${hz} Hz`).toBeLessThan(0.1);
      }
    }
  });

  it('corrige la inarmonicidad: menos de 0,5 cents en un Mi2 con B = 1,3·10⁻⁴ sin fundamental', () => {
    const found = analyze(new HarmonicAnalyzer(N), frameOf([0, 0, 0.3, 0.5, 1, 1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4], 82.407, 1.3e-4));
    // La altura de la cuerda es f0 (no f1 = f0·√(1 + B), 0,1 cents más aguda).
    expect(Math.abs(cents(found!, 82.407))).toBeLessThan(0.5);
  });

  it('devuelve false con menos de 3 armónicos y fuera del rango pedido', () => {
    expect(analyze(new HarmonicAnalyzer(N), frameOf([0.01, 0.005], 440))).toBeNull();
    const a2 = frameOf([1, 0.8, 0.6, 0.5, 0.4, 0.3].map((a) => a * 0.01), 110);
    expect(analyze(new HarmonicAnalyzer(N), a2)).toBeCloseTo(110, 2);
    expect(analyze(new HarmonicAnalyzer(N), a2, 60, 100)).toBeNull();
  });

  it('reset() olvida la nota seguida y la inarmonicidad aprendida', () => {
    const used = new HarmonicAnalyzer(N);
    const stiff = frameOf([1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3].map((a) => a * 0.01), 82.407, 3e-4);
    for (let i = 0; i < 30; i++) analyze(used, stiff);
    used.reset();
    const plain = frameOf([1, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3].map((a) => a * 0.01), 84);
    expect(analyze(used, plain)).toBe(analyze(new HarmonicAnalyzer(N), plain));
  });
});
