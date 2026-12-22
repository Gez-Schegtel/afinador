// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Lector mínimo del banco de guitarra `.sf3` (Spec 048): ubica cada muestra Vorbis con su nota y su
 * corrección de afinación. Puro (sin DOM ni Web Audio); no pretende leer cualquier SoundFont.
 */

export interface BankSample {
  /** Nota MIDI a la que está grabada la muestra. */
  readonly rootMidi: number;
  /** Corrección de afinación en cents que hay que sumar al reproducirla. */
  readonly correctionCents: number;
  /** Archivo Ogg Vorbis completo de la muestra. */
  readonly ogg: Uint8Array<ArrayBuffer>;
}

const SAMPLE_HEADER_BYTES = 46;
const VORBIS_FLAG = 0x10;

interface Chunk {
  readonly start: number;
  readonly size: number;
}

function tagAt(bytes: Uint8Array, at: number): string {
  return String.fromCharCode(bytes[at]!, bytes[at + 1]!, bytes[at + 2]!, bytes[at + 3]!);
}

/** Recorre el árbol RIFF y devuelve los bloques `smpl` y `shdr`. */
function findChunks(bytes: Uint8Array, view: DataView): { smpl: Chunk; shdr: Chunk } {
  if (bytes.length < 12 || tagAt(bytes, 0) !== 'RIFF' || tagAt(bytes, 8) !== 'sfbk') {
    throw new Error('El banco de sonido no es un SoundFont.');
  }
  const found = new Map<string, Chunk>();
  const walk = (from: number, to: number) => {
    let at = from;
    while (at + 8 <= to) {
      const tag = tagAt(bytes, at);
      const size = view.getUint32(at + 4, true);
      const start = at + 8;
      if (start + size > to) throw new Error('El banco de sonido está cortado.');
      if (tag === 'LIST') walk(start + 4, start + size);
      else found.set(tag, { start, size });
      at = start + size + (size % 2);
    }
  };
  walk(12, bytes.length);
  const smpl = found.get('smpl');
  const shdr = found.get('shdr');
  if (!smpl || !shdr) throw new Error('El banco de sonido no tiene muestras.');
  return { smpl, shdr };
}

/** Muestras del banco, de la más grave a la más aguda. Lanza un error si el archivo no sirve. */
export function readSf3Bank(data: ArrayBuffer): BankSample[] {
  const bytes = new Uint8Array(data);
  const view = new DataView(data);
  const { smpl, shdr } = findChunks(bytes, view);
  // alphaTab no salta el byte de relleno de RIFF: con un bloque impar descarta el banco sin avisar.
  if (smpl.size % 2 !== 0) throw new Error('El bloque de audio del banco tiene largo impar.');

  const samples: BankSample[] = [];
  // El último encabezado es el terminador «EOS».
  for (let k = 0; k < Math.floor(shdr.size / SAMPLE_HEADER_BYTES) - 1; k++) {
    const at = shdr.start + k * SAMPLE_HEADER_BYTES;
    const start = view.getUint32(at + 20, true);
    const end = view.getUint32(at + 24, true);
    if ((view.getUint16(at + 44, true) & VORBIS_FLAG) === 0 || end <= start || end > smpl.size) {
      throw new Error('El banco de sonido tiene una muestra inválida.');
    }
    samples.push({
      rootMidi: view.getUint8(at + 40),
      correctionCents: view.getInt8(at + 41),
      ogg: bytes.slice(smpl.start + start, smpl.start + end),
    });
  }
  if (samples.length === 0) throw new Error('El banco de sonido está vacío.');
  return samples.sort((a, b) => a.rootMidi - b.rootMidi);
}

/** Índice de la muestra grabada más cerca de `midi`. */
export function nearestSampleIndex(samples: readonly { readonly rootMidi: number }[], midi: number): number {
  let best = 0;
  for (let i = 1; i < samples.length; i++) {
    if (Math.abs(samples[i]!.rootMidi - midi) < Math.abs(samples[best]!.rootMidi - midi)) best = i;
  }
  return best;
}
