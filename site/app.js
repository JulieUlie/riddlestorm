(() => {
  'use strict';
  const D = window.RS_DATA, E = window.RS_ENGINE;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const SYMF = '"Noto Sans Symbols 2", "Noto Sans Symbols", "Segoe UI Symbol", serif';
  const SANS = '"IBM Plex Sans", system-ui, sans-serif';
  const SERIF = 'Spectral, Georgia, serif';
  const EMOF = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  // Emoji are tinted gold so they sit in the storm's palette; a lit word shows its true colours.
  const EMO_TINT = 'sepia(0.75) saturate(1.5) hue-rotate(-8deg) brightness(1.05)';
  const $ = s => document.querySelector(s);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // Seeded random so the layout is the same on every visit.
  let seed = 20261117;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  /* ================= state + model ================= */
  // One state drives everything: the storm, the atlas, the drawer and the observatory are all redrawn from the same model.
  const LENSES = {
    weight: { label: 'Weight', hint: 'Bigger = heavier. Lightning favours heavy words.' },
    fronts: { label: 'Fronts', hint: 'Words that keep each other’s company share a colour. Lightning lights a whole front.' },
    bridges: { label: 'Bridges', hint: 'Bigger = more routes between other words run through it.' },
    tensions: { label: 'Tensions', hint: 'Opposites are wired together. Lightning jumps from one to the other.' },
    origins: { label: 'Origins', hint: 'Every riddle and saying takes the colour of its region.' }
  };
  const PALETTE = ['#8fb8ff', '#f0c96a', '#ff9e8a', '#8fd9b6', '#c9a6ff', '#f29fd0', '#7fd3e6', '#c8d67a', '#e0b08c', '#b9c4d9', '#ffffff'];
  const regionIds = Object.keys(D.regions);
  const regionColor = id => PALETTE[id === 'own' ? 10 : regionIds.indexOf(id)];
  const regionName = id => (D.regions[id] ? D.regions[id].label : 'Your own');
  const store = {
    get(key, fallback) { try { return JSON.parse(localStorage.getItem('riddlestorm.' + key)) ?? fallback; } catch { return fallback; } },
    set(key, value) { try { localStorage.setItem('riddlestorm.' + key, JSON.stringify(value)); return true; } catch { return false; } }
  };
  const ids = Object.keys(D.concepts);
  // Texts written in the forge live in this browser only. Anything malformed is dropped.
  const readOwn = () => {
    const list = store.get('own', []);
    return (Array.isArray(list) ? list : []).filter(o => o && o.id && typeof o.text === 'string' && typeof o.answer === 'string' && Array.isArray(o.m) && o.m.length && o.m.every(k => D.concepts[k]))
      .map(o => ({ ...o, kind: o.kind === 'saying' ? 'saying' : 'riddle' }));
  };
  let own = readOwn();
  let items = E.buildItems(D, own);

  const WEIGHT_MAX = { uses: 4, cultures: 4, links: 2, bridge: 2 };
  const allowed = { region: D.regions, era: D.eras, kind: { riddle: 1, saying: 1 }, device: D.devices };
  const freshState = () => ({ lens: 'weight', region: '', era: '', kind: '', device: '', weights: { ...E.DEFAULT_WEIGHTS } });
  /** The state can come from a shared link, so every value is checked. */
  function stateFromUrl() {
    const q = new URLSearchParams(location.search), st = freshState();
    if (Object.hasOwn(LENSES, q.get('lens') || '')) st.lens = q.get('lens');
    E.FILTERS.forEach(k => { const v = q.get(k); if (v && Object.hasOwn(allowed[k], v)) st[k] = v; });
    Object.keys(WEIGHT_MAX).forEach(k => { const v = parseFloat(q.get('w.' + k)); if (v >= 0) st.weights[k] = Math.min(WEIGHT_MAX[k], v); });
    if (Object.values(st.weights).every(v => v === 0)) st.weights = { ...E.DEFAULT_WEIGHTS };
    return st;
  }
  let state = stateFromUrl();
  function urlOf(st) {
    const q = new URLSearchParams();
    if (st.lens !== 'weight') q.set('lens', st.lens);
    E.FILTERS.forEach(k => { if (st[k]) q.set(k, st[k]); });
    Object.keys(WEIGHT_MAX).forEach(k => { if (st.weights[k] !== E.DEFAULT_WEIGHTS[k]) q.set('w.' + k, st.weights[k]); });
    const s = q.toString();
    return location.pathname + (s ? '?' + s : '');
  }
  const isFiltered = () => E.FILTERS.some(k => state[k]);
  const isTuned = () => Object.keys(WEIGHT_MAX).some(k => state.weights[k] !== E.DEFAULT_WEIGHTS[k]);
  const filterNames = () => [state.region && regionName(state.region), state.era && D.eras[state.era].label, state.kind && (state.kind === 'riddle' ? 'Riddles' : 'Sayings'), state.device && D.devices[state.device].label].filter(Boolean);

  const langOf = {};
  D.languages.forEach(L => L.cultures.forEach(c => { langOf[c] = L; }));
  const langAttr = c => {
    const code = langOf[c] ? langOf[c].code : (D.codes[c] || '');
    return `${code ? ` lang="${code}"` : ''}${D.rtl.includes(c) ? ' dir="rtl"' : ''}`;
  };

  let model, stats, ranked, base, spread = null;
  function rebuild() {
    model = E.analyse(D, items.filter(it => E.passes(it, state)), state.weights);
    stats = model.stats; ranked = model.ranked;
    // the plain storm (all texts, standard formula) is what every shift in rank is measured against
    base = isFiltered() || isTuned() ? E.analyse(D, items) : model;
    spread = null;
  }
  rebuild();
  /** Where a word's rank would land if we had collected a slightly different set of texts. Computed when first needed. */
  const spreadOf = id => (spread || (spread = E.rankSpread(model)))[id];

  const HIGH = 12; // the most symbolic words (gold score, extra glow)
  const isHigh = id => stats[id].rank && stats[id].rank <= HIGH;
  const symOf = id => D.concepts[id].e;
  const label = id => D.concepts[id].label;
  const cultureCount = new Set(items.filter(i => !i.own).map(i => i.culture)).size;
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const listeners = [];
  const onChange = fn => listeners.push(fn);
  /** Change the state, recompute, and let every part of the page redraw itself. */
  function setState(patch) {
    const lensOnly = Object.keys(patch).every(k => k === 'lens');
    state = { ...state, ...patch, weights: { ...state.weights, ...(patch.weights || {}) } };
    if (Object.values(state.weights).every(v => v === 0)) state.weights.uses = 1; // a formula of nothing ranks nothing
    history.replaceState(null, '', urlOf(state) + location.hash);
    if (!lensOnly) rebuild();
    listeners.forEach(fn => fn({ lensOnly }));
  }
  function setOwn(list) {
    const ok = store.set('own', list);
    own = list; items = E.buildItems(D, own);
    rebuild();
    listeners.forEach(fn => fn({ lensOnly: false }));
    return ok;
  }

  /* ================= static sections ================= */
  const LANG_SHOW = 4; // texts per language card before "Show more"
  const chip = id =>`<button type="button" class="chip" data-word="${id}"><span class="emo">${symOf(id)}</span>${esc(label(id))}</button>`;

  const SORTS = {
    weight: (a, b) => stats[a].rank - stats[b].rank,
    bridge: (a, b) => stats[b].bridge - stats[a].bridge || stats[a].rank - stats[b].rank,
    sure: (a, b) => (spreadOf(a)[1] - spreadOf(a)[0]) - (spreadOf(b)[1] - spreadOf(b)[0]) || stats[a].rank - stats[b].rank,
    shift: (a, b) => Math.abs(shiftOf(b)) - Math.abs(shiftOf(a)) || stats[a].rank - stats[b].rank,
    name: (a, b) => label(a).localeCompare(label(b))
  };
  const shiftOf = id => (base.stats[id].rank || 0) - stats[id].rank;
  function renderAtlas() {
    const list = ranked.slice().sort(SORTS[$('#atlasSort').value] || SORTS.weight);
    $('#rankList').innerHTML = list.map(id => {
      const s = stats[id], c = D.concepts[id], up = shiftOf(id), [lo, hi] = spreadOf(id);
      const hay = [c.label, ...c.evokes, ...c.angles, c.note].join(' ').toLowerCase();
      return `<li class="${isHigh(id) ? 'hi' : ''}" data-hay="${esc(hay)}"><button type="button" data-word="${id}">
      <span class="r-n">${s.rank}${up ? `<small class="${up > 0 ? 'up' : 'down'}"><span class="visually-hidden">${up > 0 ? 'up' : 'down'} </span>${up > 0 ? '↑' : '↓'}${Math.abs(up)}</small>` : ''}</span>
      <span class="r-sym emo" aria-hidden="true">${symOf(id)}</span>
      <span class="r-main"><span class="r-word">${esc(label(id))}</span>
        <span class="r-meta">${s.R} uses · ${s.C} cultures · ${s.B} links</span>
        <span class="r-evokes">${s.role.name} · ${lo === hi ? 'rank ' + lo + ' for certain' : `likely rank ${lo}–${hi}`}</span>
        <span class="r-bar"><i style="width:${s.score}%"></i></span></span>
      <span class="r-score">${s.score}</span></button></li>`;
    }).join('');
    filterAtlas();
  }

  // The language cards always show the whole collection, whatever the storm is tuned to.
  $('#langGrid').innerHTML = D.languages.map(L => {
    const its = items.filter(i => L.cultures.includes(i.culture))
      .sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'saying' ? -1 : 1));
    const counts = {};
    its.forEach(i => i.m.forEach(k => { counts[k] = (counts[k] || 0) + 1; }));
    const leans = Object.keys(counts).sort((a, b) => counts[b] - counts[a] || base.stats[b].raw - base.stats[a].raw).slice(0, 3);
    const dir = L.dir ? ` dir="${L.dir}"` : '';
    const more = its.length - LANG_SHOW;
    return `<article class="lang">
      <header><h3>${esc(L.name)}</h3><span class="native" lang="${L.code}"${dir}>${esc(L.native)}</span></header>
      <div class="leans">Leans on<div class="chips">${leans.map(chip).join('')}</div></div>
      <ul id="lang-${L.code}">${its.map((i, n) => `<li${n >= LANG_SHOW ? ' class="more"' : ''}>
        <span class="kind ${i.kind}">${i.kind === 'riddle' ? 'Riddle' : 'Saying'}</span>
        ${i.orig ? `<p class="orig" lang="${L.code}"${dir}>${esc(i.orig)}</p>` : ''}
        <p class="trans">${esc(i.text)}</p>
        ${i.kind === 'riddle'
          ? `<details><summary>Answer</summary>${esc(i.answer)}</details>`
          : `<p class="note">${esc(i.answer)}</p>`}
        <div class="chips">${i.m.map(chip).join('')}</div>
      </li>`).join('')}</ul>
      ${more > 0 ? `<button type="button" class="lang-more" aria-expanded="false" aria-controls="lang-${L.code}" data-more="${more}">Show ${more} more</button>` : ''}
    </article>`;
  }).join('');
  // Each card opens with a few texts; the rest fold out, so the page stays short on phones.
  $('#langGrid').addEventListener('click', e => {
    const b = e.target.closest('.lang-more');
    if (!b) return;
    const open = b.closest('.lang').classList.toggle('open');
    b.setAttribute('aria-expanded', String(open));
    b.textContent = open ? 'Show fewer' : `Show ${b.dataset.more} more`;
  });

  // Atlas search: word, what it evokes, opportunities, symbol note.
  const search = $('#atlasSearch'), atlasCount = $('#atlasCount');
  function filterAtlas() {
    const q = search.value.trim().toLowerCase();
    let n = 0;
    document.querySelectorAll('#rankList li').forEach(li => {
      const hit = !q || li.dataset.hay.includes(q);
      li.hidden = !hit; if (hit) n++;
    });
    atlasCount.textContent = q ? `${n} of ${ranked.length} words` : `${ranked.length} words`;
  }
  search.addEventListener('input', filterAtlas);
  $('#atlasSort').addEventListener('change', renderAtlas);
  renderAtlas();

  $('#countLine').textContent = `${D.riddles.length} riddles and ${D.sayings.length} sayings from ${cultureCount} cultures, tagged with ${ids.length} meanings.`;

  /* ================= drawer + mind map ================= */
  const drawer = $('#drawer'), drawerBody = $('#drawerBody');
  let sel = null, lastFocus = null;

  function mindmap(id) {
    const s = stats[id], c = D.concepts[id];
    const linked = E.closest(model, id, 5);
    const cults = [...s.cultures.entries()].sort((a, b) => b[1] - a[1]);
    const cultLeaves = cults.slice(0, 5).map(([k, v]) => ({ t: v > 1 ? `${k} ×${v}` : k }));
    if (cults.length > 5) cultLeaves.push({ t: `+${cults.length - 5} more` });
    const br = [
      { t: 'Evokes', col: '#8fb8ff', leaves: c.evokes.map(t => ({ t })) },
      { t: 'Opportunities', col: '#f0c96a', leaves: c.angles.map(t => ({ t })) },
      { t: 'Linked words', col: '#a9c4ee', leaves: linked.map(({ id: b }) => ({ t: symOf(b) + ' ' + label(b), id: b })) },
      { t: 'Cultures', col: '#f0cd96', leaves: cultLeaves }
    ];
    const W = 392, LH = 32, colX = [12, 206]; // 32: linked words stay 24px apart when the map shrinks to a phone (WCAG target size)
    const topN = Math.max(br[0].leaves.length, br[1].leaves.length);
    const botN = Math.max(br[2].leaves.length, br[3].leaves.length);
    const yC = topN * LH + 64;
    const H = yC + 44 + botN * LH + 18;
    let out = `<svg class="mindmap" viewBox="0 0 ${W} ${H}" role="group" aria-label="Mind map of ${esc(c.label)}">`;
    br.forEach((b, i) => {
      const x = colX[i % 2], top = i < 2;
      const hubY = top ? yC - 34 : yC + 44;
      const sx = x + 6;
      // curve from the centre to the hub
      out += `<path d="M${W / 2} ${yC} C ${W / 2} ${(yC + hubY) / 2}, ${sx} ${(yC + hubY) / 2}, ${sx} ${hubY + (top ? 6 : -16)}" fill="none" stroke="${b.col}" stroke-opacity=".55" stroke-width="1.5"/>`;
      out += `<text class="mm-hub" x="${x + 14}" y="${hubY}" style="fill:${b.col}">${esc(b.t)}</text>`;
      if (b.leaves.length) {
        const lastY = top ? hubY - b.leaves.length * LH : hubY + b.leaves.length * LH;
        out += `<line x1="${sx}" y1="${top ? hubY - 4 : hubY + 6}" x2="${sx}" y2="${lastY - 4}" stroke="${b.col}" stroke-opacity=".35"/>`;
      }
      b.leaves.forEach((l, j) => {
        const y = top ? hubY - (j + 1) * LH : hubY + (j + 1) * LH;
        out += `<line x1="${sx}" y1="${y - 4}" x2="${sx + 8}" y2="${y - 4}" stroke="${b.col}" stroke-opacity=".35"/>`;
        out += l.id
          // a 26px-tall invisible pad makes the whole row the tap target, not just the glyphs (WCAG target size, any font)
          ? `<g class="mm-link" data-word="${l.id}" tabindex="0" role="button" aria-label="${esc(l.t)}"><rect x="${x + 14}" y="${y - 18}" width="170" height="26" fill="transparent"/><text class="mm-leaf" x="${x + 18}" y="${y}">${esc(l.t)}</text></g>`
          : `<text class="mm-leaf" x="${x + 18}" y="${y}">${esc(l.t)}</text>`;
      });
    });
    const pillW = c.label.length * 11 + 58;
    out += `<rect x="${W / 2 - pillW / 2}" y="${yC - 18}" width="${pillW}" height="36" rx="18" fill="#16213d" stroke="#8fb8ff" stroke-opacity=".8"/>`;
    out += `<text x="${W / 2}" y="${yC + 6}" text-anchor="middle" style="font-weight:600;font-size:17px"><tspan style="font-family:${EMOF.replace(/"/g, "'")}">${symOf(id)}</tspan> ${esc(c.label)}</text>`;
    return out + '</svg>';
  }

  const bars = (rows, total) => `<ul class="bars">${rows.map(([t, n, col]) => `<li><span class="b-t">${esc(t)}</span><span class="b-track"><i style="width:${Math.round(100 * n / total)}%${col ? ';background:' + col : ''}"></i></span><span class="b-n">${n}</span></li>`).join('')}</ul>`;
  const byCount = m => [...m.entries()].sort((a, b) => b[1] - a[1]);
  /** What the engine makes of a word: its role, how sure its rank is, its ties, where it comes from, its opposites and its gaps. */
  function reading(id) {
    const s = stats[id];
    if (!s.R) return '<p class="d-symnote">No text in the part of the storm you are looking at uses this word.</p>';
    const [lo, hi] = spreadOf(id), front = model.fronts[s.front];
    const opp = D.tensions.filter(t => t.a === id || t.b === id).map(t => (t.a === id ? t.b : t.a));
    const gaps = E.unwritten(model, 3, id);
    return `<div class="d-read">
      <p><b>${s.role.name}.</b> ${esc(s.role.why[0].toUpperCase() + s.role.why.slice(1))}${s.role.region ? ' (' + esc(regionName(s.role.region)) + ')' : ''}.
        ${lo === hi ? `Its rank holds at ${lo} however the texts are reshuffled.` : `With a slightly different collection it would land between rank ${lo} and ${hi}.`}</p>
      <h3>Strongest ties</h3>
      <ul class="d-ties">${E.closest(model, id, 6).map(t => `<li><button type="button" class="chip" data-word="${t.id}"><span class="emo">${symOf(t.id)}</span>${esc(label(t.id))}</button> <span>${plural(t.n, 'shared text')}, ${t.lift.toFixed(1)}× as often as chance</span></li>`).join('')}</ul>
      <h3>Its front</h3>
      <div class="chips">${front.members.filter(x => x !== id).slice(0, 10).map(chip).join('')}</div>
      ${opp.length ? `<h3>Pulls against</h3><div class="chips">${opp.map(chip).join('')}</div>` : ''}
      <h3>Where it is said</h3>${bars(byCount(s.regions).map(([r, n]) => [regionName(r), n, regionColor(r)]), s.R)}
      <h3>When</h3>${bars(Object.keys(D.eras).filter(e => s.eras.get(e)).map(e => [D.eras[e].label, s.eras.get(e)]), s.R)}
      <h3>How</h3>${bars(byCount(s.devices).slice(0, 5).map(([d, n]) => [D.devices[d].label, n]), s.R)}
      ${gaps.length ? `<h3>Not written yet</h3><p class="d-gap">No text here joins these pairs, though their neighbours meet all the time.</p>
      <div class="chips">${gaps.map(g => `<button type="button" class="chip" data-forge="${g.a},${g.b}">${symOf(g.a)} ${esc(label(g.a))} + ${symOf(g.b)} ${esc(label(g.b))}</button>`).join('')}</div>` : ''}
      <p class="d-go"><button type="button" class="btn" data-thread="${id}">Find a thread from here</button></p>
    </div>`;
  }
  /** The nearest texts from other cultures, for under an answer. */
  function kin(it) {
    const near = E.similar(model, it, 2);
    return near.length ? `<div class="kin"><span>Close to it elsewhere</span>${near.map(n => `<p>${esc(n.item.text)} <i>${esc(n.item.culture)}, shares ${n.shared.map(label).map(esc).join(', ').toLowerCase()}</i></p>`).join('')}</div>` : '';
  }

  function openWord(id) {
    if (!D.concepts[id]) return;
    if (drawer.hidden) lastFocus = document.activeElement;
    sel = id;
    const s = stats[id];
    const list = s.items.slice().sort((a, b) => (a.kind === b.kind ? 0 : a.kind === 'riddle' ? -1 : 1));
    drawerBody.innerHTML = `
      <div class="d-head"><span class="d-sym emo lit" aria-hidden="true">${symOf(id)}</span>
        <div><h2>${esc(label(id))}</h2><span class="d-rank">${s.rank ? `#${s.rank} of ${ranked.length}` : 'Not in this selection'}${isHigh(id) ? ' · high symbolism' : ''}${isFiltered() ? ' · ' + esc(filterNames().join(', ')) : ''}</span></div></div>
      <p class="d-symnote">${D.concepts[id].sign ? `<span class="d-sign">${D.concepts[id].sign}</span>` : ''}${esc(D.concepts[id].note)}</p>
      <div class="d-stats">
        <div><b>${s.score}</b><span>weight</span></div>
        <div><b>${s.R}</b><span>uses</span></div>
        <div><b>${s.C}</b><span>cultures</span></div>
        <div><b>${s.B}</b><span>links</span></div>
      </div>
      <h3>Mind map</h3>
      ${mindmap(id)}
      ${reading(id)}
      <h3>Riddles &amp; sayings</h3>
      <ul class="d-items">${list.map(i => {
        return `<li class="${i.kind}">
          <p class="q">${esc(i.text)}</p>
          ${i.orig ? `<p class="src"${langAttr(i.culture)}>${esc(i.orig)}</p>` : ''}
          <span class="src">${i.kind === 'riddle' ? 'Riddle' : 'Saying'} · ${esc(i.culture)}${i.src && i.src !== 'Saying' ? ' · ' + esc(i.src) : ''}</span>
          <details><summary>${i.kind === 'riddle' ? 'Answer' : 'Meaning'}</summary>${esc(i.answer)}${kin(i)}</details>
        </li>`;
      }).join('')}</ul>`;
    drawer.hidden = false;
    drawer.scrollTop = 0;
    $('#drawerClose').focus({ preventScroll: true });
  }
  function closeWord() {
    if (drawer.hidden) return;
    drawer.hidden = true; sel = null;
    if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
  }
  $('#drawerClose').addEventListener('click', closeWord);
  onChange(({ lensOnly }) => { if (!lensOnly) renderAtlas(); if (sel) { const top = drawer.scrollTop; openWord(sel); drawer.scrollTop = top; } });

  // Any element with data-word opens that word.
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-word]');
    if (t) { e.preventDefault(); openWord(t.dataset.word); }
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { if (pinned) unpin(); else if (!drawer.hidden) closeWord(); else closeTune(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('svg [data-word]')) {
      e.preventDefault(); openWord(e.target.dataset.word);
    }
  });

  /* ================= storm ================= */
  const stormEl = $('#storm');
  const cv = $('#stormCanvas'), ctx = cv.getContext('2d');
  const tip = $('#tip'), strikeBtn = $('#strike');
  let W = 0, H = 0, dpr = 1, cx = 0, cy = 0, rx = 0, ry = 0, k = 1;
  // the whole storm can be turned around its eye: drag it sideways (a full 360 degrees, with a little swing after letting go)
  let spin = 0, spinV = 0;
  const SKY = window.RS_SKY;

  // The storm shows the heaviest words; the rest live in the atlas below.
  const STORM_N = 32, STORM_N_SMALL = 20;
  let idx = {}, nodes = [];
  /** Force layout in a unit square: linked words pull together, all words push apart. In the fronts lens a front pulls harder. */
  function buildNodes() {
    seed = 20261117;
    const order = state.lens === 'bridges' ? ranked.slice().sort(SORTS.bridge) : ranked;
    const sids = order.slice(0, STORM_N);
    idx = Object.fromEntries(sids.map((id, i) => [id, i]));
    const P = sids.map(() => ({ x: rnd() * 2 - 1, y: rnd() * 2 - 1 }));
    const pull = sids.map(a => sids.map(b => {
      const w = stats[a].links.get(b) || 0;
      if (state.lens !== 'fronts') return Math.min(w, 6);
      return stats[a].front === stats[b].front ? 5 : Math.min(w, 6) * 0.12;
    }));
    for (let it = 0; it < 500; it++) {
      const F = P.map(() => ({ x: 0, y: 0 }));
      for (let i = 0; i < P.length; i++) for (let j = i + 1; j < P.length; j++) {
        const dx = P[i].x - P[j].x, dy = P[i].y - P[j].y;
        const d2 = dx * dx + dy * dy + 1e-4, d = Math.sqrt(d2);
        const f = 0.012 / d2 - (pull[i][j] ? (d - 0.4) * 0.006 * pull[i][j] : 0);
        F[i].x += dx / d * f; F[i].y += dy / d * f; F[j].x -= dx / d * f; F[j].y -= dy / d * f;
      }
      const step = 0.6 * (1 - it / 500) + 0.05;
      P.forEach((p, i) => {
        p.x += clamp(F[i].x - p.x * 0.01, -0.05, 0.05) * step;
        p.y += clamp(F[i].y - p.y * 0.01, -0.05, 0.05) * step;
      });
    }
    const ext = a => [Math.min(...a), Math.max(...a)];
    const [x0, x1] = ext(P.map(p => p.x)), [y0, y1] = ext(P.map(p => p.y));
    nodes = sids.map((id, i) => ({
      id, s: stats[id], pos: i,
      nx: ((P[i].x - x0) / (x1 - x0 || 1)) * 2 - 1,
      ny: ((P[i].y - y0) / (y1 - y0 || 1)) * 2 - 1,
      x: 0, y: 0, fs: 14, w: 0, top: 0, bot: 0, ph: rnd() * 6.28, glow: 0, show: true
    }));
  }
  const nodeSize = n => (state.lens === 'bridges' ? n.s.bridge * 100 : n.s.score);
  const nodeColor = n => (state.lens === 'fronts' ? PALETTE[n.s.front % PALETTE.length] : 'rgb(230,235,245)');

  function shortText(t) {
    let s = '';
    for (const w of t.split(' ')) {
      if ((s + ' ' + w).trim().length > 42) return s.trim() + '…';
      s += ' ' + w;
    }
    return s.trim();
  }
  let frags = [];
  const FRAG_N = 132, FRAG_N_SMALL = 66; // more texts than this on screen at once and nobody can read any of them
  /** Every text keeps its own place in the storm; a change of filter only decides which ones are visible. */
  function buildFrags() {
    const old = new Map(frags.map(f => [f.it.id, f]));
    frags = items.map(it => {
      const r = E.random(E.hash(it.id));
      return old.get(it.id) || {
        it, label: shortText(it.text), r0: 0.16 + Math.pow(r(), 0.75) * 0.86, a: r() * Math.PI * 2,
        sp: 0.6 + r() * 0.8, ph: r() * 6.28, x: 0, y: 0, w: 0, d: 0.5, z: 1, frozen: false, glow: 0, show: true, keep: it.own ? -1 : r()
      };
    });
  }
  buildNodes(); buildFrags();
  const streaks = Array.from({ length: 110 }, () => ({
    r: 0.04 + rnd() * 1.1, a: rnd() * Math.PI * 2, sp: 0.7 + rnd() * 1.6, len: 0.05 + rnd() * 0.16, bucket: Math.floor(rnd() * 3)
  }));

  const nodeFont = n => `600 ${n.fs}px ${SANS}`;
  const fragFont = f => `${f.it.kind === 'riddle' ? 'italic ' : ''}${Math.round(13 * k + 1)}px ${SERIF}`;

  // Text, emoji and glows are drawn once into small canvases and reused every frame:
  // blur and colour filters are the expensive part of canvas text, so they are baked in here.
  function sprite(text, font, color, { blur = 0, glow = '', filter = '', size = 14, near = 1 } = {}) {
    ctx.font = font;
    const pad = Math.ceil(blur * 1.2) + 4, res = dpr * (near || 1);
    const w = Math.ceil(ctx.measureText(text).width) + pad * 2, h = Math.ceil(size * 1.5) + pad * 2;
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * res); c.height = Math.ceil(h * res);
    const g = c.getContext('2d');
    g.scale(res, res);
    g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
    if (filter) g.filter = filter;
    if (blur) { g.shadowColor = glow; g.shadowBlur = blur; }
    g.fillText(text, w / 2, h / 2);
    return { c, w, h };
  }
  const hexRgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)).join(',');
  const blit = (sp, x, y, z = 1) => ctx.drawImage(sp.c, x - sp.w * z / 2, y - sp.h * z / 2, sp.w * z, sp.h * z);
  // Texts at the front of the storm (low on the screen) are nearer than those behind the eye.
  const NEAR = 1.16, FAR = 0.8;
  const depthOf = a => (Math.sin(a) + 1) / 2;
  /** A symbol turning around its own axis: thin slices behind each other give it an edge, so it is solid from every side. */
  function turned(sp, x, y, yaw, edge) {
    const c = Math.cos(yaw), s = Math.sin(yaw), thick = sp.h * 0.06, n = Math.max(6, Math.ceil(thick * 2 * dpr)), w = Math.max(0.02, Math.abs(c)), front = c < 0 ? -1 : 1;
    for (let i = 0; i <= n; i++) {
      const z = (i / n - 0.5) * 2 * thick * front;
      const face = i === n ? sp : edge;
      ctx.drawImage(face.c, x + z * s - face.w * w / 2, y - face.h / 2, face.w * w, face.h);
    }
  }

  function resize() {
    const r = stormEl.getBoundingClientRect();
    W = r.width; H = r.height;
    dpr = Math.min(1.5, window.devicePixelRatio || 1);
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    k = clamp(W / 1300, 0.78, 1.1);
    cx = W / 2; cy = H * 0.55; rx = W * 0.52; ry = H * 0.5;
    // a tooltip placed for the old size would float in the wrong spot (or off screen)
    if (pinned) unpin();
    tip.hidden = true;

    // measure
    const small = W < 720;
    const fsz = Math.round(13 * k + 1);
    const room = small ? FRAG_N_SMALL : FRAG_N;
    const visible = new Set(frags.filter(f => E.passes(f.it, state)).sort((a, b) => a.keep - b.keep).slice(0, room));
    frags.forEach(f => {
      f.show = visible.has(f);
      ctx.font = fragFont(f); f.w = ctx.measureText(f.label).width;
      if (!f.show) return;
      const rgb = state.lens === 'origins' ? hexRgb(regionColor(f.it.region)) : f.it.kind === 'riddle' ? '169,196,238' : '240,205,150';
      const txt = f.it.kind === 'saying' ? '\u201c' + f.label + '\u201d' : f.label;
      f.spr = sprite(txt, fragFont(f), `rgb(${rgb})`, { size: fsz, near: NEAR });
      f.sprGlow = sprite(txt, fragFont(f), `rgb(${rgb})`, { size: fsz, near: NEAR, blur: 12, glow: `rgba(${rgb},.8)` });
    });
    const spanX = W < 720 ? W * 0.4 : W * 0.37, spanY = H * 0.29;
    nodes.forEach(n => {
      n.show = n.pos < (small ? STORM_N_SMALL : STORM_N);
      n.fs = Math.round((13 + nodeSize(n) * 0.15) * k);
      ctx.font = nodeFont(n);
      n.w = ctx.measureText(label(n.id)).width;
      n.top = n.fs * 0.75 + n.fs * 1.2;
      n.bot = n.fs * 0.45;
      n.x = cx + n.nx * spanX; n.y = cy + n.ny * spanY;
      if (!n.show) return;
      const esz = Math.round(n.fs * 1.05), ef = `${esz}px ${EMOF}`;
      n.emo = sprite(symOf(n.id), ef, '#fff', { size: esz, filter: EMO_TINT, blur: isHigh(n.id) ? 8 : 4, glow: 'rgba(240,201,106,.55)' });
      n.emoLit = sprite(symOf(n.id), ef, '#fff', { size: esz, blur: 22, glow: 'rgba(143,184,255,.9)' });
      n.emoEdge = sprite(symOf(n.id), ef, '#fff', { size: esz, filter: 'sepia(0.6) saturate(1.4) brightness(0.5)' });
      n.lab = sprite(label(n.id), nodeFont(n), nodeColor(n), { size: n.fs, blur: 8, glow: 'rgba(7,10,18,.9)' });
      n.labLit = sprite(label(n.id), nodeFont(n), '#fff', { size: n.fs, blur: 20, glow: '#8fb8ff' });
    });

    // push labels apart, keep them clear of the intro text and the bottom bar
    const intro = $('.storm-intro').getBoundingClientRect();
    const ob = { l: intro.left - r.left - 8, r: intro.right - r.left + 8, t: 0, b: intro.bottom - r.top + 8 };
    const minY = 70, maxY = H - 96;
    for (let it = 0; it < 120; it++) {
      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        if (!a.show) continue;
        for (let j = i + 1; j < nodes.length; j++) {
          const b = nodes[j];
          if (!b.show) continue;
          const ox = (a.w + b.w) / 2 + 14 - Math.abs(a.x - b.x);
          const oyA = a.y < b.y ? (a.y + a.bot) - (b.y - b.top) : (b.y + b.bot) - (a.y - a.top);
          const oy = oyA + 8;
          if (ox > 0 && oy > 0) {
            if (ox < oy) { const s = (a.x < b.x ? -1 : 1) * ox / 2; a.x += s; b.x -= s; }
            else { const s = (a.y < b.y ? -1 : 1) * oy / 2; a.y += s; b.y -= s; }
          }
        }
        // intro box
        if (a.x + a.w / 2 > ob.l && a.x - a.w / 2 < ob.r && a.y - a.top < ob.b) a.y += (ob.b - (a.y - a.top)) * 0.5;
        a.x = clamp(a.x, a.w / 2 + 12, W - a.w / 2 - 12);
        a.y = clamp(a.y, minY + a.top, maxY - a.bot);
      }
    }
  }

  /* ---- lightning ---- */
  let lit = null, nextStrike = 0, lastStrikeId = null, hover = null, pinned = null, hoverNode = null;

  function boltPath(x0, y0, x1, y1, rough) {
    let pts = [[x0, y0], [x1, y1]];
    for (let lvl = 0; lvl < 6; lvl++) {
      const next = [pts[0]];
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
        const len = Math.hypot(bx - ax, by - ay);
        next.push([(ax + bx) / 2 + (Math.random() - 0.5) * len * rough, (ay + by) / 2 + (Math.random() - 0.5) * len * rough * 0.3], pts[i]);
      }
      pts = next;
    }
    return pts;
  }
  /** What lights up together with a word, depending on the lens: the words, the texts, and the pairs that get a current between them. */
  let focusMemo = null;
  function focusFor(id) {
    const key = state.lens + '|' + id;
    if (focusMemo && focusMemo.key === key && focusMemo.model === model) return focusMemo;
    const f = { key, model, main: id, words: new Set([id]), texts: new Set(stats[id].items.map(i => i.id)), pairs: [] };
    if (state.lens === 'fronts' && model.fronts[stats[id].front]) {
      const fr = model.fronts[stats[id].front];
      f.words = new Set(fr.members); f.texts = new Set(fr.texts.map(i => i.id));
      const shown = fr.members.filter(m => idx[m] !== undefined);
      shown.slice(1).forEach((m, i) => { // each word to its strongest tie among the ones before it: a tree through the front
        const to = shown.slice(0, i + 1).sort((a, b) => E.tie(model, m, b) - E.tie(model, m, a))[0];
        f.pairs.push([to, m]);
      });
    } else if (state.lens === 'bridges') {
      E.closest(model, id, 12).filter(t => idx[t.id] !== undefined).slice(0, 6).forEach(t => { f.words.add(t.id); f.pairs.push([id, t.id]); });
    } else if (state.lens === 'tensions') {
      const t = D.tensions.filter(t => t.a === id || t.b === id).sort((x, y) => stormHas(y) - stormHas(x))[0];
      if (t) { const o = t.a === id ? t.b : t.a; f.words.add(o); f.pairs.push([id, o]); stats[o].items.forEach(i => f.texts.add(i.id)); f.tension = t; }
    }
    return (focusMemo = f);
  }
  const onScreen = id => idx[id] !== undefined && nodes[idx[id]].show;
  const stormHas = t => (onScreen(t.a) && onScreen(t.b) ? 1 : 0);

  function caption(f) {
    const id = f.main, s = stats[id];
    const head = (sym, title, small) => `<span class="s-sym emo lit" aria-hidden="true">${sym}</span>${title}<small>${small}</small>`;
    if (f.path) return head(symOf(id), f.path.map(w => `<b>${esc(label(w))}</b>`).join(' → '), 'A thread through the storm, one shared text per step.');
    if (state.lens === 'fronts') { const fr = model.fronts[s.front]; return head(symOf(fr.name[0]), `<b>${fr.name.map(label).map(esc).join(' · ')}</b>`, `${fr.members.length} words that keep each other’s company in ${plural(fr.texts.length, 'text')}. Open ${esc(label(id))} →`); }
    if (state.lens === 'bridges') return head(symOf(id), `<b>${esc(label(id))}</b> · bridge ${Math.round(s.bridge * 100)}`, `Connects ${[...f.words].slice(1).map(label).map(esc).join(', ').toLowerCase() || 'no other word on screen'}. Open its mind map →`);
    if (f.tension) { const o = [...f.words][1], both = E.together(model, [id, o]).length; return head(symOf(id), `<b>${esc(label(id))}</b> against <b>${esc(label(o))}</b>`, `${s.R} texts against ${stats[o].R}; ${both ? both + ' hold both' : 'none holds both'}. Open ${esc(label(id))} →`); }
    return head(symOf(id), `<b>${esc(label(id))}</b> · weight ${s.score}`, `In ${s.R} riddles and sayings from ${s.C} cultures. Open its mind map →`);
  }
  /** Lightning on a word; with a path (from the observatory) it runs from word to word. */
  function strike(id, path = null) {
    if (idx[id] === undefined) return;
    const n = nodes[idx[id]];
    const tx = n.x, ty = n.y - n.top + 4;
    const sx = clamp(tx + (Math.random() - 0.5) * W * 0.3, 0, W);
    const main = boltPath(sx, -10, tx, ty, 0.45);
    const tree = SKY.branches(main, boltPath);
    let f = focusFor(id);
    if (path) f = { main: id, path: path.words, words: new Set(path.words), texts: new Set(path.texts), pairs: path.words.slice(1).map((w, i) => [path.words[i], w]) };
    // the current that jumps on to the other words of this strike
    const jumps = f.pairs.filter(([a, b]) => onScreen(a) && onScreen(b)).slice(0, 8)
      .map(([a, b]) => { const p = nodes[idx[a]], q = nodes[idx[b]]; return boltPath(p.x, p.y - p.fs, q.x, q.y - q.fs, 0.3); });
    lit = { id, f, t0: performance.now(), hold: path ? 6 : 2.4, tree, at: [tx, ty], from: [sx, ty * 0.35], sparks: SKY.sparks(reduce ? 0 : 26), jumps };
    // every strike (automatic or not) restarts the clock for the next automatic one
    nextStrike = lit.t0 + (path ? 8000 : reduce ? 7000 : 3600 + Math.random() * 1800);
    lastStrikeId = id;
    strikeBtn.innerHTML = caption(f);
    strikeBtn.dataset.word = id;
    strikeBtn.hidden = false;
  }
  function pickStrike() {
    // Heavier words are struck more often.
    let pool = nodes.filter(n => n.show && (state.lens !== 'tensions' || D.tensions.some(t => (t.a === n.id || t.b === n.id) && stormHas(t)))).slice(0, 16).map(n => n.id);
    if (pool.length > 1) pool = pool.filter(id => id !== lastStrikeId);
    const wts = pool.map(id => Math.pow(state.lens === 'bridges' ? stats[id].bridge * 100 + 1 : stats[id].score, 2));
    let r = Math.random() * wts.reduce((a, b) => a + b, 0);
    for (let i = 0; i < pool.length; i++) { r -= wts[i]; if (r <= 0) return pool[i]; }
    return pool[0] || null;
  }

  /* ---- tooltip ---- */
  function tipHTML(f, isPinned) {
    const it = f.it;
    return `${isPinned ? '<button class="t-close" type="button" aria-label="Close">×</button>' : ''}
      <p class="t-text">${esc(it.text)}</p>
      ${it.orig ? `<p class="t-orig"${langAttr(it.culture)}>${esc(it.orig)}</p>` : ''}
      <p class="t-src">${it.kind === 'riddle' ? 'Riddle' : 'Saying'} · ${esc(it.culture)}${it.src && it.src !== 'Saying' ? ' · ' + esc(it.src) : ''}<br>${esc(D.devices[it.device].label)} · ${esc(D.eras[it.era].label)}</p>
      ${isPinned
        ? `<p class="t-answer"><b>${it.kind === 'riddle' ? 'Answer' : 'Meaning'}:</b> ${esc(it.answer)}</p>${kin(it)}`
        : ''}
      <div class="chips">${it.m.map(chip).join('')}</div>
      ${isPinned ? '' : `<p class="t-hint">Click to ${it.kind === 'riddle' ? 'reveal the answer' : 'read its meaning'}</p>`}`;
  }
  function placeTip(px, py) {
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let x = px + 18, y = py + 18;
    if (x + tw > W - 8) x = px - tw - 18;
    if (y + th > H - 8) y = py - th - 18;
    tip.style.left = clamp(x, 8, W - tw - 8) + 'px';
    tip.style.top = clamp(y, 60, H - th - 8) + 'px';
  }
  function showTip(f, px, py) {
    tip.className = 'tip ' + f.it.kind;
    tip.innerHTML = tipHTML(f, false);
    tip.hidden = false;
    placeTip(px, py);
  }
  function pin(f, px, py) {
    if (pinned) pinned.frozen = false;
    pinned = f; f.frozen = true;
    tip.className = 'tip pinned ' + f.it.kind;
    tip.innerHTML = tipHTML(f, true);
    tip.hidden = false;
    placeTip(px, py);
    tip.querySelector('.t-close').addEventListener('click', unpin);
  }
  function unpin() {
    if (pinned) pinned.frozen = false;
    pinned = null; tip.hidden = true;
  }

  function hitTest(px, py) {
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      if (!n.show) continue;
      if (Math.abs(px - n.x) < n.w / 2 + 6 && py > n.y - n.top && py < n.y + n.bot + 4) return { node: n };
    }
    for (let i = frags.length - 1; i >= 0; i--) {
      const f = frags[i];
      if (!f.show) continue;
      if (Math.abs(px - f.x) < f.w * f.z / 2 + 4 && Math.abs(py - f.y) < (10 * k + 2) * Math.max(1, f.z)) return { frag: f };
    }
    return null;
  }
  const local = e => { const r = cv.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };

  // turning the storm: sideways only, so a finger can still scroll the page up and down
  let grab = null, turnedAt = 0;
  cv.addEventListener('pointerdown', e => { if (e.button === 0) grab = { id: e.pointerId, x: e.clientX, from: e.clientX, on: false }; });
  addEventListener('pointermove', e => {
    if (!grab || e.pointerId !== grab.id) return;
    if (!grab.on && Math.abs(e.clientX - grab.from) > 8) { grab.on = true; unpin(); }
    if (grab.on) { const d = -(e.clientX - grab.x) / Math.max(320, W) * Math.PI * 2; spin += d; spinV = spinV * 0.6 + d * 24; stormEl.classList.add('turning'); }
    grab.x = e.clientX;
  });
  const letGo = e => { if (!grab || e.pointerId !== grab.id) return; if (grab.on) turnedAt = performance.now(); if (reduce) spinV = 0; grab = null; stormEl.classList.remove('turning'); };
  addEventListener('pointerup', letGo); addEventListener('pointercancel', letGo);

  cv.addEventListener('pointermove', e => {
    if (e.pointerType === 'touch' || (grab && grab.on)) return;
    const [px, py] = local(e);
    const h = hitTest(px, py);
    if (hover && hover !== pinned) hover.frozen = false;
    hover = null;
    cv.style.cursor = h ? 'pointer' : '';
    if (h && h.frag) {
      hover = h.frag; hover.frozen = true;
      if (!pinned) showTip(h.frag, px, py);
    } else if (!pinned) tip.hidden = true;
    hoverNode = h && h.node ? h.node.id : null;
  });
  cv.addEventListener('pointerleave', () => {
    if (hover && hover !== pinned) hover.frozen = false;
    hover = null; hoverNode = null;
    if (!pinned) tip.hidden = true;
  });
  cv.addEventListener('click', e => {
    if (performance.now() - turnedAt < 80) return; // the end of a turn is not a click
    const [px, py] = local(e);
    const h = hitTest(px, py);
    if (h && h.node) { unpin(); openWord(h.node.id); }
    else if (h && h.frag) pin(h.frag, px, py);
    else unpin();
  });

  /* ---- render loop ---- */
  let visible = true, last = performance.now(), T = 0, started = false;
  new IntersectionObserver(es => { visible = es[0].isIntersecting; }).observe(stormEl);
  // the header turns solid once the storm has scrolled away under it
  const topBar = $('.top');
  const solidTop = () => topBar.classList.toggle('solid', scrollY > stormEl.offsetHeight - topBar.offsetHeight);
  addEventListener('scroll', solidTop, { passive: true });
  solidTop();

  function drawBolt(pts, width, alpha) {
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    SKY.glowStroke(ctx, width, alpha);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    if (now - last < 13) return; // 60-75 drawings a second are enough on 120 Hz and faster screens
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!visible || document.hidden || !W) return;
    const speed = reduce ? 0.15 : 1;
    T += dt * speed;

    // strikes: automatic while nothing is selected or hovered
    if (started && !sel && !hoverNode && now > nextStrike) {
      const next = pickStrike();
      if (next) strike(next); else nextStrike = now + 3000;
    }
    const le = lit ? (now - lit.t0) / 1000 : 99;
    const litStrength = lit ? (le < lit.hold ? 1 : Math.max(0, 1 - (le - lit.hold) / 1.0)) : 0;
    if (lit && litStrength === 0) lit = null;
    const single = sel || hoverNode, foc = single ? focusFor(single) : lit ? lit.f : null;
    const focus = foc && foc.main;
    const focusStrength = sel || hoverNode ? 1 : litStrength;

    ctx.clearRect(0, 0, W, H);
    if (!grab || !grab.on) { spin += spinV * dt; spinV *= Math.exp(-2.2 * dt); }

    // the clouds: discs of vapour turning around the eye, each at its own height and speed
    SKY.clouds(ctx, { W, H, cx, cy, rx, ry, spin, T, dpr });
    if (lit && !reduce && le < 0.9) SKY.lightUp(ctx, { W, H, cx, cy, rx, ry, spin, T, le, at: lit.at, from: lit.from });

    // flash
    if (lit && le < 0.3 && !reduce) {
      ctx.fillStyle = `rgba(190,210,255,${0.05 * (1 - le / 0.3)})`;
      ctx.fillRect(0, 0, W, H);
    }

    // wind streaks
    ctx.lineCap = 'round'; ctx.lineWidth = 1;
    for (let b = 0; b < 3; b++) {
      ctx.strokeStyle = `rgba(150,180,230,${0.05 + b * 0.035})`;
      ctx.beginPath();
      for (const s of streaks) {
        if (s.bucket !== b) continue;
        s.a += dt * speed * s.sp * 0.16 / Math.sqrt(s.r);
        const a1 = s.a + spin, a0 = a1 - s.len / Math.sqrt(s.r);
        ctx.moveTo(cx + Math.cos(a0) * s.r * rx, cy + Math.sin(a0) * s.r * ry);
        ctx.ellipse(cx, cy, s.r * rx, s.r * ry, 0, a0, a1);
      }
      ctx.stroke();
    }

    // fragments orbit the eye of the storm
    for (const f of frags) {
      if (!f.frozen) f.a += dt * speed * 0.085 * f.sp / Math.sqrt(f.r0);
      const r = f.r0 + 0.03 * Math.sin(T * 0.5 + f.ph);
      const a = f.a + spin;
      f.x = cx + Math.cos(a) * r * rx;
      f.y = cy + Math.sin(a) * r * ry;
      f.d = 0.5 + (depthOf(a) - 0.5) * Math.min(1, r * 1.4); // 0 = behind the eye, 1 = in front; the middle has no sides
      f.z = FAR + (NEAR - FAR) * f.d;
      const on = foc && foc.texts.has(f.it.id);
      f.glow += ((on ? focusStrength : 0) - f.glow) * Math.min(1, dt * 8);
    }

    // threads from the focused word to its riddles
    const wire = (a, b, color, width, bend = 0.12) => {
      const p = nodes[idx[a]], q = nodes[idx[b]];
      ctx.strokeStyle = color; ctx.lineWidth = width;
      ctx.beginPath(); ctx.moveTo(p.x, p.y - p.fs * 0.4);
      ctx.quadraticCurveTo((p.x + q.x) / 2 + (q.y - p.y) * bend, (p.y + q.y) / 2 - (q.x - p.x) * bend, q.x, q.y - q.fs * 0.4);
      ctx.stroke();
    };
    // tensions: opposites stay wired together; the wire hums a little
    if (state.lens === 'tensions') D.tensions.forEach((t, i) => {
      if (stormHas(t)) wire(t.a, t.b, `rgba(240,201,106,${(focus ? 0.1 : 0.24) + 0.08 * Math.sin(T * 2 + i)})`, 1.2);
    });
    const several = foc && foc.words.size > 1 && (foc.path || state.lens !== 'weight');
    const fn = focus && !several && idx[focus] !== undefined ? nodes[idx[focus]] : null;
    if (fn && fn.show && focusStrength > 0) {
      const n = fn;
      ctx.lineWidth = 1;
      ctx.strokeStyle = `rgba(143,184,255,${0.28 * focusStrength})`;
      ctx.beginPath();
      for (const f of frags) if (f.show && f.glow > 0.05) {
        ctx.moveTo(n.x, n.y - n.fs * 0.3);
        ctx.quadraticCurveTo((n.x + f.x) / 2, (n.y + f.y) / 2 - 30, f.x, f.y);
      }
      ctx.stroke();
    }

    if (several && focusStrength > 0) for (const [a, b] of foc.pairs) if (onScreen(a) && onScreen(b)) {
      wire(a, b, state.lens === 'fronts' && !foc.path ? `rgba(${hexRgb(PALETTE[stats[a].front % PALETTE.length])},${0.55 * focusStrength})` : `rgba(143,184,255,${0.6 * focusStrength})`, 1.6);
    }

    for (const f of frags.slice().sort((a, b) => a.z - b.z)) {
      if (!f.show || !f.spr) continue;
      const isHover = f === hover || f === pinned;
      ctx.globalAlpha = isHover ? 1 : focus ? 0.07 + 0.1 * f.d + 0.83 * f.glow : 0.14 + 0.3 * f.d;
      blit(f.glow > 0.3 || isHover ? f.sprGlow : f.spr, f.x, f.y, f.z);
    }
    ctx.globalAlpha = 1;

    // bolts
    if (!reduce) SKY.rain(ctx, { W, H, dt, T, flash: lit && le < 0.4 ? 1 - le / 0.4 : 0 });
    if (lit && !reduce) SKY.bolt(ctx, lit, le);
    if (lit && !reduce && lit.jumps.length && le > 0.12 && le < 0.6) {
      // one jump after the other, so the eye can follow the current
      const upto = Math.ceil(((le - 0.12) / 0.36) * lit.jumps.length);
      lit.jumps.slice(0, upto).forEach(j => drawBolt(j, 1.2, 0.9 - le));
    }

    // words
    for (const n of nodes) {
      if (!n.show) continue;
      const on = foc && foc.words.has(n.id);
      n.glow += ((on ? focusStrength : 0) - n.glow) * Math.min(1, dt * 7);
      const y = n.y + Math.sin(T * 0.6 + n.ph) * 3;
      const dim = focus && !on ? 0.4 : 1;
      if (n.glow > 0.02) {
        const gr = n.w * 0.9 + 40, gy = y - n.top / 2;
        const g = ctx.createRadialGradient(n.x, gy, 0, n.x, gy, gr);
        g.addColorStop(0, `rgba(143,184,255,${0.22 * n.glow})`);
        g.addColorStop(1, 'rgba(143,184,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(n.x - gr, gy - gr, gr * 2, gr * 2);
      }
      if (!n.emo) continue;
      // symbol: gold-tinted emoji; it crossfades to its true colours while the word is lit
      const ey = y - n.fs * 1.12, ea = (isHigh(n.id) ? 0.95 : 0.8) * dim;
      if (n.glow < 0.98) { ctx.globalAlpha = ea * (1 - n.glow); blit(n.emo, n.x, ey); }
      // struck or pointed at, the symbol turns once all the way around
      if (on && !n.wasOn) n.turn = 0;
      n.wasOn = on;
      if (n.turn < 1) n.turn = Math.min(1, n.turn + dt / 1.7);
      if (n.glow > 0.02) {
        ctx.globalAlpha = n.glow;
        if (n.turn < 1 && !reduce) turned(n.emoLit, n.x, ey, (1 - Math.pow(1 - n.turn, 3)) * Math.PI * 2, n.emoEdge); else blit(n.emoLit, n.x, ey);
      }
      const la = Math.min(1, 0.6 + n.s.score * 0.004) * dim;
      if (n.glow < 0.98) { ctx.globalAlpha = la * (1 - n.glow); blit(n.lab, n.x, y); }
      if (n.glow > 0.02) { ctx.globalAlpha = n.glow; blit(n.labLit, n.x, y); }
      ctx.globalAlpha = 1;
    }
  }

  new ResizeObserver(() => resize()).observe(stormEl);
  onChange(({ lensOnly }) => {
    lit = null; hoverNode = null; hover = null; focusMemo = null; strikeBtn.hidden = true;
    buildNodes(); if (!lensOnly) buildFrags();
    resize(); nextStrike = performance.now() + 500;
  });
  resize();
  requestAnimationFrame(frame);

  // Re-measure once the web fonts (and the symbol fonts) are in.
  const allSyms = Object.values(D.concepts).map(c => c.sign || '').join('');
  Promise.race([
    Promise.all([
      document.fonts.load(`600 20px "IBM Plex Sans"`),
      document.fonts.load(`italic 14px Spectral`),
      document.fonts.load(`20px "Noto Sans Symbols 2"`, allSyms),
      document.fonts.load(`20px "Noto Sans Symbols"`, allSyms)
    ]),
    new Promise(r => setTimeout(r, 2500))
  ]).catch(() => {}).then(resize);

  /* ================= lenses + tuning ================= */
  const tune = $('#tune'), lensBar = $('#lenses');
  lensBar.innerHTML = Object.entries(LENSES).map(([k, l]) => `<button type="button" data-lens="${k}">${l.label}</button>`).join('') + '<button type="button" id="tuneOpen" aria-expanded="false" aria-controls="tune">Tune…</button>';
  lensBar.addEventListener('click', e => { const b = e.target.closest('[data-lens]'); if (b) setState({ lens: b.dataset.lens }); });
  const opts = (o, any) => `<option value="">${any}</option>` + Object.entries(o).map(([k, v]) => `<option value="${k}">${esc(v.label)}${v.note && o === D.eras ? ' (' + esc(v.note) + ')' : ''}</option>`).join('');
  $('#fRegion').innerHTML = opts(D.regions, 'Everywhere');
  $('#fEra').innerHTML = opts(D.eras, 'Any time');
  $('#fDevice').innerHTML = opts(D.devices, 'Any form');
  const fields = { region: $('#fRegion'), era: $('#fEra'), kind: $('#fKind'), device: $('#fDevice') };
  Object.entries(fields).forEach(([k, el]) => el.addEventListener('change', () => setState({ [k]: el.value })));
  let slide = 0;
  tune.querySelectorAll('[data-weight]').forEach(el => el.addEventListener('input', () => {
    el.nextElementSibling.textContent = el.value;
    clearTimeout(slide); // read every slider: a second one may have moved within the delay
    slide = setTimeout(() => setState({ weights: Object.fromEntries([...tune.querySelectorAll('[data-weight]')].map(x => [x.dataset.weight, Number(x.value)])) }), 120);
  }));
  function reset() { clearTimeout(slide); setState({ ...freshState(), lens: state.lens }); }
  document.addEventListener('click', e => { if (e.target.closest('[data-reset]')) reset(); if (e.target.closest('[data-tune]')) openTune(e.target.closest('[data-tune]')); });
  $('#tuneShare').addEventListener('click', async () => {
    const note = $('#tuneNote'), url = location.origin + urlOf(state);
    try { await navigator.clipboard.writeText(url); note.textContent = 'Link copied. It opens the storm exactly like this.'; }
    catch { note.textContent = url; }
  });
  let tuneFrom = null;
  function openTune(from) {
    tuneFrom = from; tune.hidden = false; $('#tuneOpen').setAttribute('aria-expanded', 'true');
    $('#tuneClose').focus({ preventScroll: true });
  }
  function closeTune() {
    if (tune.hidden) return;
    tune.hidden = true; $('#tuneOpen').setAttribute('aria-expanded', 'false'); $('#tuneNote').textContent = '';
    if (tuneFrom) tuneFrom.focus({ preventScroll: true });
  }
  $('#tuneOpen').addEventListener('click', e => (tune.hidden ? openTune(e.currentTarget) : closeTune()));
  $('#tuneClose').addEventListener('click', closeTune);
  function showState() {
    lensBar.querySelectorAll('[data-lens]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.lens === state.lens)));
    Object.entries(fields).forEach(([k, el]) => { el.value = state[k]; });
    tune.querySelectorAll('[data-weight]').forEach(el => { el.value = state.weights[el.dataset.weight]; el.nextElementSibling.textContent = state.weights[el.dataset.weight]; });
    $('#lensHint').textContent = LENSES[state.lens].hint;
    const thin = model.N > 0 && model.N < 20 ? ' That is a small sample: read the ranks as a hint.' : '';
    $('#tuneCount').textContent = model.N ? `${model.N} of ${items.length} texts, ${ranked.length} of ${ids.length} words.${thin}` : 'No text fits this combination. Loosen one of the filters.';
    const names = filterNames().concat(isTuned() ? ['own formula'] : []);
    document.querySelectorAll('.state-line').forEach(el => {
      el.hidden = !names.length;
      el.innerHTML = `<span>Showing ${esc(names.join(', '))} (${plural(model.N, 'text')})</span> <button type="button" class="btn small" data-reset>Show everything</button>`;
    });
    $('#legend').innerHTML = state.lens === 'origins'
      ? regionIds.filter(r => model.items.some(i => i.region === r)).map(r => `<span><i class="dot" style="background:${regionColor(r)}"></i>${esc(regionName(r))}</span>`).join('')
      : '<span><i class="dot riddle"></i>Riddle</span><span><i class="dot saying"></i>Saying</span>' + (state.lens === 'fronts' ? '<span>Colour = front</span>' : `<span><i class="emo">⏳</i>Word · bigger = ${state.lens === 'bridges' ? 'busier bridge' : 'heavier'}</span>`);
    // on a phone the legend can take several lines; the caption sits on top of it
    stormEl.style.setProperty('--legend', $('#legend').offsetHeight + 'px');
  }
  onChange(showState);
  showState();

  /* ================= loader ================= */
  let introMs = null; // how long the intro was up (for the tests)
  function runLoader() {
    const el = $('#loader'), c = $('#loaderCanvas'), g = c.getContext('2d');
    const total = reduce ? 500 : 1250, litAt = reduce ? 80 : 780;
    let done = false;
    document.body.classList.add('loading');
    // Always start at the storm, and never leave the loader up if frames are throttled.
    if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
    if (!location.hash) scrollTo(0, 0);
    setTimeout(() => finish(), total + 200);

    const words = [];
    items.forEach(it => it.text.split(/\s+/).forEach(w => {
      const clean = w.replace(/[^\p{L}'-]/gu, '');
      if (clean.length > 3) words.push({ w: clean, kind: it.kind });
    }));
    for (let i = words.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [words[i], words[j]] = [words[j], words[i]]; }
    const ps = words.slice(0, 150).map(o => ({
      ...o, a: Math.random() * Math.PI * 2, r: 0.55 + Math.random() * 0.75, sp: 0.6 + Math.random() * 0.9, d: Math.random() * 0.5
    }));
    // a few concept words fly in as well
    ranked.slice(0, 8).forEach(id => ps.push({ w: label(id), kind: 'concept', a: Math.random() * 6.28, r: 0.9 + Math.random() * 0.3, sp: 0.8, d: 0.1 }));
    let bolt = null;

    function size() {
      const d = Math.min(2, devicePixelRatio || 1);
      c.width = innerWidth * d; c.height = innerHeight * d;
      g.setTransform(d, 0, 0, d, 0, 0);
    }
    size(); addEventListener('resize', size);
    const t0 = performance.now();

    function draw(now) {
      if (done) return;
      const e = Math.max(0, now - t0), w = innerWidth, h = innerHeight, mx = w / 2, my = h / 2;
      const R = Math.max(w, h) * 0.62;
      g.clearRect(0, 0, w, h);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      const p = Math.min(1, e / litAt);
      if (!reduce) SKY.clouds(g, { W: w, H: h, cx: mx, cy: my, rx: R * (1.15 - 0.3 * p), ry: R * 0.62 * (1.15 - 0.3 * p), spin: p * p * 2.6 + Math.max(0, e - litAt) * 0.0004, T: 0, gain: 1.35 });
      if (!reduce && p < 1) {
        for (const q of ps) {
          const pp = clamp((p - q.d * 0.4) / (1 - q.d * 0.4), 0, 1);
          const ease = pp * pp * (3 - 2 * pp);
          const r = q.r * (1 - ease * 0.985) * R;
          const ang = q.a + (pp * 2.2 + pp * pp * 5) * q.sp;
          const x = mx + Math.cos(ang) * r, y = my + Math.sin(ang) * r * 0.62;
          const alpha = Math.min(1, pp * 4) * (1 - Math.pow(pp, 6));
          if (q.kind === 'concept') { g.font = `600 ${Math.round(16 + 8 * (1 - pp))}px ${SANS}`; g.fillStyle = `rgba(240,201,106,${alpha})`; }
          else { g.font = `${q.kind === 'riddle' ? 'italic ' : ''}${Math.round(12 + 7 * (1 - pp))}px ${SERIF}`; g.fillStyle = `rgba(${q.kind === 'riddle' ? '169,196,238' : '240,205,150'},${alpha * 0.85})`; }
          g.fillText(q.w, x, y);
        }
        // swirl streaks
        g.lineWidth = 1;
        for (let i = 0; i < 40; i++) {
          const rr = ((i * 0.137 + e * 0.0002) % 1) * R * (1 - p * 0.6);
          const a0 = i * 2.4 + e * 0.002 * (1 + p * 3);
          g.strokeStyle = `rgba(150,180,230,${0.12 * (1 - p * 0.5)})`;
          g.beginPath(); g.ellipse(mx, my, rr, rr * 0.62, 0, a0, a0 + 0.5); g.stroke();
        }
      }
      if (e >= litAt) {
        el.classList.add('lit');
        const le = (e - litAt) / 1000;
        if (!reduce) {
          if (!bolt) { const main = boltPathLoader(mx + (Math.random() - 0.5) * w * 0.2, -10, mx, my - 50); bolt = { tree: SKY.branches(main, boltPathLoader), at: [mx, my - 50], sparks: SKY.sparks(40) }; }
          if (le < 0.35) {
            g.fillStyle = `rgba(220,232,255,${0.5 * (1 - le / 0.35)})`;
            g.fillRect(0, 0, w, h);
          }
          SKY.bolt(g, bolt, le, 1.5);
          // ring of light spreading out
          const rr = le * Math.max(w, h) * 0.9;
          g.strokeStyle = `rgba(143,184,255,${Math.max(0, 0.35 - le * 0.3)})`; g.lineWidth = 2;
          g.beginPath(); g.ellipse(mx, my, rr, rr * 0.62, 0, 0, Math.PI * 2); g.stroke();
        }
      }
      if (e >= total) return finish();
      requestAnimationFrame(draw);
    }
    function boltPathLoader(x0, y0, x1, y1) {
      let pts = [[x0, y0], [x1, y1]];
      for (let lvl = 0; lvl < 6; lvl++) {
        const n = [pts[0]];
        for (let i = 1; i < pts.length; i++) {
          const [ax, ay] = pts[i - 1], [bx, by] = pts[i], len = Math.hypot(bx - ax, by - ay);
          n.push([(ax + bx) / 2 + (Math.random() - 0.5) * len * 0.45, (ay + by) / 2], pts[i]);
        }
        pts = n;
      }
      return pts;
    }
    function finish() {
      if (done) return;
      done = true;
      el.classList.add('lit', 'done');
      document.body.classList.remove('loading');
      if (!location.hash) scrollTo(0, 0);
      removeEventListener('resize', size);
      started = true;
      introMs = performance.now() - t0;
      nextStrike = performance.now() + 700;
      setTimeout(() => el.remove(), 350);
    }
    $('#skip').addEventListener('click', finish);
    el.addEventListener('click', finish);
    addEventListener('keydown', function onKey(ev) { if (ev.key === 'Escape' || ev.key === 'Enter') { finish(); removeEventListener('keydown', onKey); } });
    requestAnimationFrame(draw);
  }
  runLoader();
  // Small hook for the banner script (scripts/og.mjs) and the Playwright tests: where things are on the canvas.
  window.RS = {
    // for the observatory, the trial and the forge
    D, E, $, esc, chip, label, symOf, langAttr, plural, store, onChange, setState, setOwn, openWord, regionName, regionColor, bars, kin, PALETTE, reduce, closeWord,
    get model() { return model; }, get state() { return state; }, get items() { return items; }, get own() { return own; },
    /** Shows a thread in the storm. Words that are not on screen are skipped by the current, the caption names them all. */
    strikePath(words, texts) { const first = words.find(onScreen); if (first) strike(first, { words, texts }); },
    strike, cultureCount, riddles: D.riddles.length, sayings: D.sayings.length, words: ids.length,
    introMs: () => introMs,
    nodes: () => nodes.filter(n => n.show).map(n => ({ id: n.id, x: n.x, y: n.y + Math.sin(T * 0.6 + n.ph) * 3 })),
    frags: () => frags.filter(f => f.show).map(f => ({ id: f.it.id, kind: f.it.kind, text: f.it.text, x: f.x, y: f.y, w: f.w * f.z })),
    turn: rad => { spin += rad; }, spin: () => spin
  };
})();
