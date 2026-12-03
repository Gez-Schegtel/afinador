// SPDX-License-Identifier: GPL-3.0-or-later
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BeatLedGrid } from '../components/metronome/BeatLedGrid';
import { MetronomePracticeTools } from '../components/metronome/MetronomePracticeTools';
import {
  BEAT_UNIT_NAMES,
  BEAT_UNIT_PLURALS,
  BEAT_UNIT_SYMBOLS,
  DEFAULT_VOLUME,
  INITIAL_TAP_TEMPO,
  MAX_BPM,
  MAX_NUMERATOR,
  MIN_BPM,
  MIN_NUMERATOR,
  QUICK_METERS,
  SOUND_LABELS,
  VALID_DENOMINATORS,
  applyMeterSelection,
  buildBarPattern,
  clampBpm,
  clampNumerator,
  classifyMeter,
  cyclePulseAccent,
  defaultAccentsFor,
  formatGrouping,
  formatMeterId,
  groupingsFor,
  meterSpecFromSettings,
  pulseCountFor,
  recordTap,
  subdivisionLabel,
  subdivisionOptionsFor,
  validateCustomGrouping,
  type MeterDenominator,
  type MetronomeSound,
  type PulseAccent,
} from '../core/rhythm/meters';
import {
  HeaderActions,
  HeaderSubtitle,
  useSpaceShortcut,
} from '../shell/AppShell';
import { useMetronome } from '../shell/MetronomeContext';

const GROUPING_PREVIEW_LIMIT = 6;
const SOUND_ORDER: readonly MetronomeSound[] = ['classic', 'wood', 'cowbell', 'beep'];
const IGNORED_KEY_TAGS = new Set(['INPUT', 'SELECT', 'TEXTAREA']);

interface LivePlaybackState {
  readonly unitInBar: number | null;
  readonly bpm: number | null;
  readonly barMuted: boolean;
}

const IDLE_PLAYBACK: LivePlaybackState = {
  unitInBar: null,
  bpm: null,
  barMuted: false,
};

/** Sección Metrónomo configurable completo (Spec 017 §2.1–§2.8). */
export function MetronomeSection() {
  const metronome = useMetronome();
  const { settings, running, updateSettings, getVisualClick } = metronome;

  const spec = useMemo(() => meterSpecFromSettings(settings), [settings]);
  const classification = useMemo(
    () => classifyMeter(settings.numerator, settings.denominator, settings.countSmallUnit),
    [settings.numerator, settings.denominator, settings.countSmallUnit]
  );
  const pattern = useMemo(() => buildBarPattern(settings), [settings]);

  const meterKey = `${settings.numerator}/${settings.denominator}`;
  const defaultGroupingText = formatGrouping(settings.grouping);
  const groupingKey = `${meterKey}:${defaultGroupingText}`;

  const [bpmDraft, setBpmDraft] = useState<string | null>(null);
  const [numDraft, setNumDraft] = useState<string | null>(null);
  const [customGroupingDraft, setCustomGroupingDraft] = useState<{
    key: string;
    text: string;
    error: string | null;
  } | null>(null);
  const [expandedMeterKey, setExpandedMeterKey] = useState<string | null>(null);
  const [liveState, setLiveState] = useState<LivePlaybackState>(IDLE_PLAYBACK);

  const bpmInput = bpmDraft ?? String(settings.bpm);
  const numInput = numDraft ?? String(settings.numerator);
  const showAllGroupings = expandedMeterKey === meterKey;
  const customGroupingText =
    customGroupingDraft?.key === groupingKey ? customGroupingDraft.text : defaultGroupingText;
  const groupingError =
    customGroupingDraft?.key === groupingKey ? customGroupingDraft.error : null;
  const activeLiveState = running ? liveState : IDLE_PLAYBACK;

  const tapStateRef = useRef(INITIAL_TAP_TEMPO);

  useSpaceShortcut(metronome.toggle);

  // Indicador visual y seguimiento de entrenador/mudo sincronizados con el reloj de audio.
  useEffect(() => {
    if (!running) return;
    let raf = 0;
    let lastKey: string | null = null;
    const loop = () => {
      const click = getVisualClick();
      const key = click
        ? `${click.barIndex}:${click.unitInBar}:${click.bpm}:${click.barMuted ? 1 : 0}`
        : '';
      if (key !== lastKey) {
        lastKey = key;
        setLiveState(
          click
            ? { unitInBar: click.unitInBar, bpm: click.bpm, barMuted: click.barMuted }
            : IDLE_PLAYBACK
        );
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [running, getVisualClick]);

  const handleTap = useCallback(() => {
    const nextTap = recordTap(tapStateRef.current, performance.now());
    tapStateRef.current = nextTap;
    if (nextTap.bpm !== null) {
      setBpmDraft(null);
      updateSettings({ bpm: nextTap.bpm });
    }
  }, [updateSettings]);

  // Atajo `T` para Tap tempo en escritorio sin dispararse dentro de campos editables.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || document.querySelector('[role="dialog"][aria-modal="true"]')) return;
      if (e.key !== 't' && e.key !== 'T' && e.code !== 'KeyT') return;
      const target = e.target as HTMLElement | null;
      if (target && (IGNORED_KEY_TAGS.has(target.tagName) || target.isContentEditable)) {
        return;
      }
      e.preventDefault();
      handleTap();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleTap]);

  const stepBpm = (delta: number) => {
    setBpmDraft(null);
    updateSettings({ bpm: settings.bpm + delta });
  };

  const commitBpm = () => {
    const parsed = Number.parseFloat(bpmInput.replace(',', '.'));
    setBpmDraft(null);
    if (Number.isFinite(parsed)) {
      updateSettings({ bpm: clampBpm(parsed) });
    }
  };

  const applyNewMeter = (
    numerator: number,
    denominator: MeterDenominator,
    countSmallUnit = false,
    clearNumDraft = true
  ) => {
    if (clearNumDraft) setNumDraft(null);
    setCustomGroupingDraft(null);
    updateSettings(applyMeterSelection(settings, numerator, denominator, { countSmallUnit }));
  };

  const handleNumeratorChange = (raw: string) => {
    setNumDraft(raw);
    if (!/^\d+$/.test(raw.trim())) return;
    const val = Number.parseInt(raw, 10);
    if (val >= MIN_NUMERATOR && val <= MAX_NUMERATOR && val !== settings.numerator) {
      applyNewMeter(val, settings.denominator, settings.countSmallUnit, false);
    }
  };

  const commitNumerator = () => {
    const parsed = Number.parseInt(numInput, 10);
    setNumDraft(null);
    if (Number.isFinite(parsed)) {
      const clamped = clampNumerator(parsed);
      if (clamped !== settings.numerator) {
        applyNewMeter(clamped, settings.denominator, settings.countSmallUnit);
      }
    }
  };

  const meterId = formatMeterId(settings.numerator, settings.denominator);
  const unitSymbol = BEAT_UNIT_SYMBOLS[classification.beatUnit];
  const pulseCount = pulseCountFor(spec);
  const displayBpm = running && activeLiveState.bpm !== null ? activeLiveState.bpm : settings.bpm;

  const availableGroupings = useMemo(
    () =>
      classification.kind === 'compound'
        ? []
        : groupingsFor(settings.numerator, settings.denominator),
    [classification.kind, settings.numerator, settings.denominator]
  );
  const visibleGroupings = showAllGroupings
    ? availableGroupings
    : availableGroupings.slice(0, GROUPING_PREVIEW_LIMIT);
  const currentGroupingKey = formatGrouping(settings.grouping);

  const defaultAccents = useMemo(() => defaultAccentsFor(spec), [spec]);
  const hasCustomAccents = settings.accents.some((a, idx) => a !== defaultAccents[idx]);
  const subdivisionOptions = useMemo(() => subdivisionOptionsFor(spec), [spec]);

  const handleTogglePulse = (pulseIndex: number) => {
    const nextAccents: PulseAccent[] = settings.accents.map((acc, idx) =>
      idx === pulseIndex ? cyclePulseAccent(acc) : acc
    );
    updateSettings({ accents: nextAccents });
  };

  const handleSelectGrouping = (grouping: readonly number[]) => {
    const nextSpec = { ...spec, grouping };
    setCustomGroupingDraft(null);
    updateSettings({
      grouping: [...grouping],
      accents: defaultAccentsFor(nextSpec),
    });
  };

  const handleApplyCustomGrouping = () => {
    const result = validateCustomGrouping(customGroupingText, settings.numerator);
    if (!result.ok) {
      setCustomGroupingDraft({
        key: groupingKey,
        text: customGroupingText,
        error: result.error,
      });
      return;
    }
    handleSelectGrouping(result.grouping);
  };

  const handleToggleSmallUnit = (checked: boolean) => {
    const nextSpec = { ...spec, countSmallUnit: checked };
    const allowedSubs = subdivisionOptionsFor(nextSpec);
    updateSettings({
      countSmallUnit: checked,
      accents: defaultAccentsFor(nextSpec),
      subdivision: allowedSubs.includes(settings.subdivision)
        ? settings.subdivision
        : 'none',
    });
  };

  const smallUnitText =
    settings.denominator === 16 ? 'Contar en semicorcheas (𝅘𝅥𝅯)' : 'Contar en corcheas (♪)';

  return (
    <>
      <HeaderSubtitle>
        {running
          ? `${meterId} · ${unitSymbol} = ${displayBpm}${metronome.wakeLocked ? ' · Pantalla activa' : ''}`
          : 'Compás libre, acentos, subdivisiones y herramientas de práctica'}
      </HeaderSubtitle>
      <HeaderActions>
        <span className="desktop-shortcut-hint">Espacio: Iniciar / Detener · T: Tap</span>
      </HeaderActions>

      {metronome.error && (
        <div className="error-banner" role="alert">
          {metronome.error}
        </div>
      )}

      <div className="pedal-workspace">
        {/* En móvil (§2.8): 1. lectura de tempo + 2. LEDs-botones arriba (columna izquierda en escritorio). */}
        <section className="pedal-screen metronome-screen" aria-label="Visor del metrónomo">
          <div className="tempo-readout" aria-live="off">
            <span className="tempo-unit">{unitSymbol}</span>
            <span className="tempo-equals">=</span>
            <span className="tempo-value">{displayBpm}</span>
          </div>
          <p className="tempo-caption">
            {displayBpm} {BEAT_UNIT_PLURALS[classification.beatUnit]} por minuto
            {activeLiveState.barMuted && <span className="mute-bar-pill">Compás mudo</span>}
          </p>

          <BeatLedGrid
            meterId={meterId}
            pattern={pattern}
            accents={settings.accents}
            litUnit={activeLiveState.unitInBar}
            barMuted={activeLiveState.barMuted}
            hasCustomAccents={hasCustomAccents}
            onTogglePulse={handleTogglePulse}
            onResetAccents={() => updateSettings({ accents: defaultAccents })}
          />

          <p className="meter-caption">
            <strong>{meterId}</strong> · {classification.description} · {pulseCount}{' '}
            {pulseCount === 1 ? 'pulso' : 'pulsos'}
            {currentGroupingKey ? ` (${currentGroupingKey})` : ''}
          </p>
        </section>

        {/* Controles (§2.8): 3. tempo + Tap · 4. compás · 5. subdivisión/sonido · 6. práctica · 7. Iniciar/Detener */}
        <div className="pedal-controls-col metronome-controls-col">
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
                  onClick={() => stepBpm(-5)}
                  disabled={settings.bpm <= MIN_BPM}
                  aria-label="Bajar 5 BPM"
                >
                  −5
                </button>
                <button
                  type="button"
                  className="step-btn step-btn-fine"
                  onClick={() => stepBpm(-1)}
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
                    onChange={(e) => setBpmDraft(e.target.value)}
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
                  onClick={() => stepBpm(1)}
                  disabled={settings.bpm >= MAX_BPM}
                  aria-label="Subir 1 BPM"
                >
                  +1
                </button>
                <button
                  type="button"
                  className="step-btn"
                  onClick={() => stepBpm(5)}
                  disabled={settings.bpm >= MAX_BPM}
                  aria-label="Subir 5 BPM"
                >
                  +5
                </button>
                <button
                  type="button"
                  className="step-btn tap-btn"
                  onClick={handleTap}
                  title="Marcar tempo manualmente (tecla T)"
                >
                  Tap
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

            <div className="quick-meters-grid" role="group" aria-label="Accesos rápidos">
              {QUICK_METERS.map((q) => {
                const label = formatMeterId(q.numerator, q.denominator);
                const active =
                  settings.numerator === q.numerator && settings.denominator === q.denominator;
                return (
                  <button
                    key={label}
                    type="button"
                    className={`chip-btn ${active ? 'is-active' : ''}`}
                    aria-pressed={active}
                    onClick={() => applyNewMeter(q.numerator, q.denominator)}
                  >
                    {label}
                  </button>
                );
              })}
            </div>

            <div className="meter-free-row">
              <div className="meter-num-control">
                <span className="meter-sub-label">Pulsos</span>
                <div className="meter-num-stepper">
                  <button
                    type="button"
                    className="step-btn step-btn-fine"
                    disabled={settings.numerator <= MIN_NUMERATOR}
                    onClick={() =>
                      applyNewMeter(
                        Math.max(MIN_NUMERATOR, settings.numerator - 1),
                        settings.denominator,
                        settings.countSmallUnit
                      )
                    }
                    aria-label="Bajar numerador"
                  >
                    −
                  </button>
                  <label className="hz-input-wrap meter-num-input-wrap">
                    <input
                      type="number"
                      inputMode="numeric"
                      min={MIN_NUMERATOR}
                      max={MAX_NUMERATOR}
                      value={numInput}
                      onChange={(e) => handleNumeratorChange(e.target.value)}
                      onBlur={commitNumerator}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') e.currentTarget.blur();
                      }}
                      aria-label="Numerador"
                    />
                  </label>
                  <button
                    type="button"
                    className="step-btn step-btn-fine"
                    disabled={settings.numerator >= MAX_NUMERATOR}
                    onClick={() =>
                      applyNewMeter(
                        Math.min(MAX_NUMERATOR, settings.numerator + 1),
                        settings.denominator,
                        settings.countSmallUnit
                      )
                    }
                    aria-label="Subir numerador"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="meter-den-control">
                <span className="meter-sub-label">Figura</span>
                <div className="denom-chips" role="group" aria-label="Denominador">
                  {VALID_DENOMINATORS.map((den) => {
                    const active = settings.denominator === den;
                    return (
                      <button
                        key={den}
                        type="button"
                        className={`chip-btn ${active ? 'is-active' : ''}`}
                        aria-pressed={active}
                        onClick={() => applyNewMeter(settings.numerator, den, false)}
                      >
                        {den}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {classification.kind !== 'simple' && (
              <label className="toggle-row">
                <input
                  type="checkbox"
                  checked={settings.countSmallUnit}
                  onChange={(e) => handleToggleSmallUnit(e.target.checked)}
                />
                <span>{smallUnitText}</span>
              </label>
            )}

            {classification.kind !== 'compound' && availableGroupings.length > 0 && (
              <div className="grouping-section">
                <div className="preset-chips" role="group" aria-label="Agrupaciones">
                  {classification.kind === 'simple' && (
                    <button
                      type="button"
                      className={`chip-btn grouping-chip ${settings.grouping.length === 0 ? 'is-active' : ''}`}
                      aria-pressed={settings.grouping.length === 0}
                      onClick={() => handleSelectGrouping([])}
                    >
                      Sin agrupar
                    </button>
                  )}
                  {visibleGroupings.map((g) => {
                    const key = formatGrouping(g);
                    const active = key === currentGroupingKey;
                    return (
                      <button
                        key={key}
                        type="button"
                        className={`chip-btn grouping-chip ${active ? 'is-active' : ''}`}
                        aria-pressed={active}
                        onClick={() => handleSelectGrouping(g)}
                      >
                        {key}
                      </button>
                    );
                  })}
                  {availableGroupings.length > GROUPING_PREVIEW_LIMIT && (
                    <button
                      type="button"
                      className="chip-btn"
                      onClick={() =>
                        setExpandedMeterKey((prev) => (prev === meterKey ? null : meterKey))
                      }
                      aria-expanded={showAllGroupings}
                    >
                      {showAllGroupings ? 'Menos' : `Más (${availableGroupings.length})`}
                    </button>
                  )}
                </div>

                <div className="grouping-custom-form">
                  <input
                    type="text"
                    className="grouping-custom-input"
                    value={customGroupingText}
                    onChange={(e) => {
                      setCustomGroupingDraft({
                        key: groupingKey,
                        text: e.target.value,
                        error: null,
                      });
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleApplyCustomGrouping();
                    }}
                    placeholder="Propia (ej. 3+3+2+3)"
                    aria-label="Agrupación propia"
                  />
                  <button
                    type="button"
                    className="chip-btn grouping-apply-btn"
                    onClick={handleApplyCustomGrouping}
                  >
                    Aplicar
                  </button>
                </div>

                {groupingError && (
                  <p className="grouping-error" role="alert">
                    {groupingError}
                  </p>
                )}
              </div>
            )}
          </section>

          <section className="target-card" aria-label="Subdivisión y sonido">
            <div className="sub-sound-block">
              <span className="meter-sub-label">Subdivisión</span>
              <div className="preset-chips" role="group" aria-label="Subdivisión">
                {subdivisionOptions.map((mode) => {
                  const active = settings.subdivision === mode;
                  return (
                    <button
                      key={mode}
                      type="button"
                      className={`chip-btn ${active ? 'is-active' : ''}`}
                      aria-pressed={active}
                      onClick={() => updateSettings({ subdivision: mode })}
                    >
                      {subdivisionLabel(mode, settings.denominator)}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="sub-sound-block">
              <span className="meter-sub-label">Sonido</span>
              <div className="preset-chips" role="group" aria-label="Sonido del clic">
                {SOUND_ORDER.map((snd) => {
                  const active = settings.sound === snd;
                  return (
                    <button
                      key={snd}
                      type="button"
                      className={`chip-btn ${active ? 'is-active' : ''}`}
                      aria-pressed={active}
                      onClick={() => updateSettings({ sound: snd })}
                    >
                      {SOUND_LABELS[snd]}
                    </button>
                  );
                })}
              </div>
            </div>

            <label className="volume-row">
              <span className="meter-sub-label">Volumen</span>
              <input
                type="range"
                min={0}
                max={100}
                value={settings.volume}
                onChange={(e) =>
                  updateSettings({
                    volume: Number.parseInt(e.target.value, 10) || 0,
                  })
                }
                aria-label="Volumen del clic"
              />
              <span className="volume-value">{settings.volume ?? DEFAULT_VOLUME}%</span>
            </label>
          </section>

          <MetronomePracticeTools
            trainer={settings.trainer}
            gap={settings.gap}
            onChangeTrainer={(trainer) => updateSettings({ trainer })}
            onChangeGap={(gap) => updateSettings({ gap })}
          />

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
