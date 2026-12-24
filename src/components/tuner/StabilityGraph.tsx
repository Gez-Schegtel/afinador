// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Gráfico en canvas a 60 FPS del monitor de estabilidad de los últimos 4 segundos (Spec 026 §2.2).
 * Lee el buffer circular preasignado vía `ref` en `requestAnimationFrame`, sin asignaciones por
 * cuadro ni re-renders en cada paquete de audio (`GEMINI.md` §3.1).
 */

import { useEffect, useRef } from 'react';
import {
  STABILITY_MAX_CENTS,
  STABILITY_MIN_CENTS,
  STABILITY_NOTE_GAP_MS,
  STABILITY_WINDOW_MS,
  type AttackSustainSummary,
  type StabilityRingBuffer,
} from '../../core/music/intonation';
import { IN_TUNE_TOLERANCE_CENTS } from '../../core/music/notes';

interface StabilityGraphProps {
  readonly bufferRef: React.RefObject<StabilityRingBuffer>;
  readonly summary: AttackSustainSummary | null;
  readonly isListening: boolean;
}

function readGraphColors() {
  const css = getComputedStyle(document.documentElement);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    screen: v('--bg-screen', '#140c21'),
    grid: v('--border-subtle', '#846392'),
    muted: v('--text-muted', '#bca0d6'),
    select: v('--select', '#c9a0ea'),
    green: v('--led-green', '#10b981'),
    amber: v('--led-amber', '#f59e0b'),
  };
}

export function StabilityGraph({ bufferRef, summary, isListening }: StabilityGraphProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const isListeningRef = useRef(isListening);

  useEffect(() => {
    isListeningRef.current = isListening;
  }, [isListening]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const colors = readGraphColors();
    const size = { w: 1, h: 1 };
    let rafId = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      size.w = rect.width;
      size.h = rect.height;
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const motionMq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;
    let reducedMotion = motionMq?.matches ?? false;
    const handleMotionChange = (ev: MediaQueryListEvent) => {
      reducedMotion = ev.matches;
    };
    motionMq?.addEventListener?.('change', handleMotionChange);

    const padL = 34;
    const padR = 20;
    const padT = 10;
    const padB = 18;
    const spanCents = STABILITY_MAX_CENTS - STABILITY_MIN_CENTS;

    const yForCents = (c: number, plotH: number): number => {
      const clamped = Math.max(STABILITY_MIN_CENTS, Math.min(STABILITY_MAX_CENTS, c));
      return padT + ((STABILITY_MAX_CENTS - clamped) / spanCents) * plotH;
    };

    const draw = (now: number) => {
      const w = size.w;
      const h = size.h;
      ctx.clearRect(0, 0, w, h);

      const plotW = Math.max(20, w - padL - padR);
      const plotH = Math.max(20, h - padT - padB);
      const buf = bufferRef.current;
      const tol = buf.toleranceCents;

      // Banda verde de tolerancia (±IN_TUNE_TOLERANCE_CENTS)
      const yTopTol = yForCents(tol, plotH);
      const yBotTol = yForCents(-tol, plotH);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
      ctx.fillRect(padL, yTopTol, plotW, Math.max(2, yBotTol - yTopTol));

      // Líneas horizontales y etiquetas (-25, 0, +25 cents)
      ctx.font = '600 10px ui-monospace, SFMono-Regular, monospace';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'right';

      for (const level of [25, 10, 0, -10, -25]) {
        const y = yForCents(level, plotH);
        ctx.strokeStyle = level === 0 ? colors.green : colors.grid;
        ctx.globalAlpha = level === 0 ? 0.65 : 0.35;
        ctx.lineWidth = level === 0 ? 1.4 : 1;
        ctx.beginPath();
        ctx.moveTo(padL, y);
        ctx.lineTo(padL + plotW, y);
        ctx.stroke();

        if (level === 25 || level === 0 || level === -25) {
          ctx.globalAlpha = 0.9;
          ctx.fillStyle = colors.muted;
          ctx.fillText(level > 0 ? `+${level}` : String(level), padL - 6, y);
        }
      }

      // Grilla vertical de segundos (-4s .. 0s)
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      for (let sec = 0; sec <= 4; sec++) {
        const x = padL + (sec / 4) * plotW;
        ctx.globalAlpha = 0.25;
        ctx.strokeStyle = colors.grid;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, padT);
        ctx.lineTo(x, padT + plotH);
        ctx.stroke();

        ctx.globalAlpha = 0.8;
        ctx.fillStyle = colors.muted;
        const label = sec === 4 ? 'ahora' : `-${4 - sec}s`;
        ctx.fillText(label, x, padT + plotH + 4);
      }

      const len = buf.length;
      if (len > 0) {
        const start = buf.startIndex();
        const cap = buf.capacity;
        const lastPhysIdx = (start + len - 1) % cap;
        const latestTimeMs = buf.times[lastPhysIdx]!;
        const tEnd =
          isListeningRef.current && !reducedMotion && now - latestTimeMs <= STABILITY_WINDOW_MS
            ? now
            : latestTimeMs;
        const tStart = tEnd - STABILITY_WINDOW_MS;

        // Marcas verticales de ataque
        ctx.globalAlpha = 0.75;
        ctx.strokeStyle = colors.amber;
        ctx.lineWidth = 1.4;
        for (let i = 0; i < len; i++) {
          const phys = (start + i) % cap;
          const t = buf.times[phys]!;
          if (t < tStart || t > tEnd) continue;
          if ((buf.flags[phys]! & 1) !== 0) {
            const x = padL + ((t - tStart) / STABILITY_WINDOW_MS) * plotW;
            ctx.beginPath();
            ctx.moveTo(x, padT);
            ctx.lineTo(x, padT + plotH);
            ctx.stroke();
          }
        }

        // Trazo continuo por nota sin asignaciones de memoria
        ctx.globalAlpha = 0.95;
        ctx.strokeStyle = colors.select;
        ctx.lineWidth = 2.2;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        ctx.beginPath();

        let hasOpenPath = false;
        let prevMidi = -1;
        let prevTime = -Infinity;

        for (let i = 0; i < len; i++) {
          const phys = (start + i) % cap;
          const t = buf.times[phys]!;
          if (t < tStart || t > tEnd) continue;

          const x = padL + ((t - tStart) / STABILITY_WINDOW_MS) * plotW;
          const y = yForCents(buf.cents[phys]!, plotH);
          const midi = buf.midis[phys]!;
          const isBreak =
            !hasOpenPath ||
            (buf.flags[phys]! & 1) !== 0 ||
            midi !== prevMidi ||
            t - prevTime > STABILITY_NOTE_GAP_MS;

          if (isBreak) {
            ctx.moveTo(x, y);
            hasOpenPath = true;
          } else {
            ctx.lineTo(x, y);
          }
          prevMidi = midi;
          prevTime = t;
        }
        if (hasOpenPath) {
          ctx.stroke();
        }
      }

      ctx.globalAlpha = 1;
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
      motionMq?.removeEventListener?.('change', handleMotionChange);
    };
  }, [bufferRef]);

  return (
    <section
      className="panel-card stability-card"
      aria-label="Curva de afinación (últimos 4 segundos)"
    >
      <div className="tabs-toolbar">
        <span className="calibration-label">CURVA DE AFINACIÓN (4 S)</span>
        <span className="calibration-range">Banda verde ±{IN_TUNE_TOLERANCE_CENTS} ct · Línea ámbar = ataque</span>
      </div>

      <canvas
        ref={canvasRef}
        className="stability-canvas"
        aria-hidden="true"
        data-testid="stability-graph"
      />

      <p className="tuning-changes stability-summary" role="status" aria-live="polite">
        {summary
          ? summary.text
          : isListening
            ? 'Tocá una nota sostenida para medir la caída del ataque al sustain.'
            : 'Activá el afinador para registrar la estabilidad temporal de cada nota.'}
      </p>
    </section>
  );
}
