// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * El motor de partituras contesta cada salto de posición con un aviso que llega tarde. Si mientras
 * tanto se pidió otro salto, el aviso viejo pisaba la posición nueva y se perdía un compás. Esta clase
 * recuerda los saltos pedidos y dice qué avisos valen. Pura: el reloj lo pasa quien la usa.
 */

/** Diferencia en ticks entre lo pedido y lo que contesta el motor, que convierte a milisegundos y vuelve. */
const ROUNDING_TICKS = 10;

/** Si el motor no contesta en este tiempo, se deja de esperar. */
export const SEEK_ECHO_TIMEOUT_MS = 1000;

export class SeekGuard {
  private pending: number[] = [];
  private lastRequestMs = 0;

  /** Anota un salto. Se llama antes de pedírselo al motor. */
  request(tick: number, nowMs: number): void {
    this.pending.push(tick);
    this.lastRequestMs = nowMs;
  }

  /** `false` si el aviso es anterior al último salto pedido y no debe mover la posición. */
  accepts(event: { readonly currentTick: number; readonly isSeek: boolean }, nowMs: number): boolean {
    if (this.pending.length === 0) return true;
    if (nowMs - this.lastRequestMs > SEEK_ECHO_TIMEOUT_MS) {
      this.reset();
      return true;
    }
    if (!event.isSeek) return false;
    // El motor contesta en el orden en que se le pidió.
    const answered = this.pending.findIndex((tick) => Math.abs(tick - event.currentTick) <= ROUNDING_TICKS);
    if (answered < 0) return true;
    this.pending = this.pending.slice(answered + 1);
    return this.pending.length === 0;
  }

  reset(): void {
    this.pending = [];
  }
}
