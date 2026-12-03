// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { ANALYSIS_WINDOW_SIZE, AnalysisFrontEnd } from '../dsp/frontend';
import { MPMDetector } from '../dsp/mpm';
import { midiToFrequency } from './notes';
import {
  INTONATION_TOLERANCE_CENTS,
  STABILITY_BUFFER_CAPACITY,
  StabilityRingBuffer,
  attackSustainSummary,
  intonationAdvice,
  octaveDeviationCents,
  stableReading,
  type PitchSample,
} from './intonation';

function synthesizeHarmonicFrames(
  freqHz: number,
  sampleRate = 48000,
  seconds = 1.5,
  targetHz?: number,
  attackCents = 0,
  attackSeconds = 0.08
): PitchSample[] {
  const frontEnd = new AnalysisFrontEnd(sampleRate);
  const detector = new MPMDetector(ANALYSIS_WINDOW_SIZE);
  const weights = [1, 0.75, 0.5, 0.3, 0.15];
  const totalSamples = Math.round(seconds * sampleRate);
  const frames: PitchSample[] = [];
  let phase = 0;

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const instCents = t < attackSeconds ? attackCents * (1 - t / attackSeconds) : 0;
    const instFreq = freqHz * Math.pow(2, instCents / 1200);
    phase += (2 * Math.PI * instFreq) / sampleRate;
    let sample = 0;
    for (let h = 0; h < weights.length; h++) {
      sample += weights[h]! * Math.sin((h + 1) * phase + 0.37 * (h + 1));
    }
    if (frontEnd.push(sample * 0.25)) {
      const detected = detector.detect(
        frontEnd.frame,
        frontEnd.analysisRate,
        targetHz
          ? {
              minFreq: Math.max(25, targetHz * Math.pow(2, -11.5 / 12)),
              maxFreq: Math.min(2000, targetHz * Math.pow(2, 5 / 12)),
              clarityThreshold: 0.92,
            }
          : undefined
      );
      frames.push({
        timeMs: t * 1000,
        frequency: detected.frequency,
        clarity: detected.clarity,
      });
    }
  }
  return frames;
}

describe('Octavación, estabilidad y diagnóstico armónico (Spec 026)', () => {
  it('octaveDeviationCents calcula +7.13 cents para 82.41 Hz vs 165.5 Hz y soporta referencia armónica', () => {
    const devOpen = octaveDeviationCents(82.41, 165.5);
    expect(devOpen).toBeCloseTo(7.13, 2);

    const devHarmonic = octaveDeviationCents(164.82, 165.5, 'harmonic');
    expect(devHarmonic).toBeCloseTo(7.13, 2);
  });

  it('intonationAdvice devuelve dirección correcta, tolerancia ±2 cents y recordatorio de aflojar', () => {
    expect(INTONATION_TOLERANCE_CENTS).toBe(2);

    const sharp = intonationAdvice(7.13);
    expect(sharp.direction).toBe('sharp');
    expect(sharp.saddleMove).toBe('back');
    expect(sharp.symbol).toBe('↑');
    expect(sharp.formattedCents).toBe('+7 cents');
    expect(sharp.detail.toLowerCase()).toContain('hacia atrás');
    expect(sharp.reminder.toLowerCase()).toContain('aflojá la cuerda');

    const flat = intonationAdvice(-5.2);
    expect(flat.direction).toBe('flat');
    expect(flat.saddleMove).toBe('forward');
    expect(flat.symbol).toBe('↓');
    expect(flat.formattedCents).toBe('−5 cents');
    expect(flat.detail.toLowerCase()).toContain('hacia adelante');

    for (const cents of [-2, -1.8, 0, 1.9, 2]) {
      const ok = intonationAdvice(cents);
      expect(ok.direction).toBe('ok');
      expect(ok.saddleMove).toBe('none');
      expect(ok.symbol).toBe('✓');
      expect(ok.headline).toBe('Octavación correcta');
    }
  });

  it('stableReading descarta los primeros 150 ms de ataque, baja claridad y picos aislados', () => {
    const samples: PitchSample[] = [];
    for (let t = 0; t <= 1300; t += 20) {
      if (t < 150) {
        // Ataque agudo (+20 cents) que debe descartarse
        samples.push({
          timeMs: t,
          frequency: 110 * Math.pow(2, 20 / 1200),
          clarity: 0.96,
        });
      } else if (t === 420 || t === 780) {
        // Picos aislados / falsos
        samples.push({ timeMs: t, frequency: 116.5, clarity: 0.95 });
      } else if (t === 500) {
        // Cuadro con claridad insuficiente
        samples.push({ timeMs: t, frequency: 120, clarity: 0.4 });
      } else {
        samples.push({ timeMs: t, frequency: 110.2, clarity: 0.95 });
      }
    }

    const res = stableReading(samples);
    expect(res).not.toBeNull();
    expect(res!.frequencyHz).toBeCloseTo(110.2, 2);

    // Ventana demasiado corta no alcanza lectura estable
    expect(stableReading(samples.slice(0, 15))).toBeNull();
  });

  it('attackSustainSummary resume la caída ataque → sustain de +6 a +1 cents', () => {
    const series = [
      { timeMs: 0, cents: 6.2 },
      { timeMs: 40, cents: 6.0 },
      { timeMs: 80, cents: 5.8 },
      { timeMs: 300, cents: 3.1 },
      { timeMs: 600, cents: 1.2 },
      { timeMs: 900, cents: 1.0 },
      { timeMs: 1200, cents: 0.9 },
    ];
    const summary = attackSustainSummary(series);
    expect(summary).not.toBeNull();
    expect(summary!.attackCents).toBe(6);
    expect(summary!.sustainCents).toBe(1);
    expect(summary!.dropCents).toBe(5);
    expect(summary!.text).toBe('Ataque +6 cents → sustain +1 cents (caída de 5 cents)');
  });

  it('StabilityRingBuffer mantiene capacidad fija preasignada y resume al terminar la nota', () => {
    const ring = new StabilityRingBuffer();
    expect(ring.capacity).toBe(STABILITY_BUFFER_CAPACITY);

    for (let i = 0; i < 310; i++) {
      const t = 1000 + i * 20;
      const cents = i < 8 ? 6 : 1;
      ring.push(t, 40, cents);
    }
    expect(ring.length).toBe(STABILITY_BUFFER_CAPACITY);
    const summary = ring.finishNote();
    expect(summary?.text).toBe('Ataque +6 cents → sustain +1 cents (caída de 5 cents)');
  });

  it('pipeline completo (AnalysisFrontEnd + MPMDetector) detecta +8 cents en traste 12 → hacia atrás', () => {
    const openTarget = midiToFrequency(40, 440); // E2 = 82.4069 Hz
    const fret12Target = openTarget * 2;
    const fret12Sharp = fret12Target * Math.pow(2, 8 / 1200);

    const openFrames = synthesizeHarmonicFrames(openTarget, 48000, 1.5, openTarget, 10, 0.08);
    const fret12Frames = synthesizeHarmonicFrames(fret12Sharp, 48000, 1.5, fret12Target, 10, 0.08);

    const openStable = stableReading(openFrames);
    const fret12Stable = stableReading(fret12Frames);

    expect(openStable).not.toBeNull();
    expect(fret12Stable).not.toBeNull();

    const dev = octaveDeviationCents(openStable!.frequencyHz, fret12Stable!.frequencyHz);
    const advice = intonationAdvice(dev);

    expect(dev).toBeCloseTo(8, 1);
    expect(advice.roundedCents).toBe(8);
    expect(advice.formattedCents).toBe('+8 cents');
    expect(advice.saddleMove).toBe('back');
    expect(advice.detail.toLowerCase()).toContain('hacia atrás');
  });
});
