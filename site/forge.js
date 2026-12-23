// The forge: put two or three words together, see what exists, what is missing, and write the missing riddle yourself.
(() => {
  'use strict';
  const { D, E, $, esc, chip, label, symOf, plural, onChange, setOwn, reduce } = window.RS;
  const RS = window.RS;
  let words = null, tags = new Set(), touched = false; // touched: the writer has chosen tags by hand
  const full = () => (isPlain() ? RS.model : E.analyse(D, RS.items));
  const isPlain = () => E.FILTERS.every(k => !RS.state[k]);
  let model = full();
  const lower = id => esc(label(id).toLowerCase());
  const sorted = Object.keys(D.concepts).sort((a, b) => label(a).localeCompare(label(b)));
  const options = (sel, none) => (none ? `<option value="">${none}</option>` : '') + sorted.map(id => `<option value="${id}"${id === sel ? ' selected' : ''}>${esc(label(id))}</option>`).join('');

  function report() {
    const set = [...new Set(words.filter(Boolean))];
    $('#forgeA').innerHTML = options(words[0]); $('#forgeB').innerHTML = options(words[1]); $('#forgeC').innerHTML = options(words[2], 'none');
    const out = $('#forgeOut');
    if (set.length < 2) { out.innerHTML = '<p class="empty">Choose two different words.</p>'; return; }
    const all = E.together(model, set);
    // which forms this combination is usually said in, and which nobody has tried
    const count = {}; model.items.filter(i => i.m.some(w => set.includes(w))).forEach(i => { count[i.device] = (count[i.device] || 0) + 1; });
    const usual = Object.keys(count).sort((a, b) => count[b] - count[a]);
    const rare = Object.keys(D.devices).filter(d => (count[d] || 0) <= 1);
    // a model text: shares the most with the chosen words, preferably one of each
    const near = model.items.map(i => ({ i, n: i.m.filter(w => set.includes(w)).length })).filter(x => x.n && !all.includes(x.i)).sort((a, b) => b.n - a.n || a.i.m.length - b.i.m.length);
    const one = set.map(w => near.find(x => x.i.m.includes(w))).filter(Boolean).filter((x, k, l) => l.indexOf(x) === k);
    const [a, b] = set, A = D.concepts[a], B = D.concepts[b];
    const same = A.evokes.filter(x => B.evokes.includes(x));
    out.innerHTML = `
      <p class="direct">${all.length ? `${plural(all.length, 'text')} already ${all.length === 1 ? 'holds' : 'hold'} ${set.map(lower).join(' and ')} together.` : `Nobody in this collection has put ${set.map(lower).join(' and ')} in one text. That one is still to be written.`}</p>
      ${all.slice(0, 3).map(i => `<div class="sample"><p class="q">${esc(i.text)}</p><p class="s">${esc(i.culture)}. ${esc(i.answer)}</p></div>`).join('')}
      <div class="cards two">
        <article class="card"><h3>For a riddle</h3>
          <p>What could be both ${esc(A.evokes[0].toLowerCase())} and ${esc(B.evokes[B.evokes.length > 1 ? 1 : 0].toLowerCase())}? ${same.length ? `Both words already evoke ${esc(same.join(', ').toLowerCase())}: that is your hiding place.` : 'Look for one object that carries both.'}</p>
          <table class="cross"><caption class="visually-hidden">What the two words evoke</caption><thead><tr><th scope="col">${symOf(a)} ${esc(A.label)}</th><th scope="col">${symOf(b)} ${esc(B.label)}</th></tr></thead><tbody>${A.evokes.map((x, i) => `<tr><td>${esc(x)}</td><td>${esc(B.evokes[i])}</td></tr>`).join('')}</tbody></table>
          <p>Usually said as ${esc(D.devices[usual[0]].label.toLowerCase())}.${rare.length ? ` Hardly tried: ${rare.slice(0, 2).map(d => `<b>${esc(D.devices[d].label.toLowerCase())}</b> (${esc(D.devices[d].note.replace(/\.$/, '').toLowerCase())})`).join(', ')}.` : ''}</p></article>
        <article class="card"><h3>For an idea</h3>
          <p>Where ${lower(a)} is sold today, and where ${lower(b)} is. Cross one from each side:</p>
          <table class="cross"><caption class="visually-hidden">Opportunities of the two words</caption><thead><tr><th scope="col">${symOf(a)} ${esc(A.label)}</th><th scope="col">${symOf(b)} ${esc(B.label)}</th></tr></thead><tbody>${A.angles.map((x, i) => `<tr><td>${esc(x)}</td><td>${esc(B.angles[i])}</td></tr>`).join('')}</tbody></table>
          <p class="s">Starting points for a brainstorm, not market research.</p></article>
      </div>
      ${one.length ? `<h4>Models to learn from</h4>${one.slice(0, 3).map(({ i }) => `<div class="sample"><p class="q">${esc(i.text)}</p><p class="s">${esc(i.culture)} · ${esc(D.devices[i.device].label)} · ${i.kind === 'riddle' ? 'answer' : 'meaning'}: ${esc(i.answer)}</p></div>`).join('')}` : ''}`;
    if (!touched) { tags = new Set(set); drawTags(); }
  }
  function gaps() {
    $('#forgeGaps').innerHTML = E.unwritten(model, 10).map(g => `<button type="button" class="chip" data-forge="${g.a},${g.b}">${symOf(g.a)} ${esc(label(g.a))} + ${symOf(g.b)} ${esc(label(g.b))}</button>`).join('');
  }
  ['#forgeA', '#forgeB', '#forgeC'].forEach((s, i) => $(s).addEventListener('change', e => { words[i] = e.target.value; touched = false; report(); }));

  /* ---------- writing ---------- */
  const text = $('#ownText'), answer = $('#ownAnswer'), kind = $('#ownKind'), note = $('#ownNote');
  $('#ownDevice').innerHTML = Object.entries(D.devices).map(([k, d]) => `<option value="${k}">${esc(d.label)}</option>`).join('');
  function drawTags() {
    $('#ownTags').innerHTML = [...tags].map(t => `<button type="button" class="chip on" data-untag="${t}" aria-label="Remove ${esc(label(t))}">${symOf(t)} ${esc(label(t))} ×</button>`).join('');
    $('#ownAdd').innerHTML = '<option value="">Add a word…</option>' + sorted.filter(id => !tags.has(id)).map(id => `<option value="${id}">${esc(label(id))}</option>`).join('');
  }
  let wait = 0;
  const read = () => { E.suggest(D, text.value + ' ' + answer.value).slice(0, 6).forEach(t => { if (tags.size < 6 && !dropped.has(t)) tags.add(t); }); drawTags(); };
  const dropped = new Set(); // words the writer removed are not suggested again
  [text, answer].forEach(el => el.addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(read, 250); }));
  kind.addEventListener('change', () => { $('#ownAnswerLabel').textContent = kind.value === 'riddle' ? 'Answer' : 'What it means'; });
  $('#ownAdd').addEventListener('change', e => { if (e.target.value) { tags.add(e.target.value); dropped.delete(e.target.value); touched = true; drawTags(); $('#ownAdd').focus(); } });
  $('#ownTags').addEventListener('click', e => { const b = e.target.closest('[data-untag]'); if (b) { tags.delete(b.dataset.untag); dropped.add(b.dataset.untag); touched = true; drawTags(); $('#ownAdd').focus(); } });

  $('#ownForm').addEventListener('submit', e => {
    e.preventDefault();
    clearTimeout(wait); read();
    const t = text.value.trim(), a = answer.value.trim();
    if (!t || !a) { note.textContent = 'It needs a text and ' + (kind.value === 'riddle' ? 'an answer.' : 'a meaning.'); (t ? answer : text).focus(); return; }
    if (!tags.size) { note.textContent = 'Give it at least one word, so the storm knows where to put it.'; $('#ownAdd').focus(); return; }
    if (RS.items.some(i => i.text.toLowerCase() === t.toLowerCase())) { note.textContent = 'That text is already in the storm.'; text.focus(); return; }
    const before = model, m = [...tags];
    const item = { id: Date.now().toString(36), kind: kind.value, text: t, answer: a, device: $('#ownDevice').value, m };
    const kept = setOwn([...RS.own, item]);
    // what one text changes: ranks that moved and pairs that met for the first time
    const moved = m.filter(w => model.stats[w].rank !== before.stats[w].rank).map(w => `${label(w)} goes from rank ${before.stats[w].rank} to ${model.stats[w].rank}`);
    const met = []; m.forEach((x, i) => m.slice(i + 1).forEach(y => { if (!before.stats[x].links.has(y)) met.push(`${label(x).toLowerCase()} and ${label(y).toLowerCase()}`); }));
    note.textContent = `It joined the storm. ${met.length ? `First text to join ${met.slice(0, 3).join(', ')}. ` : ''}${moved.length ? moved.join(', ') + '.' : 'No rank moved: heavy words need more than one text.'}${kept ? '' : ' Your browser does not let this page save, so it is gone when you close it.'}`;
    text.value = answer.value = ''; dropped.clear(); touched = false; tags = new Set(words.filter(Boolean)); drawTags();
  });
  function mine() {
    $('#ownList').innerHTML = RS.own.length ? `<h4>Your texts in the storm</h4><ul class="plain">${RS.own.map(o => `<li><p class="q">${esc(o.text)}</p><p class="s">${esc(o.answer)}</p><div class="chips">${o.m.map(chip).join('')}</div><button type="button" class="btn small" data-drop="${esc(o.id)}" aria-label="Remove: ${esc(o.text)}">Remove</button></li>`).join('')}</ul>` : '';
  }
  $('#ownList').addEventListener('click', e => {
    const b = e.target.closest('[data-drop]'); if (!b) return;
    setOwn(RS.own.filter(o => o.id !== b.dataset.drop)); note.textContent = 'Removed from the storm.'; text.focus();
  });

  onChange(({ lensOnly }) => { if (lensOnly) return; model = full(); gaps(); report(); mine(); });
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-forge]'); if (!b) return;
    words = [...b.dataset.forge.split(','), '']; touched = false; report(); RS.closeWord();
    $('#forge').scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); $('#forgeA').focus({ preventScroll: true });
  });
  const first = E.unwritten(model, 1)[0];
  words = first ? [first.a, first.b, ''] : ['home', 'hunger', ''];
  gaps(); report(); mine(); drawTags();
})();
