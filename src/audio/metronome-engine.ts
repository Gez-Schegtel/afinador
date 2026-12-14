// SPDX-License-Identifier: GPL-3.0-or-later
import MetronomeTimerWorker from './metronome-timer.worker.ts?worker';
import {
  MetronomeTimeline,
  clampVolume,
  type ClickKind,
  type MetronomeSettings,
  type MetronomeSound,
  type ScheduledClick,
} from '../core/rhythm/meters';
import { ScreenWakeLocker } from './wake-lock';

/** Ventana de programación por adelantado (patrón «look-ahead» sobre el reloj de audio). */
const LOOKAHEAD_S = 0.12;
const TICK_FALLBACK_MS = 25;
const START_DELAY_S = 0.08;
const WOOD_NOISE_SECONDS = 0.04;

interface ToneLevelSpec {
  readonly freq: number;
  readonly gain: number;
  readonly scale?: number;
}

const TIMBRE_PARAMS: Readonly<Record<MetronomeSound, Readonly<Record<ClickKind, ToneLevelSpec>>>> = {
  classic: {
    accent: { freq: 1600, gain: 0.9 },
    group: { freq: 1320, gain: 0.74 },
    beat: { freq: 1050, gain: 0.6 },
    subdivision: { freq: 760, gain: 0.28 },
  },
  wood: {
    accent: { freq: 2200, gain: 1.0 },
    group: { freq: 1950, gain: 0.82 },
    beat: { freq: 1800, gain: 0.68 },
    subdivision: { freq: 1450, gain: 0.34 },
  },
  cowbell: {
    accent: { freq: 780, gain: 0.55, scale: 1.12 },
    group: { freq: 740, gain: 0.44, scale: 1.05 },
    beat: { freq: 700, gain: 0.36, scale: 1.0 },
    subdivision: { freq: 640, gain: 0.18, scale: 0.92 },
  },
  beep: {
    accent: { freq: 1760, gain: 0.85 },
    group: { freq: 1320, gain: 0.68 },
    beat: { freq: 880, gain: 0.55 },
    subdivision: { freq: 660, gain: 0.26 },
  },
};

export interface MetronomeEngineCallbacks {
  onRunningChange?: (running: boolean) => void;
  /** Comienzo de cada compás programado (registro de práctica, Spec 037). */
  onBarStart?: (click: ScheduledClick) => void;
  onWakeLockChange?: (locked: boolean) => void;
  onError?: (message: string) => void;
}

/**
 * Oyente de cada evento programado (Spec 036 §3): acompaña sobre el mismo reloj y la misma
 * ventana de *look-ahead* que el metrónomo, sin un `AudioContext` propio.
 */
export interface MetronomeClickListener {
  onClickScheduled(
    click: ScheduledClick,
    ctx: AudioContext,
    destination: AudioNode,
    settings: MetronomeSettings
  ): void;
  /** El metrónomo se detuvo o el oyente fue reemplazado: el contexto ya no sirve. */
  onStop?(): void;
}

type EngineState = 'idle' | 'starting' | 'running';

/**
 * Metrónomo con programación sobre `AudioContext.currentTime` (Specs 004 y 017).
 * Los instantes los calcula `MetronomeTimeline` (sin deriva); este motor sintetiza los 4 timbres,
 * controla el volumen maestro, evita la carrera al iniciar y encola eventos visuales (incluso en
 * pulsos o compases mudos).
 */
export class MetronomeEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private woodNoiseBuffer: AudioBuffer | null = null;
  private worker: Worker | null = null;
  private fallbackTimer: ReturnType<typeof setInterval> | null = null;
  private timeline: MetronomeTimeline | null = null;
  private settings: MetronomeSettings;
  private readonly visualQueue: ScheduledClick[] = [];
  private lastVisual: ScheduledClick | null = null;
  private state: EngineState = 'idle';
  private startPromise: Promise<void> | null = null;
  private startGeneration = 0;
  private readonly wakeLocker: ScreenWakeLocker;
  private readonly callbacks: MetronomeEngineCallbacks;
  private clickListener: MetronomeClickListener | null = null;
  private clickMuted = false;

  constructor(settings: MetronomeSettings, callbacks: MetronomeEngineCallbacks = {}) {
    this.settings = settings;
    this.callbacks = callbacks;
    this.wakeLocker = new ScreenWakeLocker(callbacks.onWakeLockChange);
    this.tick = this.tick.bind(this);
  }

  /** Suma (o quita con `null`) el oyente de eventos programados; se quita solo al detenerse. */
  public setClickListener(listener: MetronomeClickListener | null): void {
    const previous = this.clickListener;
    this.clickListener = listener;
    if (!listener && this.clickMuted) {
      this.clickMuted = false;
      this.applyMasterGain();
    }
    if (previous && previous !== listener) previous.onStop?.();
  }

  /**
   * Silencia solo el clic audible del metrónomo sin alterar `settings.volume` (Spec 036 §7).
   * Se restablece a `false` al detener el motor o quitar el oyente de acompañamiento.
   */
  public setClickMuted(muted: boolean): void {
    this.clickMuted = muted;
    this.applyMasterGain();
  }

  private effectiveMasterGain(): number {
    return this.clickMuted ? 0 : clampVolume(this.settings.volume) / 100;
  }

  private applyMasterGain(): void {
    if (!this.master || !this.ctx) return;
    const target = this.effectiveMasterGain();
    if (typeof this.master.gain.setTargetAtTime === 'function') {
      this.master.gain.setTargetAtTime(target, this.ctx.currentTime, 0.015);
    } else {
      this.master.gain.value = target;
    }
  }

  public isRunning(): boolean {
    return this.state === 'running';
  }

  /** True mientras está arrancando o en ejecución; evita doble start() por toques rápidos. */
  public isActive(): boolean {
    return this.state !== 'idle';
  }

  public start(): Promise<void> {
    if (this.state === 'running') return Promise.resolve();
    if (this.state === 'starting' && this.startPromise) {
      return this.startPromise;
    }

    this.state = 'starting';
    const generation = ++this.startGeneration;

    const promise = this.runStart(generation).finally(() => {
      if (this.startPromise === promise) {
        this.startPromise = null;
      }
    });

    this.startPromise = promise;
    return promise;
  }

  private async runStart(generation: number): Promise<void> {
    let ctx: AudioContext | null = null;
    try {
      ctx = new AudioContext({ latencyHint: 'interactive' });
      if (ctx.state !== 'running') {
        await ctx.resume();
      }
      // Si stop() se ejecutó mientras resume() esperaba, abortar y cerrar este AudioContext.
      if (generation !== this.startGeneration || this.state !== 'starting') {
        await ctx.close().catch(() => undefined);
        return;
      }

      const master = ctx.createGain();
      master.gain.value = this.effectiveMasterGain();
      master.connect(ctx.destination);

      this.ctx = ctx;
      this.master = master;
      this.woodNoiseBuffer = null;
      this.timeline = new MetronomeTimeline(
        this.settings,
        ctx.currentTime + START_DELAY_S
      );
      this.visualQueue.length = 0;
      this.lastVisual = null;
      this.state = 'running';
      this.startTimer();
      this.tick();
      void this.wakeLocker.enable();
      this.callbacks.onRunningChange?.(true);
    } catch (err) {
      if (ctx) {
        await ctx.close().catch(() => undefined);
      }
      if (generation === this.startGeneration) {
        this.state = 'idle';
        this.ctx = null;
        this.master = null;
        this.callbacks.onError?.(
          `No se pudo iniciar el metrónomo: ${(err as Error | undefined)?.message ?? 'error desconocido'}`
        );
      }
    }
  }

  public async stop(): Promise<void> {
    if (this.state === 'idle') return;
    const wasRunning = this.state === 'running';
    this.startGeneration++;
    this.state = 'idle';
    this.startPromise = null;
    this.stopTimer();
    this.timeline = null;
    this.visualQueue.length = 0;
    this.lastVisual = null;
    this.woodNoiseBuffer = null;
    const listener = this.clickListener;
    this.clickListener = null;
    this.clickMuted = false;
    listener?.onStop?.();

    // Cerrar el contexto silencia también los clics ya programados en la ventana de look-ahead.
    const ctx = this.ctx;
    this.ctx = null;
    this.master = null;
    if (ctx) {
      await ctx.close().catch(() => undefined);
    }
    await this.wakeLocker.disable();
    if (wasRunning) {
      this.callbacks.onRunningChange?.(false);
    }
  }

  public updateSettings(settings: MetronomeSettings): void {
    this.settings = settings;
    this.applyMasterGain();
    if (this.state === 'running' && this.timeline && this.ctx) {
      this.timeline.update(settings, this.ctx.currentTime + 0.05);
    }
  }

  /** Último clic que ya sonó (o pulso visual mudo), compensando la latencia de salida. */
  public getVisualClick(): ScheduledClick | null {
    const ctx = this.ctx;
    if (!ctx || this.state !== 'running') return null;
    const latency = ctx.outputLatency || ctx.baseLatency || 0;
    const heardTime = ctx.currentTime - latency;
    while (this.visualQueue.length > 0 && this.visualQueue[0]!.time <= heardTime) {
      this.lastVisual = this.visualQueue.shift()!;
    }
    return this.lastVisual;
  }

  public dispose(): void {
    void this.stop();
    this.worker?.terminate();
    this.worker = null;
  }

  private startTimer(): void {
    try {
      if (!this.worker) {
        this.worker = new MetronomeTimerWorker();
        this.worker.onmessage = this.tick;
      }
      this.worker.postMessage('start');
    } catch {
      // Sin Web Workers: temporizador en el hilo principal (menos estable en segundo plano).
      this.fallbackTimer = setInterval(this.tick, TICK_FALLBACK_MS);
    }
  }

  private stopTimer(): void {
    this.worker?.postMessage('stop');
    if (this.fallbackTimer !== null) {
      clearInterval(this.fallbackTimer);
      this.fallbackTimer = null;
    }
  }

  private tick(): void {
    const ctx = this.ctx;
    if (this.state !== 'running' || !this.timeline || !ctx) return;
    const clicks = this.timeline.collectUntil(ctx.currentTime + LOOKAHEAD_S);
    for (const click of clicks) {
      if (!this.clickMuted && click.audible && click.kind !== null) {
        this.scheduleClick(ctx, click.time, click.kind);
      }
      if (click.unitInBar === 0 && click.isPulseStart) this.callbacks.onBarStart?.(click);
      if (this.clickListener) {
        try {
          this.clickListener.onClickScheduled(click, ctx, ctx.destination, this.settings);
        } catch {
          // Un error del acompañamiento no debe frenar el metrónomo.
        }
      }
      this.visualQueue.push(click);
    }
  }

  private getWoodNoiseBuffer(ctx: AudioContext): AudioBuffer {
    if (!this.woodNoiseBuffer || this.woodNoiseBuffer.sampleRate !== ctx.sampleRate) {
      const length = Math.max(1, Math.round(ctx.sampleRate * WOOD_NOISE_SECONDS));
      const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        const decay = Math.exp((-6 * i) / length);
        data[i] = (Math.random() * 2 - 1) * decay;
      }
      this.woodNoiseBuffer = buffer;
    }
    return this.woodNoiseBuffer;
  }

  private scheduleClick(ctx: AudioContext, time: number, kind: ClickKind): void {
    const master = this.master;
    if (!master) return;

    const sound = this.settings.sound;
    const spec = TIMBRE_PARAMS[sound][kind];
    const t = Math.max(time, ctx.currentTime);

    if (sound === 'wood') {
      const src = ctx.createBufferSource();
      src.buffer = this.getWoodNoiseBuffer(ctx);
      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = spec.freq;
      filter.Q.value = 5;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(spec.gain, t + 0.0015);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.032);
      src.connect(filter);
      filter.connect(env);
      env.connect(master);
      src.start(t);
      src.stop(t + WOOD_NOISE_SECONDS);
      src.onended = () => {
        src.disconnect();
        filter.disconnect();
        env.disconnect();
      };
      return;
    }

    if (sound === 'cowbell') {
      const scale = spec.scale ?? 1;
      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      oscA.type = 'square';
      oscB.type = 'square';
      oscA.frequency.value = 545 * scale;
      oscB.frequency.value = 800 * scale;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = spec.freq;
      filter.Q.value = 2.5;

      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, t);
      env.gain.exponentialRampToValueAtTime(spec.gain, t + 0.002);
      env.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(env);
      env.connect(master);
      oscA.start(t);
      oscB.start(t);
      oscA.stop(t + 0.085);
      oscB.stop(t + 0.085);
      oscA.onended = () => {
        oscA.disconnect();
        oscB.disconnect();
        filter.disconnect();
        env.disconnect();
      };
      return;
    }

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = sound === 'beep' ? 'sine' : 'triangle';
    osc.frequency.value = spec.freq;
    env.gain.setValueAtTime(0.0001, t);
    env.gain.exponentialRampToValueAtTime(spec.gain, t + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
    osc.connect(env);
    env.connect(master);
    osc.start(t);
    osc.stop(t + 0.06);
    osc.onended = () => {
      osc.disconnect();
      env.disconnect();
    };
  }
}
