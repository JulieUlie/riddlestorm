import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { createContext, runInContext } from 'node:vm';
import { fileURLToPath } from 'node:url';

// The engine is plain JavaScript without a DOM: load it with the dataset and check its reasoning.
const box: any = createContext({ window: {} });
for (const f of ['data.js', 'engine.js']) runInContext(readFileSync(fileURLToPath(new URL('../../site/' + f, import.meta.url)), 'utf8'), box);
const D = box.window.RS_DATA, E = box.window.RS_ENGINE;
const items = E.buildItems(D), M = E.analyse(D, items);

// A tiny storm whose answers can be worked out by hand: two triangles joined by one bridge word "c-d".
const mini = {
  concepts: Object.fromEntries('abcdef'.split('').map(k => [k, { label: k }])), regions: { one: { cultures: ['X'] }, two: { cultures: ['Y'] } },
  riddles: [['a', 'b'], ['b', 'c'], ['a', 'c'], ['a', 'b'], ['b', 'c'], ['a', 'c'], ['c', 'd'], ['d', 'e'], ['e', 'f'], ['d', 'f'], ['d', 'e'], ['e', 'f'], ['d', 'f']]
    .map((m, i) => ({ q: 'q' + i, a: 'x', c: i < 7 ? 'X' : 'Y', src: '-', m, d: 'plain' })), sayings: []
};
const mm = E.analyse(mini, E.buildItems(mini));

test.describe('Layers of the dataset', () => {
  test('every text has a known device, era and region', () => {
    for (const i of items) {
      expect(Object.keys(D.devices), i.text).toContain(i.device);
      expect(Object.keys(D.eras), i.text).toContain(i.era);
      expect(Object.keys(D.regions), `${i.culture}: ${i.text}`).toContain(i.region);
    }
  });
  test('every original has a language code, so it is read and drawn correctly', () => {
    const own = D.languages.flatMap((l: any) => l.cultures);
    for (const i of items.filter((i: any) => i.orig)) expect(own.includes(i.culture) || !!D.codes[i.culture], i.culture).toBe(true);
  });
  test('tensions use known words and every echo text is found exactly once', () => {
    for (const t of D.tensions) { expect(D.concepts[t.a], t.a).toBeTruthy(); expect(D.concepts[t.b], t.b).toBeTruthy(); }
    for (const e of D.echoes) {
      for (const t of e.texts) expect(items.filter((i: any) => i.text.startsWith(t)).length, `${e.name}: ${t}`).toBe(1);
      expect(new Set(items.filter((i: any) => e.texts.some((t: string) => i.text.startsWith(t))).map((i: any) => i.culture)).size, e.name).toBeGreaterThan(1);
    }
  });
});

test.describe('Engine', () => {
  test('weight is uses + 2 × cultures + ½ × links', () => {
    for (const id of M.ids) { const s = M.stats[id]; expect(s.raw).toBeCloseTo(s.R + 2 * s.C + 0.5 * s.B, 9); }
    expect(M.stats[M.ranked[0]].score).toBe(100);
  });
  test('finds the bridge and the two groups in a storm small enough to check by hand', () => {
    expect(mm.fronts.map((f: any) => [...f.members].sort().join('')).sort()).toEqual(['abc', 'def']);
    const b = mm.stats; // c and d carry every route between the triangles
    expect(Math.min(b.c.bridge, b.d.bridge)).toBeGreaterThan(Math.max(b.a.bridge, b.b.bridge, b.e.bridge, b.f.bridge));
    expect(E.threads(mm, 'a', 'f')[0].path.join('')).toBe('acdf');
    expect(E.lift(mm, 'a', 'b')).toBeCloseTo(2 * 13 / (4 * 4), 9);
  });
  test('every step of a thread is proven by a text that holds both words', () => {
    for (let k = 0; k < 40; k++) {
      const a = M.ranked[(k * 7) % M.ranked.length], b = M.ranked[(k * 11 + 3) % M.ranked.length];
      if (a === b) continue;
      const seen = new Set<string>();
      for (const t of E.threads(M, a, b)) {
        expect(t.path[0]).toBe(a); expect(t.path[t.path.length - 1]).toBe(b); expect(t.path.length).toBeGreaterThan(2);
        for (const s of t.steps) {
          expect(s.item.m).toEqual(expect.arrayContaining([s.from, s.to]));
          const key = [s.from, s.to].sort().join('|'); expect(seen.has(key)).toBe(false); seen.add(key);
        }
      }
    }
  });
  test('every used word is in exactly one front', () => {
    const all = M.fronts.flatMap((f: any) => f.members);
    expect([...all].sort()).toEqual([...M.ranked].sort());
    expect(M.fronts.length).toBeGreaterThan(3); expect(M.fronts.length).toBeLessThan(12);
  });
  test('unwritten pairs really are unwritten', () => {
    for (const u of E.unwritten(M, 50)) expect(items.some((i: any) => i.m.includes(u.a) && i.m.includes(u.b))).toBe(false);
  });
  test('likely ranks are repeatable, and certain at the top', () => {
    const s = E.rankSpread(M), again = E.rankSpread(M);
    expect(JSON.stringify(s)).toBe(JSON.stringify(again));
    for (const id of M.ids) expect(s[id][0]).toBeLessThanOrEqual(s[id][1]);
    expect(Array.from(s.time)).toEqual([1, 1]);
  });
  test('every filter combination can be analysed, also an empty one', () => {
    for (const region of ['', ...Object.keys(D.regions)]) for (const era of ['', ...Object.keys(D.eras)]) for (const kind of ['', 'riddle', 'saying']) {
      const m = E.analyse(D, items.filter((i: any) => E.passes(i, { region, era, kind })));
      for (const id of m.ids) expect(Number.isFinite(m.stats[id].score)).toBe(true);
    }
    expect(E.analyse(D, []).ranked.length).toBe(0);
  });
  test('likeness is 1 with itself and the same both ways', () => {
    const p = E.profile(M, (i: any) => i.region === 'africa'), q = E.profile(M, (i: any) => i.region === 'north');
    expect(E.likeness(M, p, p)).toBeCloseTo(1, 9); expect(E.likeness(M, p, q)).toBeCloseTo(E.likeness(M, q, p), 9);
  });
  test('suggests words for a new text', () => {
    expect(E.suggest(D, 'My house eats the stars')).toEqual(expect.arrayContaining(['home', 'hunger', 'star']));
  });
});

test.describe('Trial', () => {
  const pool = E.askable(D, items);
  test('each riddle gets one right answer among distinct ones that cannot also be right, in every ring', () => {
    for (const q of pool) for (let ring = 0; ring < 5; ring++) {
      const c = E.choices(D, pool, q, ring, E.random(ring * 1000 + q.it.id.length));
      expect(c.filter((x: string) => x === q.answer), q.it.text).toHaveLength(1);
      expect(new Set(c).size).toBe(c.length);
      expect(c.length, q.it.text).toBe([3, 4, 4, 5, 5][ring]);
      for (const x of c) if (x !== q.answer) expect(E.clash(D, x, q.answer), `${q.answer} / ${x}`).toBe(false);
    }
  });
  test('koans without a fixed answer are never asked', () => {
    expect(pool.some((q: any) => q.it.culture === 'Japanese Zen')).toBe(false);
  });
});
