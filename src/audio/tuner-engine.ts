// SPDX-License-Identifier: GPL-3.0-or-later
import pitchWorkletUrl from './pitch-worklet.ts?worker&url';
import { decimationFactor } from '../core/dsp/frontend';
import type { WorkletCommandMessage, WorkletPitchMessage } from './worklet-messages';
import { PitchSmoother, type SmoothedPitch } from '../core/dsp/smoother';
import { PitchFrameRing } from '../core/music/intonation';
import { ScreenWakeLocker } from './wake-lock';

/** Estado del motor: el arranque y la detención son asíncronos (permiso de micrófono, worklet). */
export type TunerEngineStatus = 'idle' | 'starting' | 'running' | 'stopping';

export const MIC_LOST_MESSAGE =
  'Se perdió el micrófono (desconectado o en uso por otra app). Tocá Encender para reintentar.';

export const VOICE_FILTER_WARNING_MESSAGE =
  'Tu navegador o teléfono está aplicando filtros de voz al micrófono. El sustain puede cortarse antes. Probá con otro navegador o desactivá "Mejora de audio" en los ajustes del sistema.';

export type AudioVoiceFilterName = 'echoCancellation' | 'noiseSuppression' | 'autoGainControl';

export interface AudioInputDiagnostics {
  readonly sampleRate: number;
  readonly decimation: number;
  readonly analysisRate: number;
  readonly settings: {
    readonly echoCancellation?: boolean | string;
    readonly noiseSuppression?: boolean;
    readonly autoGainControl?: boolean;
    readonly channelCount?: number;
  };
  readonly activeVoiceFilters: readonly AudioVoiceFilterName[];
  readonly voiceFilterWarning: string | null;
}

function isAudioFilterEnabled(value: boolean | string | undefined): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const norm = value.trim().toLowerCase();
    return norm.length > 0 && norm !== 'false' && norm !== 'off';
  }
  return false;
}

export function inspectAudioDiagnostics(
  sampleRate: number,
  trackSettings?: MediaTrackSettings
): AudioInputDiagnostics {
  const decimation = decimationFactor(sampleRate);
  const analysisRate = sampleRate / decimation;
  const settings = {
    echoCancellation: trackSettings?.echoCancellation,
    noiseSuppression: trackSettings?.noiseSuppression,
    autoGainControl: trackSettings?.autoGainControl,
    channelCount: trackSettings?.channelCount,
  };
  const activeVoiceFilters: AudioVoiceFilterName[] = [];
  if (isAudioFilterEnabled(settings.echoCancellation)) activeVoiceFilters.push('echoCancellation');
  if (settings.noiseSuppression === true) activeVoiceFilters.push('noiseSuppression');
  if (settings.autoGainControl === true) activeVoiceFilters.push('autoGainControl');

  return {
    sampleRate,
    decimation,
    analysisRate,
    settings,
    activeVoiceFilters,
    voiceFilterWarning: activeVoiceFilters.length > 0 ? VOICE_FILTER_WARNING_MESSAGE : null,
  };
}

export interface TunerEngineCallbacks {
  onPitch: (reading: SmoothedPitch) => void;
  /**
   * Cada lectura del detector antes del estabilizador (Spec 050): llega antes, pero con saltos en el
   * ataque. El afinador no la usa.
   */
  onRawPitch?: (frequency: number | null, nowMs: number) => void;
  onStateChange?: (running: boolean, sampleRate: number | null) => void;
  onStatusChange?: (status: TunerEngineStatus) => void;
  onWakeLockChange?: (locked: boolean) => void;
  onDiagnosticsChange?: (diagnostics: AudioInputDiagnostics | null) => void;
  onError?: (message: string) => void;
}

function releaseResources(
  stream: MediaStream | null,
  ctx: AudioContext | null
): Promise<void> {
  if (stream) {
    for (const track of stream.getTracks()) {
      track.stop();
    }
  }
  if (!ctx) return Promise.resolve();
  return ctx.close().catch(() => {
    // Ignorar cierre repetido
  });
}

export class TunerEngine {
  private audioContext: AudioContext | null = null;
  private mediaStream: MediaStream | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private workletNode: AudioWorkletNode | null = null;
  private silentGainNode: GainNode | null = null;

  private readonly smoother = new PitchSmoother();
  private readonly pitchRing = new PitchFrameRing();
  private readonly wakeLocker: ScreenWakeLocker;
  private readonly callbacks: TunerEngineCallbacks;
  private diagnostics: AudioInputDiagnostics | null = null;
  private status: TunerEngineStatus = 'idle';
  /** Se incrementa en cada stop(): un arranque en curso de otra generación se descarta. */
  private generation = 0;
  private startPromise: Promise<void> | null = null;
  private stopPromise: Promise<void> | null = null;
  private targetHz: number | null = null;
  /** Cuerdas del modo Cuerdas (Hz), o `null` fuera de ese modo. */
  private stringsHz: readonly number[] | null = null;
  private isResumingContext = false;
  private micLostHandled = false;

  constructor(callbacks: TunerEngineCallbacks) {
    this.callbacks = callbacks;
    this.wakeLocker = new ScreenWakeLocker(callbacks.onWakeLockChange);
    this.handleVisibilityChange = this.handleVisibilityChange.bind(this);
    this.handleTrackEnded = this.handleTrackEnded.bind(this);
    this.handleContextStateChange = this.handleContextStateChange.bind(this);
  }

  /** Cromático (`null`) o Manual (nota objetivo en Hz). Sale del modo Cuerdas. */
  public setTargetFrequency(
    targetHz: number | null,
    resetSmoother: boolean = false
  ): void {
    this.targetHz = targetHz;
    this.stringsHz = null;
    this.smoother.setManualMode(targetHz !== null);
    if (resetSmoother) {
      this.smoother.reset();
    }
    this.postCommand({ type: 'set-target', targetHz });
  }

  /**
   * Modo Cuerdas (Spec 044): el detector busca solo en el rango de la afinación y engancha la
   * cuerda reconocida. Llamar después de `setTargetFrequency(null)`.
   */
  public setStringFrequencies(stringsHz: readonly number[] | null): void {
    this.stringsHz = stringsHz && stringsHz.length > 0 ? [...stringsHz] : null;
    this.postCommand({ type: 'set-strings', stringsHz: this.stringsHz });
  }

  private postCommand(command: WorkletCommandMessage): void {
    this.workletNode?.port.postMessage(command);
  }

  public getStatus(): TunerEngineStatus {
    return this.status;
  }

  public isRunning(): boolean {
    return this.status === 'running';
  }

  public getDiagnostics(): AudioInputDiagnostics | null {
    return this.diagnostics;
  }

  public getPitchHistory(): PitchFrameRing {
    return this.pitchRing;
  }

  private setStatus(status: TunerEngineStatus): void {
    this.status = status;
    this.callbacks.onStatusChange?.(status);
  }

  /**
   * Arranca la captura. Es reentrante: mientras un arranque está en curso, las llamadas
   * repetidas devuelven la misma promesa (un doble toque no crea dos motores).
   */
  public start(): Promise<void> {
    if (this.status === 'running') return Promise.resolve();
    if (this.status === 'starting' && this.startPromise) {
      return this.startPromise;
    }
    if (this.status === 'stopping' && this.stopPromise) {
      return this.stopPromise.then(() => this.start());
    }

    this.setStatus('starting');
    const generation = this.generation;
    const promise = this.doStart(generation).finally(() => {
      if (this.startPromise === promise) {
        this.startPromise = null;
      }
    });
    this.startPromise = promise;
    return promise;
  }

  private async doStart(generation: number): Promise<void> {
    const cancelled = () => generation !== this.generation;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      this.setStatus('idle');
      this.callbacks.onError?.(
        'El navegador no permite acceder al micrófono en este contexto. Usá HTTPS o localhost (con adb reverse por USB en Android).'
      );
      return;
    }

    let stream: MediaStream | null = null;
    let ctx: AudioContext | null = null;

    try {
      // Pedimos audio crudo desactivando cancelación de eco, supresión de ruido y AGC
      // para preservar el sustain y los armónicos reales de las cuerdas.
      stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: false,
          noiseSuppression: false,
          autoGainControl: false,
          channelCount: 1,
        },
      });
      if (cancelled()) {
        await releaseResources(stream, null);
        return;
      }

      ctx = new AudioContext({ latencyHint: 'interactive' });
      if (ctx.state === 'suspended') {
        await ctx.resume();
      }
      await ctx.audioWorklet.addModule(pitchWorkletUrl);
      if (cancelled()) {
        await releaseResources(stream, ctx);
        return;
      }

      const source = ctx.createMediaStreamSource(stream);
      const worklet = new AudioWorkletNode(ctx, 'pitch-worklet-processor');
      const silentGain = ctx.createGain();
      silentGain.gain.value = 0;

      worklet.port.onmessage = (event: MessageEvent<WorkletPitchMessage>) => {
        const { frequency, clarity, rms, narrowRange } = event.data;
        const now = performance.now();
        this.callbacks.onRawPitch?.(frequency, now);
        const smoothed = this.smoother.update(frequency, clarity, rms, now, narrowRange === true);
        this.pitchRing.push(
          now,
          smoothed.frequency,
          smoothed.clarity,
          smoothed.rms,
          smoothed.isHolding
        );
        this.callbacks.onPitch(smoothed);
      };

      source.connect(worklet);
      worklet.connect(silentGain);
      silentGain.connect(ctx.destination);

      this.mediaStream = stream;
      this.audioContext = ctx;
      this.sourceNode = source;
      this.workletNode = worklet;
      this.silentGainNode = silentGain;
      this.isResumingContext = false;
      this.micLostHandled = false;
      this.pitchRing.clear();
      this.smoother.reset();
      this.smoother.setManualMode(this.targetHz !== null);
      if (this.targetHz !== null) {
        this.postCommand({ type: 'set-target', targetHz: this.targetHz });
      } else if (this.stringsHz !== null) {
        this.postCommand({ type: 'set-strings', stringsHz: this.stringsHz });
      }

      for (const track of stream.getTracks()) {
        track.addEventListener?.('ended', this.handleTrackEnded);
      }
      ctx.addEventListener?.('statechange', this.handleContextStateChange);

      if (typeof document !== 'undefined') {
        document.addEventListener(
          'visibilitychange',
          this.handleVisibilityChange
        );
      }
      const primaryTrack = stream.getTracks()[0];
      const trackSettings =
        typeof primaryTrack?.getSettings === 'function' ? primaryTrack.getSettings() : undefined;
      this.diagnostics = inspectAudioDiagnostics(ctx.sampleRate, trackSettings);
      this.setStatus('running');
      void this.wakeLocker.enable();
      this.callbacks.onDiagnosticsChange?.(this.diagnostics);
      this.callbacks.onStateChange?.(true, ctx.sampleRate);

      if (stream.getTracks().some((t) => t.readyState === 'ended')) {
        void this.handleMicLost();
      }
    } catch (err) {
      // Liberar lo adquirido hasta el error: los campos de la instancia todavía no lo conocen.
      await releaseResources(stream, ctx);
      if (cancelled()) return;
      this.diagnostics = null;
      this.pitchRing.clear();
      this.setStatus('idle');
      this.callbacks.onDiagnosticsChange?.(null);
      this.callbacks.onStateChange?.(false, null);

      const domErr = err as DOMException | undefined;
      if (
        domErr?.name === 'NotAllowedError' ||
        domErr?.name === 'PermissionDeniedError'
      ) {
        this.callbacks.onError?.(
          'Permiso de micrófono denegado. Habilitalo en el ícono de permisos del navegador para poder afinar.'
        );
      } else if (domErr?.name === 'NotFoundError') {
        this.callbacks.onError?.(
          'No se detectó ningún micrófono disponible en este dispositivo.'
        );
      } else {
        this.callbacks.onError?.(
          `No se pudo iniciar el motor de audio: ${domErr?.message ?? 'error desconocido'}`
        );
      }
    }
  }

  /**
   * Detiene la captura. Si hay un arranque en curso, lo cancela: ese arranque libera lo que
   * haya adquirido en cuanto retome.
   */
  public stop(): Promise<void> {
    if (this.status === 'idle') return Promise.resolve();
    if (this.status === 'stopping' && this.stopPromise) {
      return this.stopPromise;
    }

    this.generation++;
    this.setStatus('stopping');
    const promise = this.doStop().finally(() => {
      if (this.stopPromise === promise) {
        this.stopPromise = null;
      }
    });
    this.stopPromise = promise;
    return promise;
  }

  private async doStop(): Promise<void> {
    if (typeof document !== 'undefined') {
      document.removeEventListener(
        'visibilitychange',
        this.handleVisibilityChange
      );
    }

    await this.wakeLocker.disable();

    if (this.workletNode) {
      this.workletNode.port.onmessage = null;
      this.workletNode.disconnect();
      this.workletNode = null;
    }
    if (this.sourceNode) {
      this.sourceNode.disconnect();
      this.sourceNode = null;
    }
    if (this.silentGainNode) {
      this.silentGainNode.disconnect();
      this.silentGainNode = null;
    }
    const stream = this.mediaStream;
    const ctx = this.audioContext;
    this.mediaStream = null;
    this.audioContext = null;
    this.detachMediaListeners(stream, ctx);
    await releaseResources(stream, ctx);

    this.pitchRing.clear();
    this.smoother.reset();
    this.diagnostics = null;
    this.setStatus('idle');
    this.callbacks.onDiagnosticsChange?.(null);
    this.callbacks.onStateChange?.(false, null);
  }

  private detachMediaListeners(
    stream: MediaStream | null,
    ctx: AudioContext | null
  ): void {
    if (stream) {
      for (const track of stream.getTracks()) {
        track.removeEventListener?.('ended', this.handleTrackEnded);
      }
    }
    ctx?.removeEventListener?.('statechange', this.handleContextStateChange);
  }

  private handleTrackEnded(): void {
    if (this.status !== 'running') return;
    void this.handleMicLost();
  }

  private handleContextStateChange(): void {
    this.checkAudioContextHealth();
  }

  private handleVisibilityChange(): void {
    this.checkAudioContextHealth();
  }

  private checkAudioContextHealth(): void {
    if (this.status !== 'running' || !this.audioContext) return;
    const state = this.audioContext.state as string;
    if (state === 'closed') {
      void this.handleMicLost();
      return;
    }
    const isVisible =
      typeof document === 'undefined' || document.visibilityState === 'visible';
    if ((state === 'suspended' || state === 'interrupted') && isVisible) {
      void this.tryResumeOrFail();
    }
  }

  private async tryResumeOrFail(): Promise<void> {
    if (this.isResumingContext || this.status !== 'running' || !this.audioContext) {
      return;
    }
    this.isResumingContext = true;
    const ctx = this.audioContext;
    const stream = this.mediaStream;
    try {
      await ctx.resume();
    } catch {
      this.isResumingContext = false;
      await this.handleMicLost();
      return;
    }
    this.isResumingContext = false;

    if (this.status !== 'running' || this.audioContext !== ctx) return;
    const trackEnded =
      stream?.getTracks().some((t) => t.readyState === 'ended') ?? false;
    if (trackEnded || (ctx.state as string) !== 'running') {
      await this.handleMicLost();
    }
  }

  private async handleMicLost(): Promise<void> {
    if (this.micLostHandled || this.status !== 'running') return;
    this.micLostHandled = true;
    await this.stop();
    this.callbacks.onError?.(MIC_LOST_MESSAGE);
  }
}
