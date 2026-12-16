// Hand marks fixture (0.6.2 Mark area, 0.6.3 Cloud / Highlighter): one A3 sheet, old and new, with two
// changes far apart - a note added near the top left, lines added near the bottom right (tests/e2e-handmarks.mjs).
//   npx tsx tests/gen/gen_markarea.ts <outDir>   (writes old/PRJ-AR-GA-02001.pdf, new/PRJ-AR-GA-02001.pdf)
import fs from 'node:fs';
import path from 'node:path';
import { loadMu, PdfGen } from './pdfgen';

const out = process.argv[2];
if (!out) throw new Error('usage: gen_markarea.ts <outDir>');
const W = 1191, H = 842;
const m = await loadMu();

function sheet(changed: boolean): Uint8Array {
  const g = new PdfGen(m).page(W, H);
  // border, a grid of walls, a title block - the same in both issues
  g.line(20, 20, W - 20, 20, 1.2).line(W - 20, 20, W - 20, H - 20, 1.2).line(W - 20, H - 20, 20, H - 20, 1.2).line(20, H - 20, 20, 20, 1.2);
  for (let x = 80; x < W - 260; x += 110) g.line(x, 60, x, H - 60, 0.8);
  for (let y = 60; y < H - 40; y += 90) g.line(60, y, W - 280, y, 0.8);
  g.line(W - 250, H - 160, W - 30, H - 160).text(W - 240, H - 150, 'SAMPLE TOWER', 12).text(W - 240, H - 120, 'PRJ-AR-GA-02001', 10);
  g.text(W - 240, H - 90, changed ? 'REV B' : 'REV A', 10);
  if (changed) {
    // top left: a note added
    g.text(150, 140, 'NEW OPENING 900 x 2100', 11);
    // bottom right: a partition and a door added
    g.line(700, 600, 820, 600, 1.4).line(700, 610, 820, 610, 1.4).line(760, 600, 760, 720, 1.4).line(770, 600, 770, 720, 1.4);
  }
  return g.bytes();
}

for (const [dir, changed] of [['old', false], ['new', true]] as const) {
  fs.mkdirSync(path.join(out, dir), { recursive: true });
  fs.writeFileSync(path.join(out, dir, 'PRJ-AR-GA-02001.pdf'), sheet(changed));
}
console.log('wrote', out);
