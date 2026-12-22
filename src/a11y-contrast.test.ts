// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';

interface NodeFsLike {
  readFileSync(path: URL, encoding: 'utf8'): string;
}

const builtinFs = (
  globalThis as unknown as {
    process?: { getBuiltinModule?: (name: string) => unknown };
  }
).process?.getBuiltinModule?.('node:fs') as NodeFsLike | undefined;

function parseRootVariables(cssText: string): Map<string, string> {
  const rootMatch = /:root\s*\{([^}]+)\}/.exec(cssText);
  if (!rootMatch?.[1]) {
    throw new Error('No se encontró bloque :root en src/index.css');
  }
  const vars = new Map<string, string>();
  for (const match of rootMatch[1].matchAll(/(--[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    vars.set(match[1]!, match[2]!.toLowerCase());
  }
  return vars;
}

function relativeLuminance(hex: string): number {
  const channels = [1, 3, 5].map((idx) => {
    const val = Number.parseInt(hex.slice(idx, idx + 2), 16) / 255;
    return val <= 0.03928 ? val / 12.92 : ((val + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * channels[0]! + 0.7152 * channels[1]! + 0.0722 * channels[2]!;
}

function contrastRatio(hexA: string, hexB: string): number {
  const la = relativeLuminance(hexA);
  const lb = relativeLuminance(hexB);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

describe('Contraste WCAG 2.2 AA en tokens CSS de src/index.css (Spec 024 §2.5)', () => {
  const indexCssRaw = builtinFs!.readFileSync(new URL('./index.css', import.meta.url), 'utf8');
  const vars = parseRootVariables(indexCssRaw);

  const getHex = (token: string): string => {
    const val = vars.get(token);
    if (!val) throw new Error(`Falta variable ${token} en :root`);
    return val;
  };

  it('todos los pares de texto cumplen relación de contraste >= 4,5:1', () => {
    const textPairs: ReadonlyArray<readonly [string, string]> = [
      ['--text-primary', '--bg-screen'],
      ['--text-primary', '--bg-panel'],
      ['--text-primary', '--bg-elevated'],
      ['--text-secondary', '--bg-screen'],
      ['--text-secondary', '--bg-panel'],
      ['--text-secondary', '--bg-elevated'],
      ['--text-muted', '--bg-screen'],
      ['--text-muted', '--bg-panel'],
      ['--text-muted', '--bg-elevated'],
      ['--ink-on-chassis', '--bg-chassis'],
      ['--brand-logo', '--bg-chassis'],
      ['--brand-logo', '--sand'],
      ['--bg-outer', '--select'],
      ['--bg-outer', '--led-amber'],
      ['--bg-outer', '--led-green'],
      ['--bg-outer', '--led-red'],
      ['--bg-screen', '--select'],
      ['--bg-panel', '--select'],
      ['--select', '--bg-screen'],
      ['--select', '--bg-panel'],
      ['--select', '--bg-elevated'],
      ['--led-green', '--bg-screen'],
      ['--led-green', '--bg-panel'],
      ['--led-amber', '--bg-screen'],
      ['--led-amber', '--bg-panel'],
      ['--led-red', '--bg-screen'],
      ['--led-red', '--bg-panel'],
    ];

    const failures: string[] = [];
    for (const [fg, bg] of textPairs) {
      const ratio = contrastRatio(getHex(fg), getHex(bg));
      if (ratio < 4.5) {
        failures.push(`${fg} (${getHex(fg)}) sobre ${bg} (${getHex(bg)}): ${ratio.toFixed(2)}:1 < 4.5:1`);
      }
    }
    expect(failures).toEqual([]);
  });

  it('todos los elementos gráficos (bordes, LEDs y puntos) cumplen >= 3,0:1', () => {
    const graphicPairs: ReadonlyArray<readonly [string, string]> = [
      ['--border-chassis', '--bg-screen'],
      ['--border-chassis', '--bg-panel'],
      ['--border-chassis', '--bg-elevated'],
      ['--border-subtle', '--bg-screen'],
      ['--border-subtle', '--bg-panel'],
      ['--gauge-idle', '--bg-screen'],
      ['--gauge-tick', '--bg-screen'],
      ['--gauge-tick-strong', '--bg-screen'],
      ['--gauge-led-off', '--bg-screen'],
      ['--gauge-center-idle', '--bg-screen'],
      ['--led-green', '--bg-elevated'],
      ['--led-amber', '--bg-elevated'],
      ['--led-red', '--bg-elevated'],
      ['--select', '--bg-elevated'],
    ];

    const failures: string[] = [];
    for (const [fg, bg] of graphicPairs) {
      const ratio = contrastRatio(getHex(fg), getHex(bg));
      if (ratio < 3.0) {
        failures.push(`${fg} (${getHex(fg)}) sobre ${bg} (${getHex(bg)}): ${ratio.toFixed(2)}:1 < 3.0:1`);
      }
    }
    expect(failures).toEqual([]);
  });
});
