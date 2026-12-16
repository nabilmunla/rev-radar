// Hand marks (0.6.3): a revision cloud or a yellow highlighter box the person draws on a sheet
// (toolbar Cloud / Highlighter, Shift + C / Shift + H). Kept with the comparison (the Recent list),
// drawn in the viewer, written into the clouded PDF (report.ts). Pure: unit-tested in tests/marks.test.ts.

/** a mark drawn by hand: box [x0, y0, x1, y1] in new-sheet points (as shown) */
export interface HandMark { kind: 'cloud' | 'hl'; box: number[] }
/** a comparison's marks, by markKey */
export type MarkSet = Record<string, HandMark[]>;

type Ref = { rel: string; page: number; size?: number; mtime?: number };

/**
 * What a sheet's marks are kept by: the NEW sheet's file - name, page, size and date. A changed old
 * file leaves the marks where they are (they sit on the new page); a new file under the same name
 * may be laid out afresh, and a cloud in the wrong place in an issued PDF is worse than none - its
 * marks are dropped, and said (restoreMarks). No new sheet: no marks ('').
 */
export const markKey = (p: { neu: Ref | null }): string => (p.neu ? `${p.neu.rel}#${p.neu.page}#${p.neu.size ?? ''}#${p.neu.mtime ? Math.round(p.neu.mtime) : ''}` : '');
/** the key without the file's size and date: the same sheet name and page */
const nameOnly = (k: string) => k.split('#').slice(0, 2).join('#');

/** marks as read back from the settings file: only well-formed ones, each box smallest first */
export function cleanMarks(raw: unknown): MarkSet {
  const out: MarkSet = {};
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
  for (const [k, list] of Object.entries(raw as Record<string, unknown>)) {
    if (!Array.isArray(list)) continue;
    const ok: HandMark[] = [];
    for (const m of list) {
      const b = (m as HandMark | null)?.box;
      if (!m || (m.kind !== 'cloud' && m.kind !== 'hl') || !Array.isArray(b) || b.length !== 4 || !b.every((v) => typeof v === 'number' && Number.isFinite(v))) continue;
      ok.push({ kind: m.kind, box: [Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])] });
    }
    if (ok.length) out[k] = ok;
  }
  return out;
}

/**
 * The marks kept from last time, put back on this run's sheets: the same new sheet - its marks; a
 * sheet issued again (same name and page, another file) - dropped, its key named in `reissued`; a
 * sheet no longer in the set - dropped quietly.
 */
export function restoreMarks(saved: unknown, pairs: { key: string; neu: Ref | null }[]): { marks: MarkSet; reissued: string[] } {
  const marks: MarkSet = {}, reissued: string[] = [];
  const clean = cleanMarks(saved);
  const byKey = new Map(pairs.filter((p) => p.neu).map((p) => [markKey(p), p]));
  const byName = new Map(pairs.filter((p) => p.neu).map((p) => [nameOnly(markKey(p)), p]));
  for (const [k, list] of Object.entries(clean)) {
    if (byKey.has(k)) marks[k] = list;
    else { const p = byName.get(nameOnly(k)); if (p) reissued.push(p.key); }
  }
  return { marks, reissued };
}

/** the mark under a point (sheet points): the smallest box holding it, edges included; -1: none */
export function hitMark(marks: HandMark[], x: number, y: number): number {
  let best = -1, ba = Infinity;
  marks.forEach((m, i) => {
    const b = m.box;
    if (x < b[0] || x > b[2] || y < b[1] || y > b[3]) return;
    const a = (b[2] - b[0]) * (b[3] - b[1]);
    if (a < ba) { ba = a; best = i; }
  });
  return best;
}

/** one scallop of a revision cloud: an arc round (x, y), radius r, from angle a0 to a1 (canvas: y down, clockwise) */
export interface Arc { x: number; y: number; r: number; a0: number; a1: number }
/**
 * A revision cloud round the screen box (x0, y0) - (x1, y1): half circles of about radius `r`
 * centred on its edges, bulging outwards, clockwise from the top left. Screen pixels, so the
 * scallops look the same at every zoom.
 */
export function cloudArcs(x0: number, y0: number, x1: number, y1: number, r: number): Arc[] {
  const out: Arc[] = [];
  // each edge walked clockwise; its outward side is to the left of the walk (canvas y down)
  const edge = (ax: number, ay: number, bx: number, by: number) => {
    const len = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.round(len / (2 * r)));
    const ux = (bx - ax) / n, uy = (by - ay) / n, rr = Math.hypot(ux, uy) / 2 || r / 2;
    // angle of the walk: the outward half circle runs from behind (walk + pi) round the outside to ahead (walk)
    const dir = Math.atan2(uy, ux);
    for (let i = 0; i < n; i++) out.push({ x: ax + ux * (i + 0.5), y: ay + uy * (i + 0.5), r: rr, a0: dir + Math.PI, a1: dir + 2 * Math.PI });
  };
  edge(x0, y0, x1, y0); edge(x1, y0, x1, y1); edge(x1, y1, x0, y1); edge(x0, y1, x0, y0);
  return out;
}
