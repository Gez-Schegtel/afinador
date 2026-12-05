// SPDX-License-Identifier: GPL-3.0-or-later
import { mod12, pitchClassOf, spelledToMidi, type PitchName, type SpelledNote } from '../../music/spelling';
import type { ScaleDefinition } from '../../music/scales';
import { buildPcLookup, makeNote, positionBounds } from './fretboard-map';
import type { FrettedScaleNote, ScaleDegreeInfo, ScalePosition, SweepFormRequest } from './types';

/** Notas del arpegio que se barren: el arpegio entero, o la cuatríada de la escala (1-3-5-7). */
function sweepLookup(root: PitchName, scale: ScaleDefinition): Map<number, ScaleDegreeInfo> {
  const full = buildPcLookup(root, scale);
  if (scale.isArpeggio) return full;
  const rootPc = pitchClassOf(root);
  const chordPcs = new Set(scale.chordDegreeIndices.map((i) => mod12(rootPc + scale.intervals[i]!)));
  return new Map([...full].filter(([pc]) => chordPcs.has(pc)));
}

/**
 * Todas las formas de *sweep* del arpegio a lo largo del mástil, ordenadas del traste más grave al
 * más agudo: una por inversión (desde la fundamental, la 3.ª, la 5.ª…) y octava. Cada forma usa
 * notas **consecutivas** del arpegio, una por cuerda en las cuerdas internas y dos (ligadas) en la
 * cuerda aguda y, con 5 cuerdas, también en la grave (p. ej. La menor: 12–15 en la 5.ª … 12–17 en
 * la 1.ª). Si una nota no entra en la cuerda siguiente sin abrir más de 5 trastes, se toca en la
 * misma cuerda (cuatríadas como maj7). Se descartan las formas con cuerdas al aire, difíciles de
 * apagar al barrer, salvo que no exista ninguna otra.
 */
export function listSweepForms(req: SweepFormRequest): FrettedScaleNote[][] {
  const { tuning, root, scale } = req;
  if (tuning.length === 0) return [];
  const maxFret = req.maxFret ?? 22;
  const lookup = sweepLookup(root, scale);
  const count = Math.min(req.sweepStrings ?? (tuning.length >= 5 ? 5 : 3), tuning.length);
  const startString = tuning.length - count;
  const topString = tuning.length - 1;
  const startOpen = spelledToMidi(tuning[startString]!);
  const openOf = (sIdx: number) => spelledToMidi(tuning[sIdx]!);
  const quota = (sIdx: number) =>
    sIdx === topString || (sIdx === startString && count >= 5) ? 2 : 1;
  const nextChordTone = (midi: number) => {
    let m = midi + 1;
    while (!lookup.has(mod12(m))) m++;
    return m;
  };

  const buildForm = (startFret: number): FrettedScaleNote[] | null => {
    const form: FrettedScaleNote[] = [];
    let minFret = Infinity;
    let maxUsed = -Infinity;
    const fits = (fret: number) => {
      if (fret < 0 || fret > maxFret) return false;
      if (fret === 0) return true;
      return Math.max(maxUsed, fret) - Math.min(minFret, fret) <= 5;
    };
    const place = (sIdx: number, fret: number, midi: number) => {
      form.push(makeNote(sIdx, fret, midi, lookup.get(mod12(midi))!));
      if (fret > 0) {
        minFret = Math.min(minFret, fret);
        maxUsed = Math.max(maxUsed, fret);
      }
    };

    let sIdx = startString;
    let onString = 1;
    let midi = startOpen + startFret;
    place(sIdx, startFret, midi);
    while (!(sIdx === topString && onString >= quota(sIdx))) {
      midi = nextChordTone(midi);
      const here = midi - openOf(sIdx);
      const next = sIdx < topString ? midi - openOf(sIdx + 1) : -1;
      const wantsNext = onString >= quota(sIdx);
      if (sIdx < topString && (wantsNext || !fits(here)) && fits(next)) {
        sIdx++;
        onString = 1;
        place(sIdx, next, midi);
      } else if (fits(here)) {
        onString++;
        place(sIdx, here, midi);
      } else {
        return null;
      }
      if (form.length > 12) return null;
    }
    // Forma completa: sin cuota cumplida en la cuerda grave (p. ej. cortada por el último traste)
    // sería una copia parcial de la forma anterior.
    const onStart = form.filter((n) => n.stringIndex === startString).length;
    return onStart >= quota(startString) ? form : null;
  };

  const forms: FrettedScaleNote[][] = [];
  const startPcs = [...lookup.keys()];
  for (const pc of startPcs) {
    for (let fret = mod12(pc - mod12(startOpen)); fret <= maxFret; fret += 12) {
      const form = buildForm(fret);
      if (form) forms.push(form);
    }
  }
  const lowest = (f: readonly FrettedScaleNote[]) =>
    Math.min(...f.map((n) => (n.fret > 0 ? n.fret : 0)));
  // Arpegios de 5 notas en 3 cuerdas no entran completos: se quedan las formas con fundamental.
  const withRoot = forms.filter((f) => f.some((n) => n.role === 'root'));
  const candidates = withRoot.length > 0 ? withRoot : forms;
  const withoutOpen = candidates.filter((f) => f.every((n) => n.fret > 0));
  const pool = withoutOpen.length > 0 ? withoutOpen : candidates;
  return [...pool].sort((a, b) => lowest(a) - lowest(b) || a[0]!.midi - b[0]!.midi);
}

export function listSweepPositions(
  tuning: readonly SpelledNote[],
  root: PitchName,
  scale: ScaleDefinition,
  sweepStrings: 3 | 4 | 5 | undefined,
  maxFret: number
): ScalePosition[] {
  const count = sweepStrings ?? (tuning.length >= 5 ? 5 : 3);
  const forms = listSweepForms({ tuning, root, scale, sweepStrings: count, maxFret });
  return forms.map((notes, i) => {
    const bounds = positionBounds(notes);
    return {
      index: i + 1,
      minFret: bounds.minFret,
      maxFret: bounds.maxFret,
      label: `Posición ${i + 1} · traste ${bounds.minFret} (desde ${notes[0]!.degreeLabel})`,
      notes,
    };
  });
}
