// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';

interface DirentLike {
  readonly name: string;
  isDirectory(): boolean;
  isFile(): boolean;
}

interface NodeFsLike {
  readdirSync(path: URL, options: { withFileTypes: true }): readonly DirentLike[];
  readFileSync(path: URL, encoding: 'utf8'): string;
}

const builtinFs = (
  globalThis as unknown as {
    process?: { getBuiltinModule?: (name: string) => unknown };
  }
).process?.getBuiltinModule?.('node:fs') as NodeFsLike | undefined;

const MAX_LINES = 600;

/**
 * Excepciones explícitas y justificadas para archivos preexistentes fuera del alcance de Spec 022 §2.1.
 * Conservan su tamaño actual como techo (ratchet) para impedir que sigan creciendo hasta refactorizarse.
 */
const LEGACY_FILE_LINE_CAPS: Readonly<Record<string, { max: number; reason: string }>> = {
  'core/tabs/scale-generator.ts': {
    max: 1557,
    reason: 'Generador procedimental de escalas y ejercicios (fuera de Spec 022 §2.1)',
  },
  'components/tabs/PracticePlayer.tsx': {
    max: 1491,
    reason: 'Reproductor de práctica (paneles ya extraídos a PracticeDrawers.tsx; fuera de §2.1)',
  },
  'core/tabs/factory-examples.ts': {
    max: 1144,
    reason: 'Catálogo declarativo de 26 ejercicios de fábrica de Specs 010 y 020',
  },
  'components/tabs/ScaleGym.tsx': {
    max: 1132,
    reason: 'Gimnasio de escalas y armonía de Specs 010/015/016 (fuera de §2.1)',
  },
  'core/rhythm/meters.ts': {
    max: 1012,
    reason: 'Núcleo puro de compases y timeline v2 de Spec 017 (fuera de §2.1)',
  },
  'core/tabs/scale-fingering.ts': {
    max: 806,
    reason: 'Algoritmos de digitaciones 3NPS/CAGED/sweep de Specs 010 y 015',
  },
  'components/tabs/ScaleNeckMap.tsx': {
    max: 780,
    reason: 'Mapa interactivo del diapasón completo de Spec 015',
  },
  'core/tabs/exporters/musicxml-exporter.ts': {
    max: 713,
    reason: 'Serializador MusicXML 4.0 de Specs 014 y 021',
  },
  'core/tabs/commands.ts': {
    max: 677,
    reason: 'Catálogo de comandos reversibles del Command Bus de Spec 013',
  },
  'sections/MetronomeSection.tsx': {
    max: 654,
    reason: 'Consola del metrónomo de Spec 017 (fuera de §2.1)',
  },
  'sections/TunerSection.tsx': {
    max: 635,
    reason: 'Consola del afinador de Specs 001/002/019 (fuera de §2.1)',
  },
};

function countLines(text: string): number {
  if (text.length === 0) return 0;
  return text.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n').length;
}

function collectSourceFiles(
  fs: NodeFsLike,
  dirUrl: URL,
  relPrefix = ''
): Array<{ relPath: string; lines: number }> {
  const results: Array<{ relPath: string; lines: number }> = [];
  const entries = fs
    .readdirSync(dirUrl, { withFileTypes: true })
    .slice()
    .sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      const childDirUrl = new URL(`${entry.name}/`, dirUrl);
      results.push(...collectSourceFiles(fs, childDirUrl, relPath));
      continue;
    }
    if (!entry.isFile()) continue;
    if (!/\.(ts|tsx)$/.test(entry.name)) continue;
    if (/\.test\.(ts|tsx)$/.test(entry.name) || entry.name.endsWith('.d.ts')) continue;
    const content = fs.readFileSync(new URL(entry.name, dirUrl), 'utf8');
    results.push({ relPath, lines: countLines(content) });
  }
  return results;
}

describe('Límite de tamaño de archivos en src/ (Spec 022)', () => {
  it(`ningún archivo fuente de src/ supera ${MAX_LINES} líneas salvo excepciones explícitas`, () => {
    expect(builtinFs).toBeDefined();
    const srcUrl = new URL('.', import.meta.url);
    const files = collectSourceFiles(builtinFs!, srcUrl);
    expect(files.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of files) {
      const limit = LEGACY_FILE_LINE_CAPS[file.relPath]?.max ?? MAX_LINES;
      if (file.lines > limit) {
        violations.push(`${file.relPath}: ${file.lines} líneas (máximo ${limit})`);
      }
    }

    expect(violations).toEqual([]);
  });

  it('ninguna excepción en LEGACY_FILE_LINE_CAPS quedó obsoleta', () => {
    expect(builtinFs).toBeDefined();
    const srcUrl = new URL('.', import.meta.url);
    const files = new Map(collectSourceFiles(builtinFs!, srcUrl).map((f) => [f.relPath, f.lines]));

    const stale: string[] = [];
    for (const [relPath, { max }] of Object.entries(LEGACY_FILE_LINE_CAPS)) {
      const actual = files.get(relPath);
      if (actual === undefined) {
        stale.push(`${relPath}: no existe`);
      } else if (actual <= MAX_LINES) {
        stale.push(`${relPath}: ya tiene ${actual} líneas (<= ${MAX_LINES})`);
      } else if (max < actual) {
        stale.push(`${relPath}: techo ${max} menor al actual ${actual}`);
      }
    }

    expect(stale).toEqual([]);
  });
});
