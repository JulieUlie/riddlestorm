// Riddlestorm engine: all the reasoning about words and texts, without any drawing.
// Pure functions, no DOM, so tests/data can run it in plain Node. Everything here is computed from data.js on the spot.
(() => {
  'use strict';
  const DEFAULT_WEIGHTS = { uses: 1, cultures: 2, links: 0.5, bridge: 0 };

  /** Seeded random (mulberry32): the same seed always gives the same storm, trial or estimate. */
  function random(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const hash = s => { let h = 2166136261; for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
  const pairKey = (a, b) => (a < b ? a + '|' + b : b + '|' + a);

  /** One list of texts with their culture's region filled in. `own` are the visitor's texts from the forge. */
  function buildItems(D, own = []) {
    const regionOf = {};
    for (const [id, r] of Object.entries(D.regions)) for (const c of r.cultures) regionOf[c] = id;
    return [
      ...D.riddles.map((r, i) => ({ id: 'r' + i, kind: 'riddle', text: r.q, orig: r.o || '', answer: r.a, culture: r.c, src: r.src, m: r.m, device: r.d, era: r.era || 'oral', short: r.s || '', open: !!r.x })),
      ...D.sayings.map((s, i) => ({ id: 's' + i, kind: 'saying', text: s.t, orig: s.o !== s.t ? s.o : '', answer: s.n, culture: s.c, src: s.src || 'Saying', m: s.m, device: s.d, era: s.era || 'oral' })),
      ...own.map(o => ({ id: 'u' + o.id, kind: o.kind, text: o.text, orig: '', answer: o.answer, culture: 'You', src: 'Your own', m: o.m, device: o.device || 'plain', era: 'modern', own: true, open: true }))
    ].map(it => ({ ...it, region: regionOf[it.culture] || 'own' }));
  }

  const FILTERS = ['region', 'era', 'kind', 'device'];
  const passes = (it, f) => FILTERS.every(k => !f[k] || it[k] === f[k]);

  /** Counts, links, weight and rank of every word for one set of texts and one formula. */
  function analyse(D, items, weights = DEFAULT_WEIGHTS) {
    const ids = Object.keys(D.concepts);
    const stats = {};
    ids.forEach(id => { stats[id] = { id, items: [], cultures: new Map(), regions: new Map(), eras: new Map(), devices: new Map(), links: new Map() }; });
    const bump = (m, k) => m.set(k, (m.get(k) || 0) + 1);
    items.forEach(it => it.m.forEach(a => {
      const s = stats[a];
      s.items.push(it);
      bump(s.cultures, it.culture); bump(s.regions, it.region); bump(s.eras, it.era); bump(s.devices, it.device);
      it.m.forEach(b => { if (b !== a) bump(s.links, b); });
    }));
    ids.forEach(id => { const s = stats[id]; s.R = s.items.length; s.C = s.cultures.size; s.B = s.links.size; });
    const model = { D, ids, items, stats, weights, N: items.length };
    between(model);
    ids.forEach(id => {
      const s = stats[id];
      s.raw = weights.uses * s.R + weights.cultures * s.C + weights.links * s.B + weights.bridge * s.bridge * 40;
    });
    const max = Math.max(...ids.map(id => stats[id].raw), 1e-9);
    model.ranked = ids.filter(id => stats[id].R > 0).sort((a, b) => stats[b].raw - stats[a].raw || a.localeCompare(b));
    ids.forEach(id => { stats[id].score = Math.round(100 * stats[id].raw / max); stats[id].rank = null; });
    model.ranked.forEach((id, i) => { stats[id].rank = i + 1; });
    fronts(model);
    model.ranked.forEach(id => { stats[id].role = role(model, id); });
    return model;
  }

  /** How much more often two words meet than chance would have it (lift): 1 = as expected, 3 = three times as often. */
  function lift(model, a, b) {
    const n = model.stats[a].links.get(b) || 0;
    return n ? (n * model.N) / (model.stats[a].R * model.stats[b].R) : 0;
  }
  /** Tie strength 0..1: rewards pairs that meet often and more than by chance; one shared text alone stays weak. */
  function tie(model, a, b) {
    const n = model.stats[a].links.get(b) || 0;
    if (!n) return 0;
    const expected = (model.stats[a].R * model.stats[b].R) / model.N;
    return (n / (n + 2)) * (n / (n + expected));
  }
  const cost = (model, a, b) => 1 / (0.05 + tie(model, a, b));

  /** Betweenness (Brandes): how often a word lies on the strongest route between two others. Scaled so the top bridge is 1. */
  function between(model) {
    const { ids, stats } = model, n = ids.length;
    const at = Object.fromEntries(ids.map((id, i) => [id, i]));
    const adj = ids.map(a => [...stats[a].links.keys()].map(b => [at[b], cost(model, a, b)]));
    const cb = new Float64Array(n);
    for (let s = 0; s < n; s++) {
      if (!adj[s].length) continue;
      const dist = new Float64Array(n).fill(Infinity), sigma = new Float64Array(n), done = new Uint8Array(n), prev = Array.from({ length: n }, () => []), order = [];
      dist[s] = 0; sigma[s] = 1;
      for (;;) {
        let v = -1;
        for (let i = 0; i < n; i++) if (!done[i] && dist[i] < Infinity && (v < 0 || dist[i] < dist[v])) v = i;
        if (v < 0) break;
        done[v] = 1; order.push(v);
        for (const [w, c] of adj[v]) {
          const d = dist[v] + c;
          if (d < dist[w] - 1e-9) { dist[w] = d; sigma[w] = sigma[v]; prev[w] = [v]; }
          else if (Math.abs(d - dist[w]) <= 1e-9 && !done[w]) { sigma[w] += sigma[v]; prev[w].push(v); }
        }
      }
      const delta = new Float64Array(n);
      for (let i = order.length - 1; i >= 0; i--) {
        const w = order[i];
        for (const v of prev[w]) delta[v] += (sigma[v] / sigma[w]) * (1 + delta[w]);
        if (w !== s) cb[w] += delta[w];
      }
    }
    const max = Math.max(...cb, 1e-9);
    ids.forEach((id, i) => { stats[id].bridge = cb[i] / max; });
  }

  /** Fronts: groups of words that keep each other's company (Louvain modularity). Deterministic: always the same order. */
  function fronts(model, resolution = 1.15) {
    const { stats, ranked } = model;
    let nodes = ranked.map((id, i) => ({ members: [id], i }));
    // ties, not raw counts, so that a heavy word does not drag everything into one group
    let W = ranked.map(a => ranked.map(b => (a === b ? 0 : tie(model, a, b) * (stats[a].links.get(b) || 0))));
    for (let pass = 0; pass < 10; pass++) {
      const n = nodes.length, deg = W.map(r => r.reduce((x, y) => x + y, 0)), m2 = deg.reduce((x, y) => x + y, 0) || 1;
      const com = nodes.map((_, i) => i), tot = deg.slice();
      let moved = false, any = true, guard = 0;
      while (any && guard++ < 50) {
        any = false;
        for (let i = 0; i < n; i++) {
          const to = new Map();
          for (let j = 0; j < n; j++) if (j !== i && W[i][j]) to.set(com[j], (to.get(com[j]) || 0) + W[i][j]);
          const own = com[i];
          tot[own] -= deg[i];
          let best = own, gain = (to.get(own) || 0) - resolution * tot[own] * deg[i] / m2;
          for (const [c, w] of to) { const g = w - resolution * tot[c] * deg[i] / m2; if (g > gain + 1e-9) { gain = g; best = c; } }
          tot[best] += deg[i];
          if (best !== own) { com[i] = best; any = moved = true; }
        }
      }
      if (!moved) break;
      const groups = [...new Set(com)];
      const next = groups.map(g => ({ members: nodes.filter((_, i) => com[i] === g).flatMap(x => x.members) }));
      const at = com.map(c => groups.indexOf(c));
      const W2 = groups.map(() => new Array(groups.length).fill(0));
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) W2[at[i]][at[j]] += W[i][j];
      nodes = next; W = W2;
    }
    model.fronts = nodes.map(x => x.members.sort((a, b) => stats[a].rank - stats[b].rank))
      .sort((a, b) => b.length - a.length || stats[a[0]].rank - stats[b[0]].rank)
      .map((members, i) => {
        const set = new Set(members);
        // the texts that belong to a front are those with at least two of its words
        const texts = model.items.filter(it => it.m.filter(x => set.has(x)).length >= 2);
        let inside = 0, all = 0;
        members.forEach(a => stats[a].links.forEach((w, b) => { all += w; if (set.has(b)) inside += w; }));
        return { i, members, name: members.slice(0, 3), texts, cohesion: all ? inside / all : 0 };
      });
    model.fronts.forEach(f => f.members.forEach(id => { stats[id].front = f.i; }));
  }

  /** What kind of word this is, in one phrase and one reason. */
  function role(model, id) {
    const s = model.stats[id], n = model.ranked.length;
    const top = [...s.regions.entries()].sort((a, b) => b[1] - a[1])[0];
    const own = [...s.links.entries()].reduce((o, [b, w]) => { o[1] += w; if (model.stats[b].front === s.front) o[0] += w; return o; }, [0, 0]);
    if (s.R < 4) return { name: 'Rare', why: `only ${s.R} text${s.R === 1 ? '' : 's'}, so read its numbers with care` };
    if (s.rank <= Math.max(3, n * 0.06)) return { name: 'Hub', why: 'one of the heaviest words, linked to most of the storm' };
    if (s.bridge > 0.45) return { name: 'Bridge', why: 'many of the strongest routes between other words run through it' };
    if (top && top[1] / s.R >= 0.5) return { name: 'Regional', why: 'at least half of its texts come from one region', region: top[0] };
    if (own[1] && own[0] / own[1] > 0.5) return { name: 'Loyal', why: 'it mostly appears with words from its own front' };
    if (s.regions.size >= 8) return { name: 'Worldwide', why: `it is used in ${s.regions.size} regions` };
    return { name: 'Wanderer', why: 'it turns up across many fronts without leading one' };
  }

  /** Words most tied to one word: by strength, not by plain count. */
  const closest = (model, id, n = 5) => [...model.stats[id].links.keys()]
    .map(b => ({ id: b, tie: tie(model, id, b), lift: lift(model, id, b), n: model.stats[id].links.get(b) }))
    .sort((a, b) => b.tie - a.tie || a.id.localeCompare(b.id)).slice(0, n);

  /** Strongest route from a to b. `skip` holds pair keys that may not be used. */
  function route(model, a, b, skip = new Set()) {
    const dist = { [a]: 0 }, prev = {}, done = new Set();
    for (;;) {
      let v = null;
      for (const k in dist) if (!done.has(k) && (v === null || dist[k] < dist[v])) v = k;
      if (v === null) return null;
      if (v === b) break;
      done.add(v);
      for (const w of model.stats[v].links.keys()) {
        if (done.has(w) || skip.has(pairKey(v, w))) continue;
        const d = dist[v] + cost(model, v, w);
        if (dist[w] === undefined || d < dist[w]) { dist[w] = d; prev[w] = v; }
      }
    }
    const path = [b];
    while (path[0] !== a) path.unshift(prev[path[0]]);
    return { path, cost: dist[b] };
  }
  /** Up to `n` different routes; each next one may not reuse a step of the ones before. Every step names the text that proves it. */
  function threads(model, a, b, n = 3) {
    if (a === b || !model.stats[a].R || !model.stats[b].R) return [];
    const skip = new Set(), out = [];
    // a direct meeting is reported separately, so routes always have at least one word in between
    skip.add(pairKey(a, b));
    while (out.length < n) {
      const r = route(model, a, b, skip);
      if (!r) break;
      const used = new Set();
      const steps = r.path.slice(1).map((to, i) => {
        const from = r.path[i], shared = together(model, [from, to]);
        // prefer a text not quoted yet, with few other tags: the clearest proof of this one step
        const proof = shared.slice().sort((x, y) => used.has(x.id) - used.has(y.id) || x.m.length - y.m.length)[0];
        used.add(proof.id);
        skip.add(pairKey(from, to));
        return { from, to, item: proof, n: shared.length, tie: tie(model, from, to) };
      });
      out.push({ path: r.path, steps, strength: 1 / (r.cost / steps.length) });
    }
    return out;
  }
  const together = (model, words) => model.items.filter(it => words.every(w => it.m.includes(w)));

  /** Texts most like this one: shared words, where rare words count for more. */
  function similar(model, item, n = 3, otherCulture = true) {
    const idf = w => Math.log(1 + model.N / (model.stats[w].R || 1));
    const size = it => it.m.reduce((s, w) => s + idf(w), 0);
    return model.items.filter(o => o.id !== item.id && (!otherCulture || o.culture !== item.culture)).map(o => {
      const shared = o.m.filter(w => item.m.includes(w));
      const sh = shared.reduce((s, w) => s + idf(w), 0);
      return { item: o, shared, score: sh / (size(item) + size(o) - sh) };
    }).filter(x => x.shared.length > 1).sort((a, b) => b.score - a.score || a.item.id.localeCompare(b.item.id)).slice(0, n);
  }

  /** Echo families with their texts looked up and the regions they reach. */
  function echoes(D, items) {
    return D.echoes.map((e, i) => {
      const texts = e.texts.map(t => items.find(it => it.text.startsWith(t))).filter(Boolean);
      return { i, name: e.name, note: e.note, total: e.texts.length, texts, cultures: [...new Set(texts.map(t => t.culture))], regions: [...new Set(texts.map(t => t.region))] };
    });
  }

  /** Two opposites: who weighs more, how often they meet, and who wins where. */
  function tension(model, t) {
    const A = model.stats[t.a], B = model.stats[t.b], both = together(model, [t.a, t.b]);
    const lean = A.R + B.R ? A.R / (A.R + B.R) : 0.5;
    const regions = [...new Set([...A.regions.keys(), ...B.regions.keys()])].map(r => ({ r, a: A.regions.get(r) || 0, b: B.regions.get(r) || 0 }))
      .filter(x => x.a + x.b >= 3).sort((x, y) => y.a / (y.a + y.b) - x.a / (x.a + x.b));
    return { ...t, na: A.R, nb: B.R, both, lean, lift: lift(model, t.a, t.b), regions };
  }

  /** What a group of texts (a region or a culture) says more than the rest: smoothed share against share. */
  function profile(model, pick) {
    const own = model.items.filter(pick), rest = model.items.filter(i => !pick(i));
    const count = list => { const c = {}; list.forEach(i => i.m.forEach(w => { c[w] = (c[w] || 0) + 1; })); return c; };
    const a = count(own), b = count(rest);
    const words = Object.keys(a).map(w => ({
      id: w, n: a[w], share: a[w] / own.length,
      // smoothing with half a text keeps one lucky hit from looking like a signature
      ratio: ((a[w] + 0.5) / (own.length + 1)) / (((b[w] || 0) + 0.5) / (rest.length + 1))
    }));
    const devices = {};
    own.forEach(i => { devices[i.device] = (devices[i.device] || 0) + 1; });
    return {
      n: own.length, items: own, words,
      top: words.slice().sort((x, y) => y.n - x.n || y.ratio - x.ratio || x.id.localeCompare(y.id)),
      signature: words.filter(w => w.n >= 2 && w.ratio > 1.2).sort((x, y) => y.ratio * Math.sqrt(y.n) - x.ratio * Math.sqrt(x.n)),
      devices: Object.entries(devices).sort((x, y) => y[1] - x[1])
    };
  }
  /** Cosine similarity of two profiles, 0..1. Rare words weigh more. */
  function likeness(model, p, q) {
    const idf = w => Math.log(1 + model.N / (model.stats[w].R || 1));
    const v = x => Object.fromEntries(x.words.map(w => [w.id, w.share * idf(w.id)]));
    const a = v(p), b = v(q), len = o => Math.sqrt(Object.values(o).reduce((s, x) => s + x * x, 0));
    const dot = Object.keys(a).reduce((s, k) => s + a[k] * (b[k] || 0), 0);
    return dot / (len(a) * len(b) || 1);
  }

  /** How sure is a rank? Draw the texts again `rounds` times at random (bootstrap) and see where each word lands: the middle 80%. */
  function rankSpread(model, rounds = 200, seed = 7) {
    const { ids, items, weights } = model, n = ids.length, N = items.length;
    const at = Object.fromEntries(ids.map((id, i) => [id, i]));
    const cult = [...new Set(items.map(i => i.culture))], cat = Object.fromEntries(cult.map((c, i) => [c, i]));
    const tags = items.map(i => i.m.map(m => at[m])), cs = items.map(i => cat[i.culture]), nc = cult.length;
    const rnd = random(seed), seen = ids.map(() => []);
    for (let r = 0; r < rounds; r++) {
      const uses = new Float64Array(n), c = new Uint8Array(n * nc), l = new Uint8Array(n * n), C = new Float64Array(n), L = new Float64Array(n);
      for (let k = 0; k < N; k++) {
        const i = Math.floor(rnd() * N), t = tags[i];
        for (const a of t) {
          uses[a]++;
          if (!c[a * nc + cs[i]]) { c[a * nc + cs[i]] = 1; C[a]++; }
          for (const b of t) if (a !== b && !l[a * n + b]) { l[a * n + b] = 1; L[a]++; }
        }
      }
      // the bridge part is kept as it is: recomputing every route 200 times would be slow and changes little
      const raw = ids.map((id, i) => weights.uses * uses[i] + weights.cultures * C[i] + weights.links * L[i] + weights.bridge * model.stats[id].bridge * 40);
      raw.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).forEach(([, i], pos) => seen[i].push(pos + 1));
    }
    return Object.fromEntries(ids.map((id, i) => {
      const s = seen[i].sort((a, b) => a - b);
      return [id, [s[Math.floor(rounds * 0.1)], s[Math.min(rounds - 1, Math.floor(rounds * 0.9))]]];
    }));
  }

  /** Pairs no text has put together yet, although they share many neighbours (Adamic-Adar): riddles still to be written. */
  function unwritten(model, n = 12, word = null) {
    const { ranked, stats } = model, out = [];
    for (let i = 0; i < ranked.length; i++) for (let j = i + 1; j < ranked.length; j++) {
      const a = ranked[i], b = ranked[j];
      if ((word && a !== word && b !== word) || stats[a].links.has(b)) continue;
      const via = [...stats[a].links.keys()].filter(x => stats[b].links.has(x));
      const score = via.reduce((s, x) => s + (tie(model, a, x) * tie(model, b, x)) / Math.log(2 + stats[x].B), 0);
      if (via.length) out.push({ a, b, score, via: via.sort((x, y) => tie(model, b, y) * tie(model, a, y) - tie(model, b, x) * tie(model, a, x)).slice(0, 3) });
    }
    return out.sort((x, y) => y.score - x.score || pairKey(x.a, x.b).localeCompare(pairKey(y.a, y.b))).slice(0, n);
  }

  /** Suggests words for a text somebody types: the word itself, simple forms of it, or a feeling it evokes. */
  const FORMS = { child: ['children'], foot: ['feet', 'step', 'steps', 'footprint'], life: ['live', 'lives', 'alive', 'born'], death: ['die', 'dies', 'dead'], thief: ['steal', 'steals', 'thieves'], time: ['hour', 'day', 'year', 'years', 'clock'], word: ['speak', 'say', 'says', 'letter'], silence: ['silent', 'quiet'], home: ['house', 'room'], road: ['path', 'way', 'journey', 'travel'], knowledge: ['know', 'knows', 'learn', 'wise'], shadow: ['dark', 'darkness'], light: ['lamp', 'candle', 'shine', 'shines'], hunger: ['hungry', 'eat', 'eats', 'food'], sleep: ['sleeps', 'bed'], wind: ['breath', 'air', 'storm'], fire: ['burn', 'burns', 'flame'], unity: ['together', 'share'], work: ['works', 'build'], eye: ['see', 'sees', 'look'], tongue: ['mouth', 'language'], tears: ['cry', 'weep'], money: ['pay', 'coin', 'rich'], ice: ['snow', 'frozen'], self: ['myself', 'mirror'], love: ['loves', 'beloved'], number: ['count', 'hundred', 'thousand'], king: ['queen', 'crown'], sea: ['ocean', 'wave', 'waves'], ship: ['boat', 'sail'] };
  function suggest(D, text) {
    const words = String(text).toLowerCase().match(/[\p{L}']+/gu) || [], set = new Set(words.flatMap(w => [w, w.replace(/s$/, '')]));
    return Object.keys(D.concepts).filter(id => set.has(id) || set.has(D.concepts[id].label.toLowerCase()) || (FORMS[id] || []).some(f => set.has(f)));
  }

  /* ---------- the trial ---------- */
  const shortAnswer = it => (it.short || it.answer.split(/[:;,(.]/)[0]).replace(/^["“]|["”]$/g, '').trim();
  const answerWords = s => s.toLowerCase().match(/[\p{L}]{3,}/gu) || [];
  /** Could these two answers both be right? Then they may not be offered together. */
  function clash(D, a, b) {
    const x = answerWords(a), y = answerWords(b), stop = new Set(['the', 'and', 'your', 'its', 'what', 'with']);
    if (x.some(w => !stop.has(w) && y.includes(w))) return true;
    return D.sameAnswer.some(g => x.some(w => g.includes(w)) && y.some(w => g.includes(w)));
  }
  const overlap = (a, b) => { const s = a.m.filter(w => b.m.includes(w)).length; return s / (a.m.length + b.m.length - s); };
  /** Riddles that can be asked, each with how hard it is (0..1) from its device, its length and how close other answers come. */
  function askable(D, items) {
    const pool = items.filter(i => i.kind === 'riddle' && !i.open);
    const hard = { voice: 0.3, metaphor: 0.45, paradox: 0.35, wordplay: 0.7, number: 0.55, trap: 0.75, wisdom: 0.6, contrast: 0.4 };
    return pool.map(it => {
      const near = pool.filter(o => o !== it).map(o => overlap(it, o)).sort((a, b) => b - a).slice(0, 4).reduce((a, b) => a + b, 0) / 4;
      const old = it.era === 'ancient' || it.era === 'medieval' ? 0.12 : 0;
      return { it, answer: shortAnswer(it), level: Math.min(1, (hard[it.device] ?? 0.5) * 0.75 + near * 0.5 + old) };
    }).sort((a, b) => a.level - b.level || a.it.id.localeCompare(b.it.id));
  }
  /** Answer choices. The deeper the ring, the more choices and the closer the wrong ones are in meaning. */
  function choices(D, pool, q, ring, rnd) {
    const want = 2 + Math.min(3, Math.floor((ring + 1) / 2)); // wrong answers: 2, 3, 3, 4, 4 for rings 0-4
    const near = pool.filter(o => o !== q).map(o => ({ o, s: overlap(q.it, o.it) * (ring / 4) + rnd() * (1 - ring * 0.2) })).sort((a, b) => b.s - a.s);
    const out = [q];
    for (const { o } of near) {
      if (out.length > want) break;
      if (out.every(x => !clash(D, x.answer, o.answer))) out.push(o);
    }
    for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
    return out.map(o => o.answer);
  }

  const api = { DEFAULT_WEIGHTS, FILTERS, random, hash, buildItems, passes, analyse, lift, tie, closest, threads, together, similar, echoes, tension, profile, likeness, rankSpread, unwritten, suggest, askable, choices, clash, shortAnswer };
  if (typeof window !== 'undefined') window.RS_ENGINE = api;
})();
