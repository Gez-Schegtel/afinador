// SPDX-License-Identifier: GPL-3.0-or-later
import { MPMDetector } from '../core/dsp/mpm';
import { ANALYSIS_HOP_SIZE, ANALYSIS_WINDOW_SIZE, AnalysisFrontEnd } from '../core/dsp/frontend';
import { DetectionController } from '../core/dsp/detection-controller';
import type { WorkletCommandMessage, WorkletPitchMessage } from './worklet-messages';

declare abstract class AudioWorkletProcessor {
  readonly port: MessagePort;
  constructor();
  abstract process(
    inputs: Float32Array[][],
    outputs: Float32Array[][],
    parameters: Record<string, Float32Array>
  ): boolean;
}

declare function registerProcessor(
  name: string,
  processorCtor: new () => AudioWorkletProcessor
): void;

declare const sampleRate: number;

/**
 * Procesador de afinación: filtra (24–1800 Hz), decima a ~44.1/48 kHz si hace falta, arma
 * ventanas de 8192 muestras cada 1024 y detecta la altura con MPM + QIFFT (src/core/dsp/).
 * `DetectionController` elige las opciones de cada cuadro (límite de volumen adaptativo y, en el
 * modo Cuerdas, la cuerda enganchada). Sin asignaciones grandes por cuadro: todo se preasigna.
 */
class PitchWorkletProcessor extends AudioWorkletProcessor {
  private readonly frontEnd = new AnalysisFrontEnd(sampleRate);
  private readonly detector = new MPMDetector(ANALYSIS_WINDOW_SIZE);
  private readonly controller = new DetectionController();

  constructor() {
    super();
    this.port.onmessage = (event: MessageEvent<WorkletCommandMessage>) => {
      const data = event.data;
      if (data?.type === 'set-target') {
        this.controller.setTarget(data.targetHz);
        this.detector.reset();
      } else if (data?.type === 'set-strings') {
        this.controller.setStrings(data.stringsHz);
        this.detector.reset();
      }
    };
  }

  public process(inputs: Float32Array[][]): boolean {
    const channel = inputs[0]?.[0];
    if (!channel || channel.length === 0) {
      return true;
    }

    const frontEnd = this.frontEnd;
    const controller = this.controller;
    for (let i = 0; i < channel.length; i++) {
      if (frontEnd.push(channel[i]!)) {
        const narrowRange = controller.narrowRange;
        // El resultado del detector viaja tal cual, con la marca de rango angosto (sin otro objeto).
        const message = this.detector.detect(
          frontEnd.frame,
          frontEnd.analysisRate,
          controller.options()
        ) as WorkletPitchMessage;
        message.narrowRange = narrowRange;
        controller.observe(message, frontEnd.frame, ANALYSIS_HOP_SIZE);
        this.port.postMessage(message);
      }
    }
    return true;
  }
}

registerProcessor('pitch-worklet-processor', PitchWorkletProcessor);
