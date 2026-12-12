// SPDX-License-Identifier: GPL-3.0-or-later
/**
 * Lector mínimo en Node puro de archivos PDF generados por Chromium (`page.pdf()`):
 * cuenta páginas, lee tamaños de página (`/MediaBox`), extrae el texto Unicode vía
 * `/ToUnicode` CMap y detecta trazos vectoriales sin depender de binarios externos.
 */
import zlib from 'node:zlib';

export interface PdfPageInfo {
  readonly pageNumber: number;
  readonly widthPt: number;
  readonly heightPt: number;
  readonly text: string;
  readonly hasVectorPaths: boolean;
  readonly hasNonFooterContent: boolean;
}

export interface PdfInspection {
  readonly pageCount: number;
  readonly pages: readonly PdfPageInfo[];
}

function parsePdfObjects(raw: string): Map<number, string> {
  const objects = new Map<number, string>();
  const headerRe = /(\d+)\s+\d+\s+obj\b/g;
  let match: RegExpExecArray | null;
  let pos = 0;

  while (pos < raw.length) {
    headerRe.lastIndex = pos;
    match = headerRe.exec(raw);
    if (!match) break;
    const id = Number(match[1]);
    let cursor = match.index + match[0].length;
    let bodyEnd = -1;

    // Saltar correctamente el contenido binario dentro de `stream ... endstream`.
    while (cursor < raw.length) {
      const nextEndObj = raw.indexOf('endobj', cursor);
      if (nextEndObj === -1) break;
      const nextStream = raw.indexOf('stream', cursor);
      if (nextStream !== -1 && nextStream < nextEndObj) {
        const afterKeyword = raw[nextStream + 6];
        const isValidStreamKeyword =
          afterKeyword === '\n' ||
          (afterKeyword === '\r' && raw[nextStream + 7] === '\n');
        if (isValidStreamKeyword) {
          const endStream = raw.indexOf('endstream', nextStream + 6);
          if (endStream !== -1) {
            cursor = endStream + 9;
            continue;
          }
        }
      }
      bodyEnd = nextEndObj;
      break;
    }

    if (bodyEnd === -1) break;
    objects.set(id, raw.slice(match.index + match[0].length, bodyEnd));
    pos = bodyEnd + 6;
  }

  return objects;
}

function inflateObjectStream(body: string): string {
  const startMatch = /stream\r?\n/.exec(body);
  if (!startMatch) return '';
  const dataStart = startMatch.index + startMatch[0].length;
  const endIdx = body.lastIndexOf('endstream');
  if (endIdx <= dataStart) return '';
  // Con `/Length` directo se toman exactamente esos bytes: recortar el salto de línea final a ciegas
  // se comía el último byte comprimido cuando era `\r` o `\n` (≈ 1 de cada 256 bloques) y el texto
  // de la página salía vacío (falla al azar de `pdf.spec.ts`, 12/12/2026).
  const declaredLength = /\/Length\s+(\d+)(?!\s+\d+\s+R)/.exec(body.slice(0, startMatch.index));
  let streamStr: string;
  if (declaredLength && dataStart + Number(declaredLength[1]) <= endIdx) {
    streamStr = body.slice(dataStart, dataStart + Number(declaredLength[1]));
  } else {
    streamStr = body.slice(dataStart, endIdx);
    if (streamStr.endsWith('\r\n')) streamStr = streamStr.slice(0, -2);
    else if (streamStr.endsWith('\n') || streamStr.endsWith('\r')) streamStr = streamStr.slice(0, -1);
  }

  const bytes = Buffer.from(streamStr, 'latin1');
  if (/\/FlateDecode\b/.test(body)) {
    try {
      return zlib.inflateSync(bytes).toString('latin1');
    } catch {
      return streamStr;
    }
  }
  return streamStr;
}

function resolveRef(objects: Map<number, string>, spec: string | undefined): string {
  if (!spec) return '';
  const ref = /^(\d+)\s+\d+\s+R$/.exec(spec.trim());
  if (ref) return objects.get(Number(ref[1])) ?? '';
  return spec;
}

function decodeUtf16Hex(hex: string): string {
  let out = '';
  for (let i = 0; i + 4 <= hex.length; i += 4) {
    out += String.fromCharCode(Number.parseInt(hex.slice(i, i + 4), 16));
  }
  return out || (hex.length === 2 ? String.fromCharCode(Number.parseInt(hex, 16)) : '');
}

function parseCMap(cmapText: string): { map: Map<string, string>; keyHexLen: number } {
  const map = new Map<string, string>();
  let keyHexLen = 4;

  for (const block of cmapText.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const entry of block[1]!.matchAll(/<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g)) {
      const key = entry[1]!.toUpperCase();
      keyHexLen = key.length;
      map.set(key, decodeUtf16Hex(entry[2]!));
    }
  }

  for (const block of cmapText.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    for (const rng of block[1]!.matchAll(
      /<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>\s*<([0-9A-Fa-f]+)>/g
    )) {
      const start = Number.parseInt(rng[1]!, 16);
      const end = Number.parseInt(rng[2]!, 16);
      const dst = Number.parseInt(rng[3]!, 16);
      keyHexLen = rng[1]!.length;
      for (let code = start; code <= end; code++) {
        map.set(
          code.toString(16).toUpperCase().padStart(keyHexLen, '0'),
          String.fromCharCode(dst + (code - start))
        );
      }
    }
  }

  return { map, keyHexLen };
}

function extractBalancedDict(source: string, key: string): string | null {
  const idx = source.indexOf(key);
  if (idx === -1) return null;
  const after = source.slice(idx + key.length).trimStart();
  const ref = /^(\d+\s+\d+\s+R)\b/.exec(after);
  if (ref) return ref[1]!;
  if (!after.startsWith('<<')) return null;

  let depth = 0;
  for (let i = 0; i < after.length - 1; i++) {
    if (after[i] === '<' && after[i + 1] === '<') {
      depth++;
      i++;
    } else if (after[i] === '>' && after[i + 1] === '>') {
      depth--;
      i++;
      if (depth === 0) return after.slice(0, i + 1);
    }
  }
  return null;
}

function collectPages(
  objects: Map<number, string>,
  nodeId: number,
  inheritedMediaBox: [number, number, number, number] | null,
  inheritedResources: string,
  out: Array<{
    body: string;
    mediaBox: [number, number, number, number] | null;
    resources: string;
  }>
): void {
  const body = objects.get(nodeId);
  if (!body) return;

  const boxMatch = /\/MediaBox\s*\[\s*([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s+([-\d.]+)\s*\]/.exec(
    body
  );
  const mediaBox: [number, number, number, number] | null = boxMatch
    ? [Number(boxMatch[1]), Number(boxMatch[2]), Number(boxMatch[3]), Number(boxMatch[4])]
    : inheritedMediaBox;

  const resSpec = extractBalancedDict(body, '/Resources');
  const resources = resSpec ? resolveRef(objects, resSpec) : inheritedResources;

  if (/\/Type\s*\/Page\b(?!s)/.test(body)) {
    out.push({ body, mediaBox, resources });
    return;
  }

  const kidsMatch = /\/Kids\s*\[([\s\S]*?)\]/.exec(body);
  if (!kidsMatch) return;
  for (const kidRef of kidsMatch[1]!.matchAll(/(\d+)\s+\d+\s+R/g)) {
    collectPages(objects, Number(kidRef[1]), mediaBox, resources, out);
  }
}

function extractPageText(
  content: string,
  fonts: Map<string, { map: Map<string, string>; keyHexLen: number }>
): string {
  let activeFont: { map: Map<string, string>; keyHexLen: number } | null = null;
  const parts: string[] = [];
  let inTextBlock = false;
  let currentBlock = '';

  for (const tok of content.matchAll(
    /(?:^|\s)(BT|ET)(?=\s|$)|\/([A-Za-z0-9_+.-]+)\s+[-\d.]+\s+Tf\b|<([0-9A-Fa-f]+)>\s*Tj\b|\[([\s\S]*?)\]\s*TJ\b/g
  )) {
    if (tok[1] === 'BT') {
      inTextBlock = true;
      currentBlock = '';
      continue;
    }
    if (tok[1] === 'ET') {
      if (currentBlock) parts.push(currentBlock);
      currentBlock = '';
      inTextBlock = false;
      continue;
    }
    if (tok[2]) {
      activeFont = fonts.get(tok[2]) ?? null;
      continue;
    }
    const hexRuns = tok[3]
      ? [tok[3]]
      : [...(tok[4] ?? '').matchAll(/<([0-9A-Fa-f]+)>/g)].map((m) => m[1]!);
    if (!activeFont) continue;

    let chunk = '';
    const step = activeFont.keyHexLen;
    for (const run of hexRuns) {
      for (let i = 0; i + step <= run.length; i += step) {
        const key = run.slice(i, i + step).toUpperCase();
        chunk += activeFont.map.get(key) ?? '';
      }
    }
    if (!chunk) continue;
    if (inTextBlock) {
      currentBlock += chunk;
    } else {
      parts.push(chunk);
    }
  }

  if (currentBlock) parts.push(currentBlock);
  return parts.join(' ').replace(/\s+/g, ' ').trim();
}

function detectVectorPaths(content: string): boolean {
  const withoutStrings = content
    .replace(/<[0-9A-Fa-f\s]*>/g, ' ')
    .replace(/\((?:\\.|[^\\)])*\)/g, ' ');
  const hasMoveOrShape = /(?:^|\s)(?:m|l|c|v|y|re)(?=\s|$)/.test(withoutStrings);
  const hasPaintOp = /(?:^|\s)(?:S|s|f|F|f\*|B|B\*)(?=\s|$)/.test(withoutStrings);
  return (hasMoveOrShape && hasPaintOp) || /(?:^|\s)Do(?=\s|$)/.test(withoutStrings);
}

/**
 * Inspecciona un PDF generado en memoria sin depender de herramientas externas.
 */
export function inspectPdf(buffer: Buffer): PdfInspection {
  const raw = buffer.toString('latin1');
  const objects = parsePdfObjects(raw);

  const rootMatch = /\/Root\s+(\d+)\s+\d+\s+R/.exec(raw);
  let pagesRootId: number | null = null;
  if (rootMatch) {
    const catalogBody = objects.get(Number(rootMatch[1])) ?? '';
    const pagesRef = /\/Pages\s+(\d+)\s+\d+\s+R/.exec(catalogBody);
    if (pagesRef) pagesRootId = Number(pagesRef[1]);
  }
  if (pagesRootId === null) {
    for (const [id, body] of objects) {
      if (/\/Type\s*\/Pages\b/.test(body)) {
        pagesRootId = id;
        break;
      }
    }
  }

  const orderedPages: Array<{
    body: string;
    mediaBox: [number, number, number, number] | null;
    resources: string;
  }> = [];

  if (pagesRootId !== null) {
    collectPages(objects, pagesRootId, null, '', orderedPages);
  }

  const pages: PdfPageInfo[] = orderedPages.map((entry, idx) => {
    const fonts = new Map<string, { map: Map<string, string>; keyHexLen: number }>();
    const fontDictSpec = extractBalancedDict(entry.resources, '/Font');
    const fontDict = fontDictSpec ? resolveRef(objects, fontDictSpec) : '';
    for (const fm of fontDict.matchAll(/\/([A-Za-z0-9_+.-]+)\s+(\d+)\s+\d+\s+R/g)) {
      const fontBody = objects.get(Number(fm[2])) ?? '';
      const toUni = /\/ToUnicode\s+(\d+)\s+\d+\s+R/.exec(fontBody);
      if (toUni) {
        const cmap = inflateObjectStream(objects.get(Number(toUni[1])) ?? '');
        fonts.set(fm[1]!, parseCMap(cmap));
      }
    }

    const contentChunks: string[] = [];
    const arrMatch = /\/Contents\s*\[([\s\S]*?)\]/.exec(entry.body);
    if (arrMatch) {
      for (const cr of arrMatch[1]!.matchAll(/(\d+)\s+\d+\s+R/g)) {
        contentChunks.push(inflateObjectStream(objects.get(Number(cr[1])) ?? ''));
      }
    } else {
      const singleMatch = /\/Contents\s+(\d+)\s+\d+\s+R/.exec(entry.body);
      if (singleMatch) {
        contentChunks.push(inflateObjectStream(objects.get(Number(singleMatch[1])) ?? ''));
      }
    }
    const content = contentChunks.join('\n');
    const text = extractPageText(content, fonts);
    const hasVectorPaths = detectVectorPaths(content);
    const nonFooterText = text.replace(/Página\s+\d+\s+de\s+\d+/gi, '').trim();
    const box = entry.mediaBox ?? [0, 0, 0, 0];

    return {
      pageNumber: idx + 1,
      widthPt: Math.abs(box[2] - box[0]),
      heightPt: Math.abs(box[3] - box[1]),
      text,
      hasVectorPaths,
      hasNonFooterContent: hasVectorPaths || nonFooterText.length > 0,
    };
  });

  return {
    pageCount: pages.length,
    pages,
  };
}
