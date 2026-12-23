// The observatory: five ways to look into the storm. Threads, fronts, tensions, echoes and origins, all from the current model.
(() => {
  'use strict';
  const { D, E, $, esc, chip, label, symOf, langAttr, plural, onChange, setState, regionName, regionColor, PALETTE, reduce } = window.RS;
  const RS = window.RS;
  const quote = it => `<p class="q">${esc(it.text)}</p>${it.orig ? `<p class="o"${langAttr(it.culture)}>${esc(it.orig)}</p>` : ''}
    <p class="s">${it.kind === 'riddle' ? 'Riddle' : 'Saying'} · ${esc(it.culture)}${it.src && it.src !== 'Saying' ? ' · ' + esc(it.src) : ''}</p>`;
  const toStorm = () => $('#storm').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  const wordOptions = sel => Object.keys(D.concepts).sort((a, b) => label(a).localeCompare(label(b)))
    .map(id => `<option value="${id}"${id === sel ? ' selected' : ''}${RS.model.stats[id].R ? '' : ' disabled'}>${esc(label(id))}</option>`).join('');

  /* ---------- tabs ---------- */
  const tabs = [...document.querySelectorAll('#obsTabs [role=tab]')];
  function show(name, focus = false) {
    tabs.forEach(t => {
      const on = t.dataset.tab === name;
      t.setAttribute('aria-selected', String(on)); t.tabIndex = on ? 0 : -1;
      $('#' + t.getAttribute('aria-controls')).hidden = !on;
      if (on && focus) t.focus();
      // only the tab bar may scroll, never the page
      if (on) $('#obsTabs').scrollLeft = t.offsetLeft - ($('#obsTabs').clientWidth - t.offsetWidth) / 2;
    });
  }
  tabs.forEach((t, i) => {
    t.addEventListener('click', () => show(t.dataset.tab));
    t.addEventListener('keydown', e => {
      const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (to === undefined) return;
      e.preventDefault(); show(tabs[(to + tabs.length) % tabs.length].dataset.tab, true);
    });
  });

  /* ---------- threads ---------- */
  let from = 'egg', to = 'king', found = [];
  function threads() {
    const m = RS.model;
    if (!m.stats[from].R) from = m.ranked[0]; if (!m.stats[to].R || to === from) to = m.ranked.find(x => x !== from);
    if (!from || !to) { $('#threadOut').innerHTML = '<p class="empty">Not enough texts in this selection to walk through.</p>'; return; }
    $('#threadA').innerHTML = wordOptions(from); $('#threadB').innerHTML = wordOptions(to);
    const direct = E.together(m, [from, to]);
    found = E.threads(m, from, to);
    $('#threadOut').innerHTML = `
      <p class="direct">${direct.length ? `<b>${esc(label(from))}</b> and <b>${esc(label(to))}</b> meet directly in ${plural(direct.length, 'text')}: “${esc(direct[0].text)}” (${esc(direct[0].culture)}). The threads below go around.`
        : `No text here holds both <b>${esc(label(from))}</b> and <b>${esc(label(to))}</b>. ${found.length ? 'They are still connected:' : 'There is no route between them either.'}`}</p>
      ${found.map((r, i) => `<article class="thread">
        <header><h3>${['Strongest thread', 'Second thread', 'Third thread'][i]}</h3><button type="button" class="btn small" data-strike="${i}">Light it in the storm</button></header>
        <ol>${r.steps.map((s, j) => `${j === 0 ? `<li class="w">${chip(s.from)}</li>` : ''}<li class="t">${quote(s.item)}${s.n > 1 ? `<p class="s">and ${plural(s.n - 1, 'other text')}</p>` : ''}</li><li class="w">${chip(s.to)}</li>`).join('')}</ol>
      </article>`).join('')}`;
  }
  $('#threadA').addEventListener('change', e => { from = e.target.value; threads(); });
  $('#threadB').addEventListener('change', e => { to = e.target.value; threads(); });
  $('#threadSwap').addEventListener('click', () => { [from, to] = [to, from]; threads(); });
  $('#threadRandom').addEventListener('click', () => {
    const r = RS.model.ranked; if (r.length < 3) return;
    from = r[Math.floor(Math.random() * r.length)];
    // two words that never meet make the more surprising walk
    const far = r.filter(x => x !== from && !RS.model.stats[from].links.has(x)), pool = far.length ? far : r.filter(x => x !== from);
    to = pool[Math.floor(Math.random() * pool.length)]; threads();
  });
  $('#threadOut').addEventListener('click', e => {
    const b = e.target.closest('[data-strike]'); if (!b) return;
    const r = found[b.dataset.strike]; toStorm();
    setTimeout(() => RS.strikePath(r.path, r.steps.map(s => s.item.id)), reduce ? 0 : 700);
  });

  /* ---------- fronts ---------- */
  function fronts() {
    const m = RS.model;
    $('#frontOut').innerHTML = m.fronts.map(f => {
      const best = f.texts.slice().sort((a, b) => b.m.filter(x => f.members.includes(x)).length / b.m.length - a.m.filter(x => f.members.includes(x)).length / a.m.length || a.id.localeCompare(b.id))[0];
      const regions = {}; f.texts.forEach(t => { regions[t.region] = (regions[t.region] || 0) + 1; });
      const all = {}; m.items.forEach(t => { all[t.region] = (all[t.region] || 0) + 1; });
      const lead = Object.keys(regions).filter(r => regions[r] >= 3).sort((a, b) => regions[b] / all[b] - regions[a] / all[a])[0];
      return `<article class="card" style="--c:${PALETTE[f.i % PALETTE.length]}">
        <h3>${f.name.map(label).map(esc).join(' · ')}</h3>
        <p class="s">${plural(f.members.length, 'word')} · ${plural(f.texts.length, 'text')} · ${Math.round(f.cohesion * 100)}% of their links stay inside</p>
        <div class="chips">${f.members.map(chip).join('')}</div>
        ${best ? `<div class="sample">${quote(best)}</div>` : ''}
        ${lead ? `<p class="s">Strongest in ${esc(regionName(lead))}: ${regions[lead]} of its ${all[lead]} texts.</p>` : ''}
        <button type="button" class="btn small" data-front="${f.members[0]}">Light it in the storm</button>
      </article>`;
    }).join('') || '<p class="empty">No fronts in this selection.</p>';
  }
  $('#frontOut').addEventListener('click', e => {
    const b = e.target.closest('[data-front]'); if (!b) return;
    if (RS.state.lens !== 'fronts') setState({ lens: 'fronts' });
    toStorm(); setTimeout(() => RS.strike(b.dataset.front), reduce ? 0 : 700);
  });

  /* ---------- tensions ---------- */
  function tensions() {
    const list = D.tensions.map(t => E.tension(RS.model, t)).filter(t => t.na + t.nb > 0);
    $('#tensionOut').innerHTML = list.sort((a, b) => b.both.length - a.both.length || b.na + b.nb - a.na - a.nb).map(t => {
      const p = Math.round(t.lean * 100), far = t.regions.length > 1 ? [t.regions[0], t.regions[t.regions.length - 1]] : null;
      return `<details class="tension"><summary>
          <span class="pole">${symOf(t.a)} ${esc(label(t.a))} <b>${t.na}</b></span>
          <span class="tug" aria-hidden="true"><i style="width:${p}%"></i></span>
          <span class="pole r"><b>${t.nb}</b> ${esc(label(t.b))} ${symOf(t.b)}</span>
          <span class="s">${esc(t.note)} ${t.both.length ? `${plural(t.both.length, 'text')} ${t.both.length === 1 ? 'holds' : 'hold'} both.` : 'No text holds both.'}</span>
        </summary>
        <div class="in"><div class="chips">${chip(t.a)}${chip(t.b)}</div>
        ${t.both.length > 1 ? `<p>They meet ${t.lift.toFixed(1)}× as often as chance would bring them together${t.lift > 1.5 ? ': one calls up the other.' : t.lift < 1 ? ': speakers tend to choose one or the other.' : '.'}</p>` : ''}
        ${far && far[0].a / (far[0].a + far[0].b) - far[1].a / (far[1].a + far[1].b) > 0.25 ? `<p>${esc(regionName(far[0].r))} leans to ${esc(label(t.a).toLowerCase())} (${far[0].a} against ${far[0].b}), ${esc(regionName(far[1].r))} to ${esc(label(t.b).toLowerCase())} (${far[1].b} against ${far[1].a}).</p>` : ''}
        ${t.both.map(i => `<div class="sample">${quote(i)}</div>`).join('') || `<p>Nobody in this collection puts them in one sentence. <button type="button" class="btn small" data-forge="${t.a},${t.b}">Write it yourself</button></p>`}</div></details>`;
    }).join('') || '<p class="empty">None of the opposites appear in this selection.</p>';
  }

  /* ---------- echoes ---------- */
  function echoes() {
    const list = E.echoes(D, RS.model.items).filter(e => e.texts.length);
    $('#echoOut').innerHTML = list.sort((a, b) => b.regions.length - a.regions.length || b.cultures.length - a.cultures.length || a.i - b.i).map(e => `
      <details class="echo"><summary><h3>${esc(e.name)}</h3><span class="s">${plural(e.cultures.length, 'culture')} · ${plural(e.regions.length, 'region')}${e.texts.length < e.total ? ` · ${e.total - e.texts.length} more outside this selection` : ''}</span><span class="dots" aria-hidden="true">${e.regions.map(r => `<i style="background:${regionColor(r)}"></i>`).join('')}</span></summary>
      <div class="in"><p>${esc(e.note)}</p>${e.texts.map(i => `<div class="sample" style="--c:${regionColor(i.region)}">${quote(i)}</div>`).join('')}</div></details>`).join('') || '<p class="empty">No echoes in this selection.</p>';
  }

  /* ---------- origins ---------- */
  let oa = 'region:africa', ob = 'region:north';
  const picker = key => { const [k, v] = key.split(/:(.*)/); return k === 'region' ? i => i.region === v : i => i.culture === v; };
  const nameOf = key => { const [k, v] = key.split(/:(.*)/); return k === 'region' ? regionName(v) : v; };
  function origins() {
    const m = RS.model, cult = {};
    m.items.forEach(i => { cult[i.culture] = (cult[i.culture] || 0) + 1; });
    const regions = Object.keys(D.regions).filter(r => m.items.some(i => i.region === r));
    const cultures = Object.keys(cult).filter(c => cult[c] >= 5 && c !== 'You').sort();
    const keys = [...regions.map(r => 'region:' + r), ...cultures.map(c => 'culture:' + c)];
    if (keys.length < 2) { $('#originOut').innerHTML = '<p class="empty">Comparing needs at least two origins. Loosen the region filter.</p>'; $('#originPick').hidden = true; return; }
    $('#originPick').hidden = false;
    if (!keys.includes(oa)) oa = keys.find(k => k !== ob); if (!keys.includes(ob) || ob === oa) ob = keys.find(k => k !== oa);
    const options = sel => `<optgroup label="Regions">${regions.map(r => `<option value="region:${r}"${sel === 'region:' + r ? ' selected' : ''}>${esc(regionName(r))}</option>`).join('')}</optgroup>
      ${cultures.length ? `<optgroup label="Cultures with 5 or more texts">${cultures.map(c => `<option value="culture:${esc(c)}"${sel === 'culture:' + c ? ' selected' : ''}>${esc(c)}</option>`).join('')}</optgroup>` : ''}`;
    $('#originA').innerHTML = options(oa); $('#originB').innerHTML = options(ob);
    const A = E.profile(m, picker(oa)), B = E.profile(m, picker(ob)), like = E.likeness(m, A, B);
    const others = regions.filter(r => 'region:' + r !== oa).map(r => ({ r, v: E.likeness(m, A, E.profile(m, picker('region:' + r))) })).sort((x, y) => y.v - x.v);
    const col = (key, p) => `<article class="card"><h3>${esc(nameOf(key))}</h3><p class="s">${plural(p.n, 'text')}${p.n < 15 ? ', a small sample' : ''}</p>
      <h4>Says more often than the rest</h4>${p.signature.length ? `<ul class="sig">${p.signature.slice(0, 6).map(w => `<li>${chip(w.id)} <span>${w.ratio >= 10 ? 'over 10' : w.ratio.toFixed(1)}×, in ${plural(w.n, 'text')}</span></li>`).join('')}</ul>` : '<p class="s">No clear signature.</p>'}
      <h4>How it is said</h4>${RS.bars(p.devices.slice(0, 4).map(([d, n]) => [D.devices[d].label, n]), p.n)}</article>`;
    const shared = A.words.filter(w => B.words.some(x => x.id === w.id)).map(w => ({ id: w.id, v: Math.min(w.share, B.words.find(x => x.id === w.id).share) })).sort((x, y) => y.v - x.v).slice(0, 8);
    const both = E.echoes(D, m.items).filter(e => e.texts.some(picker(oa)) && e.texts.some(picker(ob)));
    // heat table: share of each region's texts that use a word
    const words = m.ranked.slice(0, 12), prof = regions.map(r => [r, E.profile(m, picker('region:' + r))]);
    const top = Math.max(0.01, ...prof.flatMap(([, p]) => p.words.filter(w => words.includes(w.id)).map(w => w.share)));
    $('#originOut').innerHTML = `
      <p class="direct"><b>${Math.round(like * 100)}% alike</b> in the words they use.${others.length > 1 ? ` The region closest to ${esc(nameOf(oa))} is ${esc(regionName(others[0].r))} (${Math.round(others[0].v * 100)}%), the furthest is ${esc(regionName(others[others.length - 1].r))} (${Math.round(others[others.length - 1].v * 100)}%).` : ''}</p>
      <div class="cards two">${col(oa, A)}${col(ob, B)}</div>
      ${shared.length ? `<h4>Common ground</h4><div class="chips">${shared.map(w => chip(w.id)).join('')}</div>` : ''}
      ${both.length ? `<h4>Thoughts they both have</h4><ul class="plain">${both.map(e => `<li><b>${esc(e.name)}.</b> ${esc(e.note)}</li>`).join('')}</ul>` : ''}
      <h4>The heaviest words, region by region</h4>
      <p class="s">Share of a region’s texts that use the word. This says something about these ${m.N} texts, not about millions of people.</p>
      <div class="heat" tabindex="0" role="region" aria-label="Table of words by region"><table><thead><tr><th scope="col">Region</th>${words.map(w => `<th scope="col"><span class="emo" aria-hidden="true">${symOf(w)}</span>${esc(label(w))}</th>`).join('')}</tr></thead>
      <tbody>${prof.map(([r, p]) => `<tr><th scope="row">${esc(regionName(r))}</th>${words.map(w => { const x = p.words.find(q => q.id === w), v = x ? x.share : 0; return `<td style="background:rgba(61,111,216,${(v / top * 0.75).toFixed(2)})">${Math.round(v * 100)}%</td>`; }).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  $('#originA').addEventListener('change', e => { if (e.target.value === ob) ob = oa; oa = e.target.value; origins(); });
  $('#originB').addEventListener('change', e => { if (e.target.value === oa) oa = ob; ob = e.target.value; origins(); });

  const draw = () => { threads(); fronts(); tensions(); echoes(); origins(); };
  onChange(({ lensOnly }) => { if (!lensOnly) draw(); });
  draw(); show('threads');
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-thread]'); if (!b) return;
    from = b.dataset.thread;
    // start with a word it never meets: the direct neighbours are already in the drawer
    to = RS.model.ranked.find(x => x !== from && !RS.model.stats[from].links.has(x)) || RS.model.ranked.find(x => x !== from);
    threads(); show('threads'); RS.closeWord();
    $('#observatory').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); $('#threadB').focus({ preventScroll: true });
  });
})();
