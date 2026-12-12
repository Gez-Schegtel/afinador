// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Arco del afinador en pantallas chicas (Spec 042, captura del usuario del 12/12/2026): con el arco
 * chico las 41 rayitas quedaban apiñadas y los números de arriba (−10, 0, +10) salían cortados.
 */
import { describe, expect, it } from 'vitest';
import { arcRadiusFor, fineScaleLabels, ledCountForRadius } from './TunerGauge';

describe('Arco del afinador según su tamaño', () => {
  it('usa 41 LEDs con el arco grande y menos cuando se achica, siempre con uno en el centro', () => {
    expect(ledCountForRadius(150)).toBe(41);
    expect(ledCountForRadius(80)).toBe(21);
    expect(ledCountForRadius(40)).toBe(11);
    for (let r = 10; r <= 200; r += 5) {
      const count = ledCountForRadius(r);
      expect(count % 2, `radio ${r}`).toBe(1);
    }
  });

  it('deja al menos 8 px entre LEDs desde un radio de 40 px', () => {
    for (let r = 40; r <= 200; r += 5) {
      const count = ledCountForRadius(r);
      const arcLength = r * 2 * ((68 * Math.PI) / 180);
      expect(arcLength / (count - 1), `radio ${r}`).toBeGreaterThanOrEqual(8);
    }
  });

  it('el radio deja lugar arriba para los números de la escala', () => {
    for (const [w, h] of [[388, 205], [336, 120], [336, 84], [300, 96]] as const) {
      const r = arcRadiusFor(w, h);
      const cy = h * 0.9;
      // Los números van a radio + 21 px del centro; media línea de texto (≈ 6 px) tiene que entrar.
      expect(cy - (r + 21) - 6, `${w}×${h}`).toBeGreaterThanOrEqual(0);
      expect(r).toBeLessThanOrEqual(w * 0.44);
    }
    // Con lugar de sobra, el tamaño de siempre.
    expect(arcRadiusFor(388, 205)).toBeCloseTo(Math.min(388 * 0.44, 205 * 0.76, 205 * 0.9 - 29));
  });

  it('con el arco chico no muestra ±10, que se enciman con el 0', () => {
    expect(fineScaleLabels(120)).toEqual([-50, -30, -10, 0, 10, 30, 50]);
    expect(fineScaleLabels(60)).toEqual([-50, -30, 0, 30, 50]);
  });
});
