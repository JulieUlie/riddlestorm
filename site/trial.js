// The trial: five rings of three riddles down to the eye of the storm. Scores and the codex stay in this browser.
(() => {
  'use strict';
  const { D, E, $, esc, chip, label, symOf, langAttr, plural, store, regionName, kin } = window.RS;
  const RS = window.RS, box = $('#trialBox');
  const RINGS = [
    ['The outer rain', 'Three choices, far apart.'], ['The wind wall', 'The wrong answers start to make sense.'], ['The lightning belt', 'Riddles that play with words and numbers.'],
    ['The dark band', 'Five choices, and old riddles.'], ['The eye', 'Everything close together.']
  ];
  const PER_RING = 3, LANTERNS = 3, MAX_LANTERNS = 5, MAX_CHARGE = 9;
  const HINTS = { words: ['Its words', 1], origin: ['Its origin', 1], device: ['How it works', 1], cut: ['Strike two away', 2] };
  const pool = E.askable(D, E.buildItems(D));
  pool.forEach((q, i) => { q.band = Math.min(RINGS.length - 1, Math.floor(i / pool.length * RINGS.length)); });
  const byId = new Map(pool.map(q => [q.it.id, q]));
  // riddles are remembered by their text, because their number changes when the collection grows
  const keyOf = q => E.hash(q.it.text).toString(36);

  const blank = () => ({ seen: {}, best: 0, runs: 0, eyes: 0, daily: {} });
  let codex = { ...blank(), ...store.get('codex', {}) };
  if (typeof codex.seen !== 'object' || !codex.seen) codex = blank();
  const record = q => codex.seen[keyOf(q)] || { r: 0, w: 0 };
  const solved = () => pool.filter(q => record(q).r > 0);
  const missed = () => pool.filter(q => record(q).w > record(q).r);
  const today = () => { const d = new Date(); return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map(n => String(n).padStart(2, '0')).join('-'); };
  let run = null;

  /* ---------- start screen + codex ---------- */
  function home() {
    run = null;
    const done = codex.daily[today()], miss = missed();
    box.innerHTML = `
      <p>Fifteen riddles in five rings. You carry ${LANTERNS} lanterns: a wrong answer blows one out. Right answers build charge, and charge buys hints. Between two rings you choose which way the wind takes you.</p>
      <div class="t-start">
        <button type="button" class="btn main" data-start="daily"${done === undefined ? '' : ' disabled'}>Today’s storm</button>
        <button type="button" class="btn" data-start="free">Free run</button>
        ${miss.length ? `<button type="button" class="btn" data-start="again">Practise ${plural(miss.length, 'missed riddle')}</button>` : ''}
      </div>
      <p class="s">${done === undefined ? 'Today’s storm is the same for everyone and counts once.' : `Today’s storm: ${done} points. A new one gathers tomorrow.`}</p>
      ${codexHTML()}`;
  }
  function codexHTML() {
    const ok = solved(), words = new Set(ok.flatMap(q => q.it.m)), fronts = RS.model.fronts;
    if (!Object.keys(codex.seen).length) return '';
    const regions = Object.keys(D.regions).map(r => [r, pool.filter(q => q.it.region === r), ok.filter(q => q.it.region === r)]).filter(x => x[1].length);
    return `<details class="codex"><summary>Your codex: ${ok.length} of ${pool.length} riddles solved, ${words.size} words gathered</summary>
      <p class="s">Best run ${codex.best} points · ${plural(codex.runs, 'run')} · reached the eye ${plural(codex.eyes, 'time')}</p>
      <h4>Words gathered, by front</h4>
      ${fronts.map(f => { const n = f.members.filter(w => words.has(w)).length; return `<p class="gather"><b>${f.name.map(label).map(esc).join(' · ')}</b> <span class="s">${n} of ${f.members.length}</span><br>${f.members.map(w => `<span class="emo${words.has(w) ? ' lit' : ' off'}" title="${esc(label(w))}" role="img" aria-label="${esc(label(w))}${words.has(w) ? '' : ', not gathered yet'}">${symOf(w)}</span>`).join('')}</p>`; }).join('')}
      <h4>Riddles solved, by region</h4>${RS.bars(regions.map(([r, all, got]) => [`${regionName(r)} (of ${all.length})`, got.length, RS.regionColor(r)]), Math.max(...regions.map(x => x[1].length)))}
      <button type="button" class="btn small" data-forget>Clear the codex</button></details>`;
  }

  /* ---------- a run ---------- */
  function start(mode) {
    const seed = mode === 'daily' ? E.hash('storm ' + today()) : Math.floor(Math.random() * 2 ** 31);
    run = { mode, rnd: E.random(seed), ring: 0, n: 0, lanterns: LANTERNS, charge: 2, points: 0, streak: 0, longest: 0, used: new Set(), front: null, log: [] };
    if (mode === 'again') run.queue = missed().sort((a, b) => record(b).w - record(a).w).slice(0, RINGS.length * PER_RING);
    next();
  }
  /** The next riddle: from this ring's band, or the nearest band that still has one; from the chosen region if a front blows. */
  function draw() {
    if (run.queue) return run.queue.shift() || null;
    let free = pool.filter(q => !run.used.has(q.it.id));
    if (run.front) { const own = free.filter(q => q.it.region === run.front); if (own.length) free = own; }
    const near = Math.min(...free.map(q => Math.abs(q.band - run.ring)));
    const c = free.filter(q => Math.abs(q.band - run.ring) === near);
    // free runs prefer riddles you have not solved yet; today's storm must be equal for everyone
    const fresh = run.mode === 'free' ? c.filter(q => !record(q).r) : c;
    const from = fresh.length ? fresh : c;
    return from[Math.floor(run.rnd() * from.length)];
  }
  function next() {
    const q = draw();
    if (!q) return end(true);
    run.used.add(q.it.id);
    const ring = run.queue ? Math.min(2, q.band) : run.ring;
    run.q = q; run.choices = E.choices(D, pool, q, ring, run.rnd); run.hints = new Set(); run.cut = []; run.answered = null;
    ask(true);
  }
  const bar = () => `<div class="t-bar"><span><b>${run.queue || run.mode === 'again' ? 'Practice' : 'Ring ' + (run.ring + 1) + ' of ' + RINGS.length}</b> ${run.mode === 'again' ? '' : esc(RINGS[run.ring][0]) + ', riddle ' + (run.n % PER_RING + 1) + ' of ' + PER_RING}</span>
      <span role="img" aria-label="${plural(run.lanterns, 'lantern')} left">${'🏮'.repeat(run.lanterns)}</span>
      <span>Charge <b>${run.charge}</b></span><span><b>${run.points}</b> points${run.streak > 1 ? `, ${run.streak} in a row` : ''}</span></div>`;
  function ask(focus) {
    const { it } = run.q, h = run.hints;
    box.innerHTML = `${bar()}
      <div class="t-card">
        <p class="t-q" id="trialQ" tabindex="-1">${esc(it.text)}</p>
        <div class="t-hinted" aria-live="polite">${h.has('words') ? `<p>It is about ${it.m.map(w => symOf(w) + ' ' + esc(label(w).toLowerCase())).join(', ')}.</p>` : ''}
        ${h.has('origin') ? `<p>${esc(it.culture)}, ${esc(D.eras[it.era].label.toLowerCase())}. ${esc(it.src)}.${it.orig ? ` <span${langAttr(it.culture)}>${esc(it.orig)}</span>` : ''}</p>` : ''}
        ${h.has('device') ? `<p>${esc(D.devices[it.device].label)}: ${esc(D.devices[it.device].note.toLowerCase())}</p>` : ''}</div>
        <div class="t-choices" role="group" aria-labelledby="trialQ">${run.choices.map((c, i) => `<button type="button" data-choice="${i}"${run.cut.includes(i) ? ' disabled' : ''}><kbd>${i + 1}</kbd> ${esc(c)}</button>`).join('')}</div>
        <div class="t-hints"><span class="s">Hints</span>${Object.entries(HINTS).map(([k, [t, c]]) => `<button type="button" class="btn small" data-hint="${k}"${h.has(k) || run.charge < c || (k === 'cut' && run.choices.length < 4) ? ' disabled' : ''}>${t} (${c})</button>`).join('')}</div>
      </div>
      <p class="t-foot"><button type="button" class="btn small" data-stop>Leave the storm</button></p>`;
    if (focus) $('#trialQ').focus({ preventScroll: true });
  }
  function hint(k) {
    const cost = HINTS[k][1];
    if (run.charge < cost || run.hints.has(k) || run.answered) return;
    run.charge -= cost; run.hints.add(k);
    if (k === 'cut') {
      const wrong = run.choices.map((c, i) => i).filter(i => run.choices[i] !== run.q.answer);
      while (run.cut.length < 2 && wrong.length) run.cut.push(wrong.splice(Math.floor(run.rnd() * wrong.length), 1)[0]);
    }
    ask(false);
    (box.querySelector(`[data-hint="${k}"]:not(:disabled)`) || $('#trialQ')).focus({ preventScroll: true });
  }
  function answer(i) {
    if (!run || run.answered || run.cut.includes(i) || run.choices[i] === undefined) return;
    const q = run.q, right = run.choices[i] === q.answer;
    run.answered = { i, right };
    let gain = 0;
    if (right) {
      run.streak++; run.longest = Math.max(run.longest, run.streak);
      gain = 10 * (run.ring + 1) + 5 * Math.min(5, run.streak - 1);
      if (run.front && q.it.region === run.front) gain = Math.round(gain * 1.5);
      gain = Math.max(5, gain - 3 * run.hints.size);
      run.points += gain; run.charge = Math.min(MAX_CHARGE, run.charge + 1);
    } else { run.streak = 0; if (run.mode !== 'again') run.lanterns--; }
    const rec = record(q), before = new Set(solved().flatMap(x => x.it.m));
    codex.seen[keyOf(q)] = { r: rec.r + (right ? 1 : 0), w: right ? Math.min(rec.w, rec.r + 1) : rec.w + 1 };
    store.set('codex', codex);
    const fresh = right ? q.it.m.filter(w => !before.has(w)) : [];
    run.log.push({ q, right, said: run.choices[i] }); run.n++;
    const over = run.lanterns <= 0, ringDone = run.mode !== 'again' && run.n % PER_RING === 0, last = ringDone && run.ring === RINGS.length - 1;
    box.innerHTML = `${bar().replace(/riddle \d of/, 'riddle ' + ((run.n - 1) % PER_RING + 1) + ' of')}
      <div class="t-card ${right ? 'good' : 'bad'}">
        <p class="t-q">${esc(q.it.text)}</p>
        <p class="t-res" id="trialRes" tabindex="-1" role="status"><b>${right ? `Right. +${gain}` : 'Not this time.'}</b> ${esc(q.it.answer)}</p>
        ${right ? '' : `<p class="s">You said: ${esc(run.choices[i])}. ${run.mode === 'again' ? '' : 'A lantern goes out.'}</p>`}
        ${q.it.orig ? `<p class="s"${langAttr(q.it.culture)}>${esc(q.it.orig)}</p>` : ''}
        <p class="s">${esc(q.it.culture)} · ${esc(q.it.src)} · ${esc(D.devices[q.it.device].label)}</p>
        ${fresh.length ? `<p>New in your codex: ${fresh.map(w => symOf(w) + ' ' + esc(label(w))).join(', ')}</p>` : ''}
        <div class="chips">${q.it.m.map(chip).join('')}</div>
        ${kin(q.it)}
      </div>
      <p class="t-foot"><button type="button" class="btn main" data-next="${over ? 'end' : last ? 'eye' : ringDone ? 'wind' : 'q'}">${over ? 'The storm wins' : last ? 'Step into the eye' : ringDone ? 'Choose your wind' : 'Next riddle'}</button></p>`;
    $('#trialRes').focus({ preventScroll: true });
  }
  /** Between rings: two regional fronts and one gift. */
  function wind() {
    const left = Object.keys(D.regions).filter(r => pool.filter(q => q.it.region === r && !run.used.has(q.it.id)).length >= PER_RING);
    const pick = []; while (pick.length < 2 && left.length) pick.push(left.splice(Math.floor(run.rnd() * left.length), 1)[0]);
    const gift = run.lanterns < LANTERNS || run.rnd() < 0.4 ? 'lantern' : 'charge';
    run.ring++;
    box.innerHTML = `${bar().replace(/, riddle.*?(?=<\/span>)/, '')}
      <div class="t-card"><p class="t-q" id="trialRes" tabindex="-1">Which wind do you follow into ring ${run.ring + 1}?</p><p class="s">${esc(RINGS[run.ring][1])}</p>
      <div class="t-winds">${pick.map(r => `<button type="button" data-wind="${r}"><b>Wind from ${esc(regionName(r))}</b><span>The next three riddles come from there. Each is worth half as much again.</span></button>`).join('')}
      <button type="button" data-wind="+${gift}"><b>${gift === 'lantern' ? 'A sheltered spot' : 'A charged cloud'}</b><span>${gift === 'lantern' ? 'One extra lantern, riddles from anywhere.' : 'Three extra charge, riddles from anywhere.'}</span></button></div></div>`;
    $('#trialRes').focus({ preventScroll: true });
  }
  function follow(w) {
    run.front = w[0] === '+' ? null : w;
    if (w === '+lantern') run.lanterns = Math.min(MAX_LANTERNS, run.lanterns + 1);
    if (w === '+charge') run.charge = Math.min(MAX_CHARGE, run.charge + 3);
    next();
  }
  function end(eye) {
    const good = run.log.filter(l => l.right), practice = run.mode === 'again';
    if (eye && !practice) run.points += run.lanterns * 25;
    if (!practice) {
      codex.runs++; if (eye) codex.eyes++;
      codex.best = Math.max(codex.best, run.points);
      if (run.mode === 'daily') codex.daily = { ...Object.fromEntries(Object.entries(codex.daily).slice(-30)), [today()]: run.points };
      store.set('codex', codex);
    }
    // what the run says about the player: the kind of riddle that went best and worst
    const kinds = {}; run.log.forEach(l => { const k = kinds[l.q.it.device] || (kinds[l.q.it.device] = [0, 0]); k[l.right ? 0 : 1]++; });
    const by = Object.entries(kinds).filter(([, [a, b]]) => a + b > 1).sort((x, y) => y[1][0] / (y[1][0] + y[1][1]) - x[1][0] / (x[1][0] + x[1][1]));
    const tail = by.length > 1 && by[0][1][0] / (by[0][1][0] + by[0][1][1]) > by[by.length - 1][1][0] / (by[by.length - 1][1][0] + by[by.length - 1][1][1])
      ? `<p>${esc(D.devices[by[0][0]].label)} riddles suit you best (${by[0][1][0]} of ${by[0][1][0] + by[0][1][1]}); ${esc(D.devices[by[by.length - 1][0]].label.toLowerCase())} riddles are where the storm catches you (${by[by.length - 1][1][0]} of ${by[by.length - 1][1][0] + by[by.length - 1][1][1]}).</p>` : '';
    const log = run.log, points = run.points, title = practice ? 'Practice done' : eye ? 'You reached the eye' : `The storm took you in ring ${run.ring + 1}`;
    const longest = run.longest, lanterns = run.lanterns;
    home();
    box.insertAdjacentHTML('afterbegin', `<div class="t-card t-end"><p class="t-q" id="trialRes" tabindex="-1">${title}</p>
      <p><b>${good.length} of ${log.length}</b> right${practice ? '.' : `, <b>${points} points</b>${eye ? `, ${lanterns * 25} of them for the lanterns you kept` : ''}. Longest streak: ${longest}.`}</p>${tail}
      <ul class="plain">${log.map(l => `<li class="${l.right ? 'ok' : 'no'}"><span aria-hidden="true">${l.right ? '✓' : '✗'}</span><span class="visually-hidden">${l.right ? 'Right' : 'Wrong'}: </span>${esc(l.q.it.text)} <b>${esc(l.q.answer)}</b></li>`).join('')}</ul></div>`);
    $('#trialRes').focus({ preventScroll: true });
  }

  box.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.start) start(d.start);
    else if (d.choice !== undefined) answer(Number(d.choice));
    else if (d.hint) hint(d.hint);
    else if (d.wind) follow(d.wind);
    else if (d.next) ({ q: next, wind, end: () => end(false), eye: () => end(true) })[d.next]();
    else if (d.stop !== undefined) { if (run.log.length) end(false); else home(); }
    else if (d.forget !== undefined) {
      if (d.sure) { codex = blank(); store.set('codex', codex); home(); }
      else { d.sure = '1'; b.textContent = 'Really clear everything?'; }
    }
  });
  // number keys answer, but only while the trial has the focus
  box.addEventListener('keydown', e => { if (run && !run.answered && /^[1-9]$/.test(e.key) && !e.ctrlKey && !e.metaKey && !e.altKey) answer(Number(e.key) - 1); });
  home();
  // for the tests
  RS.trial = { pool: pool.length, current: () => run && { answer: run.q.answer, choices: run.choices, ring: run.ring, lanterns: run.lanterns, charge: run.charge, region: run.q.it.region }, byId };
})();
