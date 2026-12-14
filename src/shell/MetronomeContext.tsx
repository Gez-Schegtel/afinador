// SPDX-License-Identifier: GPL-3.0-or-later
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { MetronomeEngine, type MetronomeClickListener } from '../audio/metronome-engine';
import { audioArbitrator } from './audio-arbitrator';
import { practiceTracker } from './practice-tracker';
import {
  resolveMetronomeSettings,
  type MetronomeSettings,
  type ScheduledClick,
} from '../core/rhythm/meters';

const STORAGE_METRONOME_KEY = 'afinador_metronome';

export interface MetronomeController {
  readonly settings: MetronomeSettings;
  readonly running: boolean;
  readonly wakeLocked: boolean;
  readonly error: string | null;
  readonly updateSettings: (patch: Partial<MetronomeSettings>) => void;
  readonly start: () => void;
  readonly stop: () => void;
  readonly toggle: () => void;
  readonly getVisualClick: () => ScheduledClick | null;
  /** Acompañamiento sobre el mismo reloj (Spec 036); el motor lo quita solo al detenerse. */
  readonly setClickListener: (listener: MetronomeClickListener | null) => void;
  /** Silencia solo el clic audible sin cambiar `settings.volume` (Spec 036 §7). */
  readonly setClickMuted: (muted: boolean) => void;
}

const MetronomeContext = createContext<MetronomeController | null>(null);

function loadSettings(): MetronomeSettings {
  try {
    const raw = localStorage.getItem(STORAGE_METRONOME_KEY);
    return resolveMetronomeSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return resolveMetronomeSettings(null);
  }
}

/**
 * El metrónomo vive a nivel de la app (Spec 006): sigue sonando al cambiar de sección, pero el
 * afinador lo detiene antes de abrir el micrófono (Spec 004 §2.4).
 */
export function MetronomeProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<MetronomeSettings>(loadSettings);
  const [running, setRunning] = useState(false);
  const [wakeLocked, setWakeLocked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const settingsRef = useRef(settings);
  const runningRef = useRef(running);
  const engineRef = useRef<MetronomeEngine | null>(null);

  const getEngine = useCallback((): MetronomeEngine => {
    if (!engineRef.current) {
      engineRef.current = new MetronomeEngine(settingsRef.current, {
        onRunningChange: (nextRunning) => {
          runningRef.current = nextRunning;
          setRunning(nextRunning);
          // Registro de práctica (Spec 037): el metrónomo cuenta en cualquier sección.
          if (nextRunning) practiceTracker.start('metronome');
          else practiceTracker.stop('metronome');
        },
        onBarStart: (click) => practiceTracker.metronomeBar(click.bpm, settingsRef.current.trainer.enabled),
        onWakeLockChange: setWakeLocked,
        onError: setError,
      });
    }
    return engineRef.current;
  }, []);

  useEffect(() => {
    settingsRef.current = settings;
    engineRef.current?.updateSettings(settings);
    try {
      localStorage.setItem(STORAGE_METRONOME_KEY, JSON.stringify(settings));
    } catch {
      // Ignorar si el almacenamiento está restringido
    }
  }, [settings]);

  useEffect(() => {
    runningRef.current = running;
    audioArbitrator.setActive('metronome', running);
  }, [running]);

  useEffect(() => practiceTracker.attachPageLifecycle(), []);

  useEffect(
    () =>
      audioArbitrator.register('metronome', {
        stop: () => engineRef.current?.stop(),
      }),
    []
  );

  useEffect(
    () => () => {
      engineRef.current?.dispose();
      engineRef.current = null;
    },
    []
  );

  const updateSettings = useCallback((patch: Partial<MetronomeSettings>) => {
    setSettings((prev) => resolveMetronomeSettings({ ...prev, ...patch }));
  }, []);

  const start = useCallback(() => {
    setError(null);
    const needsWait = audioArbitrator.isActive('tuner');
    const launch = () => {
      void getEngine().start();
    };
    if (needsWait) {
      void audioArbitrator.acquire('metronome').then(launch);
    } else {
      void audioArbitrator.acquire('metronome');
      launch();
    }
  }, [getEngine]);

  const stop = useCallback(() => {
    void engineRef.current?.stop();
  }, []);

  const toggle = useCallback(() => {
    if (runningRef.current) {
      void engineRef.current?.stop();
    } else {
      start();
    }
  }, [start]);

  const getVisualClick = useCallback(
    () => engineRef.current?.getVisualClick() ?? null,
    []
  );

  const setClickListener = useCallback(
    (listener: MetronomeClickListener | null) => getEngine().setClickListener(listener),
    [getEngine]
  );

  const setClickMuted = useCallback(
    (muted: boolean) => getEngine().setClickMuted(muted),
    [getEngine]
  );

  const value = useMemo<MetronomeController>(
    () => ({
      settings,
      running,
      wakeLocked,
      error,
      updateSettings,
      start,
      stop,
      toggle,
      getVisualClick,
      setClickListener,
      setClickMuted,
    }),
    [
      settings,
      running,
      wakeLocked,
      error,
      updateSettings,
      start,
      stop,
      toggle,
      getVisualClick,
      setClickListener,
      setClickMuted,
    ]
  );

  return (
    <MetronomeContext.Provider value={value}>{children}</MetronomeContext.Provider>
  );
}

export function useMetronome(): MetronomeController {
  const ctx = useContext(MetronomeContext);
  if (!ctx) {
    throw new Error('useMetronome() debe usarse dentro de <MetronomeProvider>');
  }
  return ctx;
}
