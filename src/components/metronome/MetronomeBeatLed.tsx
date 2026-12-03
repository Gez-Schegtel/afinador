// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useRef } from 'react';
import { useMetronome } from '../../shell/MetronomeContext';
import { usePrefersReducedMotion } from '../../shell/usePrefersReducedMotion';

/** Duración del destello de cada pulso (ms). */
const FLASH_MS = 110;

/**
 * LED que destella con cada pulso del metrónomo (Spec 027 §2.1): ámbar en los pulsos y verde en el
 * tiempo acentuado. Se anima leyendo `getVisualClick()` en `requestAnimationFrame` y escribiendo
 * `data-lit` directo en el elemento, sin renders de React por pulso (`GEMINI.md` §3.1). Con
 * «reducir movimiento» queda encendido fijo. No se muestra con el metrónomo detenido.
 */
export function MetronomeBeatLed({ className = '' }: { readonly className?: string }) {
  const { running, getVisualClick } = useMetronome();
  const reducedMotion = usePrefersReducedMotion();
  const ledRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const led = ledRef.current;
    if (!led || !running || reducedMotion) return;
    let raf = 0;
    let lastKey = '';
    let litUntil = 0;
    const loop = (now: number) => {
      const click = getVisualClick();
      if (click) {
        const key = `${click.barIndex}:${click.unitInBar}`;
        if (key !== lastKey) {
          lastKey = key;
          if (click.isPulseStart && click.audible) {
            led.dataset.lit = click.kind === 'accent' ? 'accent' : 'beat';
            litUntil = now + FLASH_MS;
          }
        }
      }
      if (litUntil !== 0 && now >= litUntil) {
        delete led.dataset.lit;
        litUntil = 0;
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(raf);
      delete led.dataset.lit;
    };
  }, [running, reducedMotion, getVisualClick]);

  if (!running) return null;
  return (
    <span
      ref={ledRef}
      className={['metronome-beat-led', reducedMotion ? 'is-static' : '', className]
        .filter(Boolean)
        .join(' ')}
      aria-hidden="true"
    />
  );
}
