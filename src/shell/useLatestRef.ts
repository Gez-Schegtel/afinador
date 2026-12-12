// SPDX-License-Identifier: GPL-3.0-or-later
import { useLayoutEffect, useRef, type RefObject } from 'react';

/**
 * Ref que siempre guarda el último valor confirmado, para leerlo desde callbacks
 * externos (eventos de alphaTab, temporizadores) sin volver a suscribirlos.
 * Se actualiza en un efecto de layout y no durante el render (regla `react/refs`):
 * los efectos pasivos y los manejadores de eventos ya ven el valor nuevo.
 */
export function useLatestRef<T>(value: T): RefObject<T> {
  const ref = useRef(value);
  useLayoutEffect(() => {
    ref.current = value;
  });
  return ref;
}
