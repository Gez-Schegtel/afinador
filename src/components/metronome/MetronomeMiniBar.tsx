// SPDX-License-Identifier: GPL-3.0-or-later
import { routeToHash, sectionRoute, type SectionId } from '../../navigation/routes';
import { useMetronome } from '../../shell/MetronomeContext';
import { MetronomeBeatLed } from './MetronomeBeatLed';

const METRONOME_HASH = routeToHash(sectionRoute('metronome'));

/**
 * Barra mínima del metrónomo (Spec 027 §2.2): aparece solo mientras suena fuera de su sección,
 * con el tempo, el compás, un enlace a la sección y «Detener». La región `aria-live` existe siempre
 * para que el aviso «El metrónomo sigue sonando» se anuncie una sola vez al aparecer la barra.
 */
export function MetronomeMiniBar({ section }: { readonly section: SectionId }) {
  const { running, settings, stop } = useMetronome();
  const visible = running && section !== 'metronome';

  return (
    <>
      <p className="visually-hidden" aria-live="polite">
        {visible ? 'El metrónomo sigue sonando' : ''}
      </p>
      {visible && (
        <div className="metronome-mini-bar" role="region" aria-label="Metrónomo en marcha">
          <a className="metronome-mini-link" href={METRONOME_HASH}>
            <MetronomeBeatLed />
            <span>
              Metrónomo · {settings.bpm} BPM · {settings.numerator}/{settings.denominator}
            </span>
          </a>
          <button type="button" className="chip-btn metronome-mini-stop" onClick={stop}>
            <span aria-hidden="true">■</span> Detener
          </button>
        </div>
      )}
    </>
  );
}

/**
 * Estado del metrónomo dentro de la pestaña «Metrónomo» de la navegación (Spec 027 §2.1): LED de
 * pulso y, para lectores de pantalla, «sonando a N BPM» como parte del nombre del enlace.
 */
export function MetronomeNavStatus() {
  const { running, settings } = useMetronome();
  if (!running) return null;
  return (
    <>
      <MetronomeBeatLed className="is-in-nav" />
      <span className="visually-hidden">(sonando a {settings.bpm} BPM)</span>
    </>
  );
}
