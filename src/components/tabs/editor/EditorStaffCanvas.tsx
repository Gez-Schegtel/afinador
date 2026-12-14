// SPDX-License-Identifier: GPL-3.0-or-later
import { useState, type SetStateAction } from 'react';
import { formatPitchName, spelledToMidi, type Accidental, type SpelledNote } from '../../../core/music/spelling';
import { createCompleteBarRestsCommand, type CursorPosition, type ScoreCommand } from '../../../core/tabs/commands';
import { DURATION_OPTIONS } from '../../../core/tabs/editor-shortcuts';
import { resolveTrackClef, type MasterBar, type ScoreBar, type ScoreBeat, type ScoreDocument, type ScoreTrack } from '../../../core/tabs/model';
import { inspectVoiceRhythm } from '../../../core/tabs/rest-completion';
import { computeLedgerLines, computeTupletBrackets, formatBeatNotesLabel, keySignatureGlyphSteps, resolveBarDisplayBeats, spelledFromStaffLineStep, STAFF_CLEF_GEOMETRY, subClefsForTrack } from '../../../core/tabs/staff-notation';
import { RhythmTrafficLight } from '../RhythmTrafficLight';

interface EditorStaffCanvasProps {
  readonly doc: ScoreDocument;
  readonly cursor: CursorPosition;
  readonly activeTrack: ScoreTrack | undefined;
  readonly activeBar: ScoreBar | undefined;
  readonly currentMasterBar: MasterBar | undefined;
  readonly activeNoteId: string | undefined;
  readonly chordMode: boolean;
  readonly onSetCursor: (action: SetStateAction<CursorPosition>) => void;
  readonly onSelectNoteId: (noteId: string | undefined) => void;
  readonly onDispatchCommand: (cmd: ScoreCommand, batchExtra?: ScoreCommand[]) => void;
  readonly onWriteStaffPitch: (
    midi: number,
    opts: { barIndex: number; beatIndex: number; addToChord: boolean }
  ) => void;
}

const STEP_PX = 6;
const BEAT_WIDTH = 56;
const ACCIDENTAL_TEXT: Readonly<Record<Accidental, string>> = {
  [-2]: '𝄫',
  [-1]: '♭',
  [0]: '♮',
  [1]: '♯',
  [2]: '𝄪',
};
const REST_GLYPHS: Readonly<Record<number, string>> = {
  1: '𝄻',
  2: '𝄼',
  4: '𝄽',
  8: '𝄾',
  16: '𝄿',
  32: '𝅀',
  64: '𝅀',
};

function flagCountForDuration(d: number): number {
  if (d === 8) return 1;
  if (d === 16) return 2;
  if (d === 32) return 3;
  if (d === 64) return 4;
  return 0;
}

function resolvePointerCoords(
  svg: SVGSVGElement,
  clientX: number,
  clientY: number,
  svgWidth: number,
  svgHeight: number
): { x: number; y: number } {
  const rect = svg.getBoundingClientRect();
  const w = rect.width > 0 ? rect.width : svgWidth;
  const h = rect.height > 0 ? rect.height : svgHeight;
  return {
    x: ((clientX - rect.left) / w) * svgWidth,
    y: ((clientY - rect.top) / h) * svgHeight,
  };
}

export function EditorStaffCanvas({
  doc,
  cursor,
  activeTrack,
  activeBar,
  currentMasterBar,
  activeNoteId,
  chordMode,
  onSetCursor,
  onSelectNoteId,
  onDispatchCommand,
  onWriteStaffPitch,
}: EditorStaffCanvasProps) {
  const [hoverTarget, setHoverTarget] = useState<{
    barIndex: number;
    beatIndex: number;
    subStaffIndex: number;
    step: number;
    spelled: SpelledNote;
  } | null>(null);

  const trackClef = activeTrack ? resolveTrackClef(activeTrack) : 'treble';
  const subClefs = subClefsForTrack(trackClef);
  const isGrand = subClefs.length === 2;
  const svgHeight = isGrand ? 256 : 156;
  const baseYs = isGrand ? [90, 202] : [104];

  return (
    <>
      {activeBar && currentMasterBar && (
        <RhythmTrafficLight
          barIndex={cursor.barIndex}
          bar={activeBar}
          voiceIndex={cursor.voiceIndex}
          timeSignature={currentMasterBar.timeSignature}
          onCompleteWithRests={() =>
            onDispatchCommand(
              createCompleteBarRestsCommand(cursor.trackIndex, cursor.barIndex, cursor.voiceIndex)
            )
          }
        />
      )}

      <section className="panel-card editor-staff-panel" aria-label="Editor interactivo en pentagrama">
        <div className="editor-staff-strip">
          {activeTrack?.bars.map((bar, bi) => {
            const mb = doc.masterBars[bi];
            const prevMb = bi > 0 ? doc.masterBars[bi - 1] : undefined;
            const voice = bar.voices[cursor.voiceIndex] ?? bar.voices[0];
            const beats: readonly ScoreBeat[] = voice?.beats ?? [];
            const fifths = mb?.keySignature.fifths ?? 0;
            const num = mb?.timeSignature.numerator ?? 4;
            const den = mb?.timeSignature.denominator ?? 4;
            const status = mb ? inspectVoiceRhythm(beats, mb.timeSignature).status : 'complete';

            const showTimeSig =
              bi === 0 ||
              prevMb?.timeSignature.numerator !== num ||
              prevMb?.timeSignature.denominator !== den;
            const showKeySig = bi === 0 || (prevMb?.keySignature.fifths ?? 0) !== fifths;
            const keyGlyphCount = showKeySig ? Math.abs(fifths) : 0;
            const headerWidth = Math.max(
              44,
              32 + (keyGlyphCount > 0 ? keyGlyphCount * 9 + 6 : 0) + (showTimeSig ? 22 : 0)
            );
            const svgWidth = Math.max(220, headerWidth + beats.length * BEAT_WIDTH + 16);
            const hasRepeatEnd = (mb?.repeatEndCount ?? 0) > 1;
            const showDoubleBar = Boolean(mb?.isDoubleBar) && !hasRepeatEnd;

            const resolvedBeats = resolveBarDisplayBeats(beats, fifths, trackClef);
            const tupletBrackets = computeTupletBrackets(beats);

            const computeTargetAtPoint = (
              svg: SVGSVGElement,
              clientX: number,
              clientY: number
            ) => {
              const { x, y } = resolvePointerCoords(svg, clientX, clientY, svgWidth, svgHeight);
              const subStaffIndex =
                isGrand && y > (baseYs[0]! + baseYs[1]! - 8 * STEP_PX) / 2 ? 1 : 0;
              const rawStep = Math.round((baseYs[subStaffIndex]! - y) / STEP_PX);
              const step = Math.max(-8, Math.min(16, rawStep));
              const beatIndex = Math.max(
                0,
                Math.min(beats.length - 1, Math.floor((x - headerWidth) / BEAT_WIDTH))
              );
              const spelled = spelledFromStaffLineStep(step, subClefs[subStaffIndex]!, fifths);
              return { barIndex: bi, beatIndex, subStaffIndex, step, spelled };
            };

            return (
              <div
                key={bar.id}
                className={`editor-staff-bar-card status-${status} ${bi === cursor.barIndex ? 'is-current-bar' : ''}`}
              >
                <div className="editor-bar-header">
                  <span>
                    #{bi + 1} {mb?.section?.text ? `· ${mb.section.text}` : ''}
                  </span>
                  <span>
                    {mb?.repeatStart ? '|: ' : ''}
                    {num}/{den}
                    {hasRepeatEnd ? ` :|×${mb!.repeatEndCount}` : ''}
                    {showDoubleBar ? ' ||' : ''}
                    {mb?.fermata ? ' 𝄐' : ''}
                  </span>
                </div>

                <svg
                  className="editor-staff-svg"
                  viewBox={`0 0 ${svgWidth} ${svgHeight}`}
                  width={svgWidth}
                  height={svgHeight}
                  role="img"
                  aria-label={`Compás ${bi + 1} en ${num}/${den}`}
                  onPointerMove={(e) => setHoverTarget(computeTargetAtPoint(e.currentTarget, e.clientX, e.clientY))}
                  onPointerLeave={() => setHoverTarget((prev) => (prev?.barIndex === bi ? null : prev))}
                  onClick={(e) => {
                    const hit = computeTargetAtPoint(e.currentTarget, e.clientX, e.clientY);
                    const targetMidi = spelledToMidi(hit.spelled);
                    onWriteStaffPitch(targetMidi, {
                      barIndex: bi,
                      beatIndex: hit.beatIndex,
                      addToChord: chordMode || e.shiftKey,
                    });
                  }}
                >
                  {/* 5 líneas por cada pentagrama + barra vertical de cierre */}
                  {subClefs.map((subClef, sIdx) => {
                    const baseY = baseYs[sIdx]!;
                    const topY = baseY - 8 * STEP_PX;
                    const keyXStart = 28;
                    const tsX = keyXStart + (keyGlyphCount > 0 ? keyGlyphCount * 9 + 6 : 0);
                    return (
                      <g key={`${bar.id}-sub-${sIdx}`}>
                        {[0, 2, 4, 6, 8].map((lineStep) => {
                          const y = baseY - lineStep * STEP_PX;
                          return (
                            <line
                              key={lineStep}
                              x1={2}
                              x2={svgWidth - 4}
                              y1={y}
                              y2={y}
                              className="staff-line"
                            />
                          );
                        })}
                        <line x1={2} x2={2} y1={topY} y2={baseY} className="staff-barline" />
                        <line x1={svgWidth - 4} x2={svgWidth - 4} y1={topY} y2={baseY} className="staff-barline" />
                        {showDoubleBar && (
                          <line
                            x1={svgWidth - 8}
                            x2={svgWidth - 8}
                            y1={topY}
                            y2={baseY}
                            className="staff-barline staff-double-barline"
                          />
                        )}
                        <text
                          x={7}
                          y={
                            subClef === 'bass' || subClef === 'bass-8vb'
                              ? baseY - 22
                              : subClef === 'tenor'
                                ? baseY - 20
                                : subClef === 'alto'
                                  ? baseY - 14
                                  : baseY - 8
                          }
                          className="staff-clef-glyph"
                        >
                          {STAFF_CLEF_GEOMETRY[subClef].glyph}
                        </text>
                        {showKeySig &&
                          keySignatureGlyphSteps(fifths, subClef).map((kg, kIdx) => (
                            <text
                              key={`ks-${kIdx}`}
                              x={keyXStart + kIdx * 9}
                              y={baseY - kg.step * STEP_PX + 4}
                              className="staff-accidental-glyph"
                            >
                              {kg.symbol}
                            </text>
                          ))}
                        {showTimeSig && (
                          <g className="staff-timesig-text">
                            <text x={tsX + 2} y={baseY - 26}>
                              {num}
                            </text>
                            <text x={tsX + 2} y={baseY - 6}>
                              {den}
                            </text>
                          </g>
                        )}
                      </g>
                    );
                  })}

                  {isGrand && (
                    <line
                      x1={2}
                      x2={2}
                      y1={baseYs[0]! - 8 * STEP_PX}
                      y2={baseYs[1]!}
                      className="staff-barline"
                    />
                  )}

                  {/* Corchetes de grupos irregulares */}
                  {tupletBrackets.map((br, brIdx) => {
                    const x1 = headerWidth + br.startBeatIndex * BEAT_WIDTH + 10;
                    const x2 = headerWidth + (br.endBeatIndex + 1) * BEAT_WIDTH - 10;
                    const midX = (x1 + x2) / 2;
                    const brBottom = isGrand ? 31 : 34;
                    const brTop = isGrand ? 26 : 28;
                    const brTextY = isGrand ? 24 : 26;
                    return (
                      <g key={`tup-${brIdx}`} className="staff-tuplet-bracket">
                        <path
                          d={`M ${x1} ${brBottom} L ${x1} ${brTop} L ${x2} ${brTop} L ${x2} ${brBottom}`}
                          fill="none"
                        />
                        <text x={midX} y={brTextY} textAnchor="middle">
                          {br.ratio.enter}
                        </text>
                      </g>
                    );
                  })}

                  {/* Calderón al cierre del compás */}
                  {mb?.fermata && beats.length > 0 && (
                    <text
                      x={headerWidth + (beats.length - 1) * BEAT_WIDTH + BEAT_WIDTH / 2}
                      y={isGrand ? 38 : 44}
                      textAnchor="middle"
                      className="staff-fermata-glyph"
                    >
                      𝄐
                    </text>
                  )}

                  {/* Pulsos, notas, silencios y plicas */}
                  {beats.map((beat, bei) => {
                    const colX = headerWidth + bei * BEAT_WIDTH;
                    const cx = colX + BEAT_WIDTH / 2;
                    const isCaretBeat = bi === cursor.barIndex && bei === cursor.beatIndex;
                    const displayBeat = resolvedBeats[bei]!;
                    const dotsText = beat.dots === 2 ? '..' : beat.dots === 1 ? '.' : '';

                    return (
                      <g key={beat.id}>
                        {beat.chordSymbol && (
                          <text x={cx} y={14} textAnchor="middle" className="staff-chord-symbol">
                            {beat.chordSymbol}
                          </text>
                        )}
                        {isCaretBeat && (
                          <rect
                            x={colX + 3}
                            y={6}
                            width={BEAT_WIDTH - 6}
                            height={svgHeight - 12}
                            rx={6}
                            className="staff-beat-highlight"
                          />
                        )}

                        {displayBeat.notes.length === 0 ? (
                          subClefs.map((_, sIdx) => {
                            const baseY = baseYs[sIdx]!;
                            const restStep = beat.duration === 1 ? 6 : 4;
                            return (
                              <g key={`rest-${sIdx}`}>
                                <text
                                  x={cx}
                                  y={baseY - restStep * STEP_PX + 6}
                                  textAnchor="middle"
                                  className="staff-rest-glyph"
                                >
                                  {REST_GLYPHS[beat.duration] ?? '𝄽'}
                                </text>
                                {dotsText && (
                                  <text x={cx + 12} y={baseY - restStep * STEP_PX + 2} className="staff-dot-glyph">
                                    {dotsText}
                                  </text>
                                )}
                              </g>
                            );
                          })
                        ) : (
                          <>
                            {subClefs.map((_, sIdx) => {
                              const inSub = displayBeat.notes.filter((n) => n.subStaffIndex === sIdx);
                              if (inSub.length === 0 || beat.duration === 1) return null;
                              const stemDir = displayBeat.stemDirectionByStaff[sIdx] ?? 'up';
                              const baseY = baseYs[sIdx]!;
                              const minStep = inSub[0]!.staffLineStep;
                              const maxStep = inSub[inSub.length - 1]!.staffLineStep;
                              const stemX = stemDir === 'up' ? cx + 5.2 : cx - 5.2;
                              const yFrom = baseY - (stemDir === 'up' ? minStep : maxStep) * STEP_PX;
                              const tipOffset = stemDir === 'up' ? -28 : 28;
                              const yTo =
                                baseY - (stemDir === 'up' ? maxStep : minStep) * STEP_PX + tipOffset;
                              const flags = flagCountForDuration(beat.duration);
                              return (
                                <g key={`stem-${sIdx}`}>
                                  <line x1={stemX} x2={stemX} y1={yFrom} y2={yTo} className="staff-stem" />
                                  {Array.from({ length: flags }, (_, fi) => {
                                    const fy = stemDir === 'up' ? yTo + fi * 5 : yTo - fi * 5;
                                    const fEnd = stemDir === 'up' ? fy + 7 : fy - 7;
                                    return (
                                      <path
                                        key={fi}
                                        d={`M ${stemX} ${fy} Q ${stemX + 8} ${(fy + fEnd) / 2} ${stemX + 6} ${fEnd}`}
                                        fill="none"
                                        className="staff-stem"
                                      />
                                    );
                                  })}
                                </g>
                              );
                            })}

                            {displayBeat.notes.map((dn, dnIdx) => {
                              const baseY = baseYs[dn.subStaffIndex]!;
                              const nx = cx + dn.headShiftX * 11;
                              const ny = baseY - dn.staffLineStep * STEP_PX;
                              const isHollow = beat.duration <= 2;
                              const isActiveNote =
                                isCaretBeat &&
                                (activeNoteId ? dn.noteId === activeNoteId : dnIdx === 0);

                              return (
                                <g key={dn.noteId}>
                                  {dn.ledgerLines.map((lStep) => (
                                    <line
                                      key={lStep}
                                      x1={nx - 10}
                                      x2={nx + 10}
                                      y1={baseY - lStep * STEP_PX}
                                      y2={baseY - lStep * STEP_PX}
                                      className="staff-ledger-line"
                                    />
                                  ))}
                                  {dn.displayedAccidental !== null && (
                                    <text x={nx - 14} y={ny + 4} className="staff-accidental-glyph">
                                      {ACCIDENTAL_TEXT[dn.displayedAccidental]}
                                    </text>
                                  )}
                                  {dn.tieDestination && (
                                    <path
                                      d={`M ${nx - 16} ${ny + 4} Q ${nx - 10} ${ny + 11} ${nx - 5} ${ny + 3}`}
                                      fill="none"
                                      className="staff-tie-arc"
                                    />
                                  )}
                                  <ellipse
                                    cx={nx}
                                    cy={ny}
                                    rx={5.6}
                                    ry={4}
                                    transform={`rotate(-18 ${nx} ${ny})`}
                                    className={`staff-notehead ${isHollow ? 'is-hollow' : 'is-filled'} ${isActiveNote ? 'is-active' : ''}`}
                                  />
                                  {dotsText && (
                                    <text x={nx + 10} y={ny + 3} className="staff-dot-glyph">
                                      {dotsText}
                                    </text>
                                  )}
                                </g>
                              );
                            })}
                          </>
                        )}
                      </g>
                    );
                  })}

                  {/* Nota fantasma bajo el puntero */}
                  {hoverTarget && hoverTarget.barIndex === bi && (() => {
                    const gx = headerWidth + hoverTarget.beatIndex * BEAT_WIDTH + BEAT_WIDTH / 2;
                    const gBaseY = baseYs[hoverTarget.subStaffIndex]!;
                    const gy = gBaseY - hoverTarget.step * STEP_PX;
                    return (
                      <g className="staff-ghost-note">
                        {computeLedgerLines(hoverTarget.step).map((lStep) => (
                          <line
                            key={lStep}
                            x1={gx - 10}
                            x2={gx + 10}
                            y1={gBaseY - lStep * STEP_PX}
                            y2={gBaseY - lStep * STEP_PX}
                            className="staff-ledger-line"
                          />
                        ))}
                        <ellipse
                          cx={gx}
                          cy={gy}
                          rx={5.4}
                          ry={3.8}
                          transform={`rotate(-18 ${gx} ${gy})`}
                        />
                        <text x={gx} y={Math.max(12, gy - 8)} textAnchor="middle">
                          {formatPitchName(hoverTarget.spelled)}
                          {hoverTarget.spelled.octave}
                        </text>
                      </g>
                    );
                  })()}
                </svg>

                {/* Selector accesible por pulso debajo del pentagrama */}
                <div className="editor-staff-beats-bar">
                  {beats.map((beat, bei) => {
                    const isCaretBeat = bi === cursor.barIndex && bei === cursor.beatIndex;
                    const durShort =
                      DURATION_OPTIONS.find((d) => d.dur === beat.duration)?.shortName.toLowerCase() ??
                      `1/${beat.duration}`;
                    const notesLabel = formatBeatNotesLabel(beat, fifths, activeTrack);
                    const tupletTag = beat.tuplet ? ` [${beat.tuplet.enter}]` : '';
                    const dotsTag = beat.dots === 2 ? '..' : beat.dots === 1 ? '.' : '';
                    const chordAria = beat.chordSymbol ? `, acorde ${beat.chordSymbol}` : '';
                    const ariaText = beat.isRest
                      ? `Compás ${bi + 1}, pulso ${bei + 1}: silencio de ${durShort}${tupletTag}${chordAria}`
                      : `Compás ${bi + 1}, pulso ${bei + 1}: ${durShort} ${notesLabel}${tupletTag}${chordAria}`;

                    return (
                      <button
                        key={beat.id}
                        type="button"
                        className={`chip-btn ${isCaretBeat ? 'is-active' : ''}`}
                        aria-label={ariaText}
                        onClick={() => {
                          const firstNote = beat.notes[0];
                          onSetCursor({
                            ...cursor,
                            barIndex: bi,
                            beatIndex: bei,
                            ...(firstNote ? { stringIndex: firstNote.stringIndex } : {}),
                          });
                          onSelectNoteId(firstNote?.id);
                        }}
                      >
                        {beat.isRest ? `R/${beat.duration}` : notesLabel}
                        {dotsTag}
                        {tupletTag}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </>
  );
}
