// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import type { ScoreCommand } from './command-core';
import { getFactoryExamples } from './factory-examples';
import { resolveTrackClef, type ScoreDocument } from './model';
import {
  createAddTrackCommand,
  createDuplicateTrackCommand,
  createRemoveTrackCommand,
  createReorderTrackCommand,
  createReplaceDocumentCommand,
  createUpdateMasterBarRangeCommand,
  createUpdateTrackConfigCommand,
} from './structure-commands';

const doc = getFactoryExamples().find((d) => d.tracks.length === 3)!;
const names = (d: ScoreDocument) => d.tracks.map((t) => t.name);

/** Ejecuta el comando y comprueba que deshacerlo deja la partitura idéntica. */
function run(command: ScoreCommand, from: ScoreDocument = doc): ScoreDocument {
  const before = structuredClone(from);
  const after = command.execute(from);
  expect(from, `${command.label}: no toca el original`).toEqual(before);
  expect(command.undo(after), `${command.label}: deshacer`).toEqual(before);
  for (const t of after.tracks) expect(t.bars, `${command.label}: ${t.name}`).toHaveLength(after.masterBars.length);
  return after;
}

describe('comandos de pistas', () => {
  it('duplica, mueve y elimina pistas, y se deshacen', () => {
    const [a, b, c] = names(doc);
    expect(names(run(createDuplicateTrackCommand(0)))).toEqual([a, `${a} (copia)`, b, c]);
    expect(names(run(createReorderTrackCommand(0, 2)))).toEqual([b, c, a]);
    expect(names(run(createRemoveTrackCommand(1)))).toEqual([a, c]);
  });

  it('un pedido imposible no cambia nada, y nunca queda sin pistas', () => {
    for (const command of [
      createDuplicateTrackCommand(9),
      createReorderTrackCommand(0, 9),
      createReorderTrackCommand(1, 1),
      createRemoveTrackCommand(-1),
      createRemoveTrackCommand(9),
    ]) {
      expect(run(command)).toEqual(doc);
    }
    const single = { ...doc, tracks: doc.tracks.slice(0, 1) };
    expect(run(createRemoveTrackCommand(0), single)).toEqual(single);
  });

  it('cada pista nueva nace con su clave, sus cuerdas y su sonido', () => {
    const added = (opts: Parameters<typeof createAddTrackCommand>[0]) => {
      const track = run(createAddTrackCommand(opts)).tracks.at(-1)!;
      return [resolveTrackClef(track), track.tuning.length, track.midiProgram, track.isPercussion];
    };
    expect(added({ name: 'Guitarra 2', family: 'guitar' })).toEqual(['treble-8vb', 6, 25, false]);
    expect(added({ name: 'Piano', family: 'keyboard' })).toEqual(['grand', 0, 0, false]);
    expect(added({ name: 'Batería 2', family: 'drums' })).toEqual(['percussion', 0, 0, true]);
    expect(added({ name: 'Bajo 2', family: 'bass', tuning: doc.tracks[0]!.tuning.slice(0, 4) })).toEqual([
      'bass-8vb', 4, 33, false,
    ]);
  });

  it('configurar una pista como percusión le quita las cuerdas', () => {
    const after = run(createUpdateTrackConfigCommand(0, { isPercussion: true, clef: 'percussion', family: 'drums' }));
    expect(after.tracks[0]!.tuning).toEqual([]);
    expect(run(createUpdateTrackConfigCommand(0, { capo: 2 })).tracks[0]!.capo).toBe(2);
  });
});

describe('comandos de toda la partitura', () => {
  it('cambiar el tempo respeta el alcance elegido y sus límites', () => {
    const bpms = (scope: 'single' | 'from-here' | 'all', bpm: number) =>
      run(createUpdateMasterBarRangeCommand(1, { bpm }, scope)).masterBars.map((mb) => mb.tempoChanges[0]?.bpm === bpm);
    const total = doc.masterBars.length;
    expect(bpms('single', 77)).toEqual(Array.from({ length: total }, (_, i) => i === 1));
    expect(bpms('from-here', 77)).toEqual(Array.from({ length: total }, (_, i) => i >= 1));
    expect(bpms('all', 77)).toEqual(Array(total).fill(true));
    const fast = run(createUpdateMasterBarRangeCommand(0, { bpm: 9999 }, 'single'));
    expect(fast.masterBars[0]!.tempoChanges[0]!.bpm).toBe(350);
  });

  it('restaurar una versión trae una copia, no la misma partitura', () => {
    const saved = getFactoryExamples()[0]!;
    const after = run(createReplaceDocumentCommand(saved, 'Restaurar «ayer»'));
    expect(after).toEqual(saved);
    expect(after).not.toBe(saved);
  });
});
