// SPDX-License-Identifier: GPL-3.0-or-later
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BEAT_UNIT_NAMES,
  BEAT_UNIT_PLURALS,
  BEAT_UNIT_SYMBOLS,
  LEGACY_V1_METERS,
  MAX_BPM,
  MIN_BPM,
  buildBarPattern,
  clampBpm,
  classifyMeter,
  formatGrouping,
  formatMeterId,
  groupingsFor,
  meterSpecFromSettings,
  pulseCountFor,
  type MeterDenominator,
  type MeterKind,
  type PulseAccent,
} from '../core/rhythm/meters';
import {
  HeaderActions,
  HeaderSubtitle,
  useSpaceShortcut,
} from '../shell/AppShell';
import { useMetronome } from '../shell/MetronomeContext';

const KIND_GROUP_LABELS: Readonly<Record<MeterKind, string>> = {
  simple: 'Simples (pulso de negra)',
  compound: 'Compuestos (pulso de negra con puntillo)',
  irregular: 'Irregulares / amalgama (pulso de corchea)',
};

const KIND_ORDER: readonly MeterKind[] = ['simple', 'compound', 'irregular'];

function parseLegacyMeterValue(value: string): {
  numerator: number;
  denominator: MeterDenominator;
} | null {
  const found = LEGACY_V1_METERS.find((m) => m.id === value);
  return found ? { numerator: found.numerator, denominator: found.denominator } : null;
}

/**
 * Sección Metrónomo (Spec 004; conexión mínima etapa 1 de Spec 017 sobre el modelo v2).
 * Los controles completos de compás libre, acentos por pulso, timbres y práctica llegan en etapa 2.
 */
export function MetronomeSection() {
  const metronome = useMetronome();
  const { settings, running, updateSettings, getVisualClick } = metronome;
  const spec = useMemo(() => meterSpecFromSettings(settings), [settings]);
  const classification = useMemo(
    () => classifyMeter(settings.numerator, settings.denominator, settings.countSmallUnit),
    [settings.numerator, settings.denominator, settings.countSmallUnit]
  );
  const pattern = useMemo(() => buildBarPattern(settings), [settings]);

  // Recuerda el tilde de «Subdivisión» de compuestos/irregulares al pasar temporalmente por simples.
  const compoundSubdivisionRef = useRef(
    classification.kind === 'simple' ? true : settings.subdivision !== 'none'
  );

  const [bpmInput, setBpmInput] = useState(String(settings.bpm));
  const [lit, setLit] = useState<number | null>(null);

  useSpaceShortcut(metronome.toggle);

  useEffect(() => {
    setBpmInput(String(settings.bpm));
  }, [settings.bpm]);

  // Indicador visual sincronizado con el reloj de audio (sin re-renders salvo al cambiar el clic).
  useEffect(() => {
    if (!running) {
      setLit(null);
      return;
    }
    let raf = 0;
    let lastKey = '';
    const loop = () => {
      const click = getVisualClick();
      const key = click ? `${click.barIndex}:${click.unitInBar}` : '';
      if (key !== lastKey) {
        lastKey = key;
        setLit(click ? click.unitInBar : null);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running, getVisualClick]);

  const commitBpm = () => {
    const parsed = Number.parseFloat(bpmInput.replace(',', '.'));
    if (Number.isFinite(parsed)) {
      const nextBpm = clampBpm(parsed);
      updateSettings({ bpm: nextBpm });
      setBpmInput(String(nextBpm));
    } else {
      setBpmInput(String(settings.bpm));
    }
  };

  const meterId = formatMeterId(settings.numerator, settings.denominator);
  const unitSymbol = BEAT_UNIT_SYMBOLS[classification.beatUnit];
  const pulseCount = pulseCountFor(spec);
  const irregularGroupings = useMemo(
    () =>
      classification.kind === 'irregular'
        ? groupingsFor(settings.numerator, settings.denominator)
        : [],
    [classification.kind, settings.numerator, settings.denominator]
  );
  const currentGroupingKey = formatGrouping(settings.grouping);
  const accentFirst = settings.accents[0] === 'strong';
  const hasLegacyOption = LEGACY_V1_METERS.some((m) => m.id === meterId);

  const handleMeterChange = (value: string) => {
    const parsed = parseLegacyMeterValue(value);
    if (!parsed) return;
    const nextClass = classifyMeter(parsed.numerator, parsed.denominator, false);
    const nextGroupings = groupingsFor(parsed.numerator, parsed.denominator);
    const nextGrouping =
      nextClass.kind === 'simple' ? [] : [...(nextGroupings[0] ?? [])];
    const nextPulseCount =
      nextClass.kind === 'simple'
        ? parsed.numerator
        : nextClass.kind === 'compound'
          ? parsed.numerator / 3
          : nextGrouping.length;
    const nextAccents: PulseAccent[] = Array.from({ length: nextPulseCount }, (_, idx) =>
      idx === 0 && accentFirst ? 'strong' : 'normal'
    );
    const nextSubdivision =
      nextClass.kind === 'simple'
        ? 'none'
        : compoundSubdivisionRef.current
          ? 'eighths'
          : 'none';

    updateSettings({
      numerator: parsed.numerator,
      denominator: parsed.denominator,
      grouping: nextGrouping,
      accents: nextAccents,
      countSmallUnit: false,
      subdivision: nextSubdivision,
    });
  };

  const handleGroupingClick = (grouping: readonly number[]) => {
    const nextAccents: PulseAccent[] = Array.from({ length: grouping.length }, (_, idx) =>
      idx === 0 && accentFirst ? 'strong' : 'normal'
    );
    updateSettings({ grouping: [...grouping], accents: nextAccents });
  };

  const handleAccentFirstChange = (checked: boolean) => {
    const nextAccents: PulseAccent[] = settings.accents.map((acc, idx) =>
      idx === 0 ? (checked ? 'strong' : 'normal') : acc
    );
    updateSettings({ accents: nextAccents });
  };

  const handleSubdivisionChange = (checked: boolean) => {
    compoundSubdivisionRef.current = checked;
    updateSettings({ subdivision: checked ? 'eighths' : 'none' });
  };

  return (
    <>
      <HeaderSubtitle>
        {running
          ? `${meterId} · ${unitSymbol} = ${settings.bpm}${metronome.wakeLocked ? ' · Pantalla activa' : ''}`
          : 'Compases simples, compuestos e irregulares'}
      </HeaderSubtitle>
      <HeaderActions>
        <span className="desktop-shortcut-hint">Espacio: Iniciar / Detener</span>
      </HeaderActions>

      {metronome.error && (
        <div className="error-banner" role="alert">
          {metronome.error}
        </div>
      )}

      <div className="pedal-workspace">
        <section className="pedal-screen metronome-screen" aria-label="Visor del metrónomo">
          <div className="tempo-readout" aria-live="off">
            <span className="tempo-unit">{unitSymbol}</span>
            <span className="tempo-equals">=</span>
            <span className="tempo-value">{settings.bpm}</span>
          </div>
          <p className="tempo-caption">
            {settings.bpm} {BEAT_UNIT_PLURALS[classification.beatUnit]} por minuto
          </p>

          <div
            className="beat-leds"
            role="img"
            aria-label={`Compás de ${meterId}, ${pulseCount} pulsos`}
          >
            {pattern.pulseLengths.map((_length, pulseIndex) => (
              <div key={pulseIndex} className="beat-group">
                {pattern.slots
                  .filter((slot) => slot.pulseIndex === pulseIndex)
                  .map((slot, indexInPulse) => (
                    <span
                      key={slot.unit}
                      className={[
                        'beat-led',
                        indexInPulse === 0 ? 'is-pulse' : 'is-sub',
                        slot.kind === 'accent' ? 'is-accent' : '',
                        !slot.visual ? 'is-silent' : '',
                        lit === slot.unit ? 'is-lit' : '',
                      ].join(' ')}
                    />
                  ))}
                <span className="beat-group-label">{pulseIndex + 1}</span>
              </div>
            ))}
          </div>

          <p className="meter-caption">
            <strong>{meterId}</strong> · {classification.description} · {pulseCount} pulsos
            {classification.kind === 'irregular' ? ` (${currentGroupingKey})` : ''}
          </p>
        </section>

        <div className="pedal-controls-col">
          <section className="calibration-card" aria-label="Tempo">
            <div className="calibration-header">
              <div className="calibration-title-group">
                <span className="calibration-label">TEMPO</span>
                <span className="calibration-range">
                  {MIN_BPM}–{MAX_BPM} · BPM de {BEAT_UNIT_NAMES[classification.beatUnit]} ({unitSymbol})
                </span>
              </div>
              <div className="calibration-stepper">
                <button
                  type="button"
                  className="step-btn"
                  onClick={() => updateSettings({ bpm: settings.bpm - 5 })}
                  disabled={settings.bpm <= MIN_BPM}
                  aria-label="Bajar 5 BPM"
                >
                  −5
                </button>
                <button
                  type="button"
                  className="step-btn step-btn-fine"
                  onClick={() => updateSettings({ bpm: settings.bpm - 1 })}
                  disabled={settings.bpm <= MIN_BPM}
                  aria-label="Bajar 1 BPM"
                >
                  −1
                </button>
                <label className="hz-input-wrap">
                  <span className="hz-prefix">{unitSymbol}</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={MIN_BPM}
                    max={MAX_BPM}
                    step="1"
                    value={bpmInput}
                    onChange={(e) => setBpmInput(e.target.value)}
                    onBlur={commitBpm}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') e.currentTarget.blur();
                    }}
                    aria-label="Tempo en BPM"
                  />
                  <span className="hz-suffix">BPM</span>
                </label>
                <button
                  type="button"
                  className="step-btn step-btn-fine"
                  onClick={() => updateSettings({ bpm: settings.bpm + 1 })}
                  disabled={settings.bpm >= MAX_BPM}
                  aria-label="Subir 1 BPM"
                >
                  +1
                </button>
                <button
                  type="button"
                  className="step-btn"
                  onClick={() => updateSettings({ bpm: settings.bpm + 5 })}
                  disabled={settings.bpm >= MAX_BPM}
                  aria-label="Subir 5 BPM"
                >
                  +5
                </button>
              </div>
            </div>
          </section>

          <section className="target-card" aria-label="Compás">
            <div className="target-header">
              <div className="calibration-title-group">
                <span className="calibration-label">COMPÁS</span>
                <span className="calibration-range">{classification.description}</span>
              </div>
            </div>

            <select
              className="target-select"
              value={meterId}
              onChange={(e) => handleMeterChange(e.target.value)}
              aria-label="Compás"
            >
              {!hasLegacyOption && (
                <option value={meterId}>
                  {meterId} — {classification.description}
                </option>
              )}
              {KIND_ORDER.map((kind) => (
                <optgroup key={kind} label={KIND_GROUP_LABELS[kind]}>
                  {LEGACY_V1_METERS.filter((m) => m.kind === kind).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.id} — {m.description}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>

            {irregularGroupings.length > 1 && (
              <div className="preset-chips" role="group" aria-label="Agrupación de corcheas">
                {irregularGroupings.map((g) => {
                  const key = formatGrouping(g);
                  const active = key === currentGroupingKey;
                  return (
                    <button
                      key={key}
                      type="button"
                      className={`chip-btn ${active ? 'is-active' : ''}`}
                      onClick={() => handleGroupingClick(g)}
                      aria-pressed={active}
                    >
                      {key}
                    </button>
                  );
                })}
              </div>
            )}

            <label className="toggle-row">
              <input
                type="checkbox"
                checked={accentFirst}
                onChange={(e) => handleAccentFirstChange(e.target.checked)}
              />
              <span>Acentuar el primer tiempo</span>
            </label>

            {classification.kind !== 'simple' && (
              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={settings.subdivision !== 'none'}
                  onChange={(e) => handleSubdivisionChange(e.target.checked)}
                />
                <span>Subdivisión (corcheas de cada pulso)</span>
              </label>
            )}
          </section>

          <footer className="pedal-footswitch-area">
            <button
              type="button"
              className={`footswitch-btn ${running ? 'is-listening' : ''}`}
              onClick={metronome.toggle}
            >
              <span className="footswitch-led" />
              {running ? 'DETENER METRÓNOMO' : 'INICIAR METRÓNOMO'}
            </button>
          </footer>
        </div>
      </div>
    </>
  );
}

export default MetronomeSection;
