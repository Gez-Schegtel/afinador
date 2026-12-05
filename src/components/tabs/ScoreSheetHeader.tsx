// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Encabezado de la partitura en pantalla (Práctica y vista previa del Editor). alphaTab dibuja el
 * título, el subtítulo y los créditos con un interlineado fijo igual al tamaño de la letra y sin
 * forma de ajustarlo, así que esas líneas se ocultan en `createAlphaTabSettings` y se muestran acá
 * con un interlineado legible y los colores del tema (heredados de `.score-stage`).
 */
import type { ScoreDocument } from '../../core/tabs/model';

export interface ScoreSheetHeaderProps {
  readonly doc: Pick<ScoreDocument, 'title' | 'subtitle' | 'artist' | 'album' | 'copyright'>;
}

export function ScoreSheetHeader({ doc }: ScoreSheetHeaderProps) {
  const lines = [
    ['score-sheet-title', doc.title],
    ['score-sheet-subtitle', doc.subtitle],
    ['score-sheet-credits', doc.artist],
    ['score-sheet-credits', doc.album],
    ['score-sheet-copyright', doc.copyright],
  ].filter(([, text]) => text && text.trim().length > 0);
  if (lines.length === 0) return null;
  return (
    <header className="score-sheet-header">
      {lines.map(([className, text], i) => (
        <p key={i} className={className}>
          {text}
        </p>
      ))}
    </header>
  );
}
