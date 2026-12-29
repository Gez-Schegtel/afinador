// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import { SEEK_ECHO_TIMEOUT_MS, SeekGuard } from './seek-guard';

const seek = (currentTick: number) => ({ currentTick, isSeek: true });
const playing = (currentTick: number) => ({ currentTick, isSeek: false });

describe('SeekGuard: saltos pedidos y avisos atrasados del motor', () => {
  it('sin saltos pendientes acepta todo', () => {
    const guard = new SeekGuard();
    expect(guard.accepts(playing(100), 0)).toBe(true);
    expect(guard.accepts(seek(3840), 0)).toBe(true);
  });

  it('ignora la respuesta de los saltos viejos y acepta la del último, con el redondeo del motor', () => {
    const guard = new SeekGuard();
    for (const tick of [3840, 7680, 11520]) guard.request(tick, 0);
    expect([3841, 7681, 11521].map((t) => guard.accepts(seek(t), 50))).toEqual([false, false, true]);
    expect(guard.accepts(playing(11600), 60)).toBe(true);
  });

  it('al ir y volver al mismo compás espera la última respuesta, no la primera que coincide', () => {
    const guard = new SeekGuard();
    for (const tick of [7680, 3840, 7680]) guard.request(tick, 0);
    expect([7681, 3841, 7681].map((t) => guard.accepts(seek(t), 50))).toEqual([false, false, true]);
  });

  it('mientras suena, ignora el avance anterior al salto', () => {
    const guard = new SeekGuard();
    guard.request(11520, 0);
    expect(guard.accepts(playing(500), 10)).toBe(false);
    expect(guard.accepts(seek(11520), 20)).toBe(true);
    expect(guard.accepts(playing(11530), 30)).toBe(true);
  });

  it('un movimiento que no pidió el salto se acepta (vuelta del bucle, toque en la partitura)', () => {
    const guard = new SeekGuard();
    guard.request(11520, 0);
    expect(guard.accepts(seek(0), 10)).toBe(true);
    expect(guard.accepts(seek(11520), 20)).toBe(true);
  });

  it('si el motor no contesta, deja de esperar; y se puede reiniciar', () => {
    const guard = new SeekGuard();
    guard.request(11520, 0);
    expect(guard.accepts(playing(500), SEEK_ECHO_TIMEOUT_MS)).toBe(false);
    expect(guard.accepts(playing(600), SEEK_ECHO_TIMEOUT_MS + 1)).toBe(true);
    guard.request(11520, 5000);
    guard.reset();
    expect(guard.accepts(playing(700), 5001)).toBe(true);
  });
});
