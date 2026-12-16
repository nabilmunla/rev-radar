// 0.6.3 hand marks in the clouded PDF (report.ts): a purple cloud and a yellow highlighter box drawn
// by the person, apart from the numbered change clouds - on upright and turned pages; the summary
// page says what the purple and yellow are.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '..');

/** a sheet 842 x 595 as shown: a black line across y = 300 (as shown), turned by `rotate` in the file */
async function sheet(file: string, rotate: number) {
  const { PdfGen, loadMu } = await import('./gen/pdfgen');
  const mu = await loadMu();
  // (a page turned 90 / 270 is stored the other way round: 595 x 842)
  const turned = rotate % 180 !== 0;
  const g = new PdfGen(mu).page(turned ? 595 : 842, turned ? 842 : 595);
  if (!turned) g.line(40, 300, 800, 300, 3);
  // (file coordinates from the top left: turned 90 clockwise, shown x = 842 - y, shown y = x; 270: shown x = y, shown y = 595 - x)
  else if (rotate === 90) g.line(300, 842 - 40, 300, 842 - 800, 3);
  else g.line(595 - 300, 40, 595 - 300, 800, 3);
  const doc = mu.PDFDocument.openDocument(g.bytes(), 'application/pdf');
  if (rotate) doc.findPage(0).put('Rotate', rotate);
  fs.writeFileSync(file, doc.saveToBuffer('compress').asUint8Array());
}

async function pdfium() {
  const pf = await import('../src/engine/pdfium');
  const wasm = fs.readFileSync(path.join(ROOT, 'node_modules/@embedpdf/pdfium/dist/pdfium.wasm'));
  await pf.startPdfium(wasm.buffer.slice(wasm.byteOffset, wasm.byteOffset + wasm.byteLength) as ArrayBuffer);
  return pf;
}

test('hand marks: highlighter turns the paper yellow and leaves the ink dark, cloud is purple, both apart from the numbered changes', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rr-marks-'));
  try {
    const pf = await pdfium();
    const { exportReport } = await import('../src/engine/report');
    for (const rot of [0, 90, 270]) {
      const src = path.join(dir, `s${rot}.pdf`), out = path.join(dir, `o${rot}.pdf`);
      await sheet(src, rot);
      const hl = [200, 260, 400, 340], cl = [550, 100, 700, 200];
      const r = exportReport([{ path: src, page: 0, name: 'A-101', areas: [{ box: [100, 400, 200, 500], n: 1, note: 'Change 1' }], marks: [{ kind: 'cloud', box: cl }, { kind: 'hl', box: hl }] }], out, 'Rev Radar - old to new', [['Sheet', 'Status'], ['A-101', 'Changed']]);
      assert.equal(r.pages, 2, `rot ${rot}: summary + sheet`);
      // the sheet as shown, 1 px a point
      const id = 'chk' + rot;
      pf.openDoc(id, new Uint8Array(fs.readFileSync(out)));
      try {
        const { w, h } = pf.loadPage(id, 1);
        assert.deepEqual([Math.round(w), Math.round(h)], [842, 595], `rot ${rot}: shown size`);
        const px = pf.renderRGBA(id, 1, [1, 0, 0, 1, 0, 0], 842, 595, true);
        const at = (x: number, y: number) => [...px.slice((y * 842 + x) * 4, (y * 842 + x) * 4 + 3)];
        const paper = at(300, 280), ink = at(300, 300), outside = at(150, 300), clear = at(300, 200);
        assert.ok(paper[0] > 220 && paper[1] > 190 && paper[2] < 170, `rot ${rot}: paper inside the highlighter is yellow ${paper}`);
        assert.ok(ink[0] < 110 && ink[1] < 110 && ink[2] < 110, `rot ${rot}: the line under it stays dark ${ink}`);
        assert.ok(outside[0] < 110, `rot ${rot}: the line outside it is untouched ${outside}`);
        assert.ok(clear[0] > 245 && clear[1] > 245 && clear[2] > 245, `rot ${rot}: paper outside the box stays white ${clear}`);
        // the cloud: purple strokes round its box, nothing inside it
        let purple = 0;
        for (let y = 80; y < 220; y++) for (let x = 530; x < 720; x++) { const [r_, g_, b_] = at(x, y); if (r_ > 100 && b_ > 130 && g_ < 110) purple++; }
        assert.ok(purple > 100, `rot ${rot}: purple cloud drawn (${purple} px)`);
        assert.deepEqual(at(625, 150).map((v) => v > 245), [true, true, true], `rot ${rot}: inside the cloud stays white`);
      } finally { pf.closeDoc(id); }
      // the annotations: one numbered change (red), one hand cloud, one highlight - marks carry no number
      const { loadMu } = await import('./gen/pdfgen');
      const mu = await loadMu();
      const d = mu.PDFDocument.openDocument(fs.readFileSync(out), 'application/pdf');
      const an = d.loadPage(1).getAnnotations().map((a: { getType(): string; getContents(): string }) => `${a.getType()}:${a.getContents()}`);
      assert.ok(an.includes('Highlight:Marked by hand (highlighter)'), `rot ${rot}: ${an}`);
      assert.ok(an.includes('Ink:Marked by hand'), `rot ${rot}: ${an}`);
      assert.ok(an.includes('Ink:Change 1'), `rot ${rot}: the change cloud is as before ${an}`);
      // the summary says what purple and yellow mean - only when there are marks
      const sum = d.loadPage(0).toStructuredText().asText();
      assert.match(sum, /marked by hand/i, `rot ${rot}: legend on the summary page`);
    }
    // no marks: no legend
    const src = path.join(dir, 's0.pdf'), out = path.join(dir, 'plain.pdf');
    exportReport([{ path: src, page: 0, name: 'A-101', areas: [{ box: [100, 400, 200, 500], n: 1, note: 'Change 1' }] }], out, 'Rev Radar - old to new', [['Sheet', 'Status'], ['A-101', 'Changed']]);
    const { loadMu } = await import('./gen/pdfgen');
    const d = (await loadMu()).PDFDocument.openDocument(fs.readFileSync(out), 'application/pdf');
    assert.doesNotMatch(d.loadPage(0).toStructuredText().asText(), /marked by hand/i, 'no marks: no legend');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
