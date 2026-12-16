// 0.6.3 hand marks: kept with the comparison by the new sheet's file (name, page, size, date);
// what is read back is checked; a re-issued new sheet drops its marks (said); right-click finds the
// mark under the pointer; the screen cloud's scallops follow the box.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markKey, cleanMarks, restoreMarks, hitMark, cloudArcs, type HandMark } from '../src/ui/marks';

const ref = (rel: string, page = 0, size = 100, mtime = 5000) => ({ rel, page, size, mtime });
const pair = (neu: ReturnType<typeof ref> | null, old: ReturnType<typeof ref> | null = ref('old/' + (neu?.rel ?? 'x'))) => ({ key: neu?.rel ?? 'gone', neu, old });

test('a mark is kept by the new sheet only: a changed old file does not drop it', () => {
  const a = pair(ref('A-101.pdf'), ref('old/A-101.pdf', 0, 1));
  const b = pair(ref('A-101.pdf'), ref('old/A-101.pdf', 0, 999));
  assert.equal(markKey(a), markKey(b));
  assert.notEqual(markKey(a), markKey(pair(ref('A-101.pdf', 0, 101))), 'another new file: another key');
  assert.notEqual(markKey(a), markKey(pair(ref('A-101.pdf', 1))), 'another page: another key');
  assert.equal(markKey(pair(null)), '', 'no new sheet: no key');
});

test('marks read back are checked: kind, four finite numbers, smallest first; the rest is left out', () => {
  const good: HandMark = { kind: 'cloud', box: [1, 2, 3, 4] };
  assert.deepEqual(cleanMarks({ k: [good, { kind: 'hl', box: [9, 8, 1, 2] }] }), { k: [good, { kind: 'hl', box: [1, 2, 9, 8] }] });
  assert.deepEqual(cleanMarks({ k: [{ kind: 'pen', box: [1, 2, 3, 4] }, { kind: 'hl', box: [1, 2, 3] }, { kind: 'hl', box: [1, 2, NaN, 4] }, { kind: 'hl', box: '1,2,3,4' }, null] }), {});
  assert.deepEqual(cleanMarks(null), {});
  assert.deepEqual(cleanMarks('x'), {});
  assert.deepEqual(cleanMarks([good]), {});
});

test('restore: marks go back on the same new sheet; a re-issued one (same name and page, another file) drops them and is named', () => {
  const same = pair(ref('A-101.pdf')), again = pair(ref('A-102.pdf', 0, 222)), other = pair(ref('A-103.pdf'));
  const saved = { [markKey(same)]: [{ kind: 'cloud', box: [1, 1, 5, 5] }], [markKey(pair(ref('A-102.pdf')))]: [{ kind: 'hl', box: [2, 2, 6, 6] }], [markKey(pair(ref('Z-999.pdf')))]: [{ kind: 'hl', box: [0, 0, 1, 1] }] };
  const r = restoreMarks(saved, [same, again, other]);
  assert.deepEqual(r.marks, { [markKey(same)]: [{ kind: 'cloud', box: [1, 1, 5, 5] }] });
  assert.deepEqual(r.reissued, ['A-102.pdf'], 'the re-issued sheet is named; a sheet no longer in the set is not');
  assert.deepEqual(restoreMarks(undefined, [same]), { marks: {}, reissued: [] });
});

test('right-click finds the mark under the pointer - the smallest when they overlap; none outside', () => {
  const ms: HandMark[] = [{ kind: 'hl', box: [0, 0, 100, 100] }, { kind: 'cloud', box: [40, 40, 60, 60] }];
  assert.equal(hitMark(ms, 50, 50), 1);
  assert.equal(hitMark(ms, 10, 10), 0);
  assert.equal(hitMark(ms, 100, 100), 0, 'on the edge');
  assert.equal(hitMark(ms, 150, 10), -1);
  assert.equal(hitMark([], 1, 1), -1);
});

test('screen cloud: scallops of about the asked size all round the box, bulging outwards', () => {
  const arcs = cloudArcs(100, 100, 300, 200, 8);
  // perimeter 600 px, scallops ~16 px across: about 37
  assert.ok(arcs.length >= 30 && arcs.length <= 45, `${arcs.length} scallops`);
  for (const a of arcs) {
    assert.ok(a.r > 5 && a.r < 11, `radius ${a.r}`);
    // every centre on the box's edge
    const onX = Math.abs(a.x - 100) < 0.01 || Math.abs(a.x - 300) < 0.01, onY = Math.abs(a.y - 100) < 0.01 || Math.abs(a.y - 200) < 0.01;
    assert.ok(onX || onY, `centre ${a.x},${a.y} on the edge`);
    // the middle of each arc lies outside the box
    const mid = (a.a0 + a.a1) / 2, mx = a.x + Math.cos(mid) * a.r, my = a.y + Math.sin(mid) * a.r;
    assert.ok(mx < 100 || mx > 300 || my < 100 || my > 200, `arc middle ${mx},${my} outside`);
  }
  // a tiny box still gets a scallop on each side
  assert.ok(cloudArcs(0, 0, 3, 3, 8).length >= 4);
});
