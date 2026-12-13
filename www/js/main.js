// Scale Frontier: screens, saving, input and the game loop.
(function () {
  'use strict';
  const FF = window.FF, R = window.Render, Sfx = window.Sfx;
  const { DEF, DEF_ORDER, EN, COUNTER, TIERS } = FF;
  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const shuffle = (a, r = Math.random) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------- cases ----------
  const CASES = window.CASES.slice();
  const byId = Object.fromEntries(CASES.map((c) => [c.id, c]));
  const coreLabel = (c) => c.core || (c.org.length < 22 ? c.org : 'Core');
  const CHAPTER = { Training: 'Day one at Northwind Cloud', Easy: 'Chapter 1: Growing pains', Medium: 'Chapter 2: Scale breaks things', Advanced: 'Chapter 3: Distributed trouble', Expert: 'Chapter 4: The whole internet is watching' };
  const fmt = (n) => n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'k' : n.toLocaleString('en-US');
  const REQ = 100; // each moving packet stands for this many requests

  // ---------- save ----------
  const KEY = 'sf_save_v1';
  const DEFAULT_SETTINGS = { sfx: true, music: true, speed: 1, reduceMotion: false, cb: false, text: 1, left: false, vibrate: true, openAll: false, crt: false, fx: 2 };
  let save;
  function load() {
    let raw = null;
    try { raw = localStorage.getItem(KEY); } catch (e) { /* storage may be blocked */ }
    if (!raw && window.AndroidSave) try { raw = window.AndroidSave.load(); } catch (e) { /* bridge missing */ }
    try { save = raw ? JSON.parse(raw) : null; } catch (e) { save = null; }
    save = Object.assign({ v: 1, cases: {}, codex: { en: {}, def: {}, cases: {} }, ach: {}, stats: { kills: 0, wins: 0, losses: 0, qr: 0, qw: 0, hints: 0, built: 0, leaks: 0, perfect: 0, bosses: 0, walls: 0, restores: 0, freed: 0 }, daily: { last: '', streak: 0, best: 0, done: {} }, endless: {}, snap: null, tut: false }, save || {});
    save.settings = Object.assign({}, DEFAULT_SETTINGS, save.settings || {});
    save.stats = Object.assign({ kills: 0, wins: 0, losses: 0, qr: 0, qw: 0, hints: 0, built: 0, leaks: 0, perfect: 0, bosses: 0, walls: 0, restores: 0, freed: 0 }, save.stats);
  }
  function persist() {
    const raw = JSON.stringify(save);
    try { localStorage.setItem(KEY, raw); } catch (e) { /* ignore */ }
    if (window.AndroidSave) try { window.AndroidSave.save(raw); } catch (e) { /* ignore */ }
  }
  function applySettings() {
    const s = save.settings;
    Sfx.sfxOn = s.sfx; Sfx.musicOn = s.music; if (!s.music) Sfx.stopMusic();
    R.opt.reduceMotion = s.reduceMotion; R.opt.cb = s.cb; R.vibrate = s.vibrate;
    document.documentElement.style.setProperty('--fs', s.text);
    document.body.classList.toggle('left', s.left); document.body.classList.toggle('crt', !!s.crt); document.body.classList.toggle('rm', !!s.reduceMotion); R.opt.fx = s.fx;
  }
  const sfx = (n) => { if (save.settings.sfx) Sfx.play(n); };

  // ---------- unlocking ----------
  const tierCases = (t) => CASES.filter((c) => c.tier === t);
  const doneIn = (t) => tierCases(t).filter((c) => save.cases[c.id] && save.cases[c.id].stars > 0).length;
  function tierOpen(t) {
    const i = TIERS.indexOf(t);
    if (i <= 1 || save.settings.openAll) return true;
    return doneIn(TIERS[i - 1]) >= 5;
  }
  const totalStars = () => Object.values(save.cases).reduce((a, c) => a + (c.stars || 0), 0);

  // ---------- achievements ----------
  const ACH = [
    ['first', 'First shift', 'Finish the training shift', () => save.cases.train && save.cases.train.stars],
    ['win1', 'Pager accepted', 'Win your first real case', () => save.stats.wins >= 2],
    ['win10', 'On call', 'Win 10 cases', () => save.stats.wins >= 10],
    ['win25', 'Night shift regular', 'Win 25 cases', () => save.stats.wins >= 25],
    ['win50', 'Incident commander', 'Win 50 cases', () => save.stats.wins >= 50],
    ['all', 'Every outage, ever', 'Win every case', () => CASES.every((c) => save.cases[c.id] && save.cases[c.id].stars)],
    ['easy', 'Growing pains', 'Win every Easy case', () => tierCases('Easy').every((c) => save.cases[c.id] && save.cases[c.id].stars)],
    ['medium', 'Scale broke things, you fixed them', 'Win every Medium case', () => tierCases('Medium').every((c) => save.cases[c.id] && save.cases[c.id].stars)],
    ['advanced', 'Distributed systems survivor', 'Win every Advanced case', () => tierCases('Advanced').every((c) => save.cases[c.id] && save.cases[c.id].stars)],
    ['expert', 'Global scale', 'Win every Expert case', () => tierCases('Expert').every((c) => save.cases[c.id] && save.cases[c.id].stars)],
    ['star3', 'Five nines', 'Earn 3 stars on a case', () => Object.values(save.cases).some((c) => c.stars >= 3)],
    ['star50', 'Fifty stars', 'Earn 50 stars', () => totalStars() >= 50],
    ['star150', 'Constellation', 'Earn 150 stars', () => totalStars() >= 150],
    ['perfect', 'Zero errors', 'Win with the full error budget left', () => save.stats.perfect >= 1],
    ['perfect10', 'Boring is beautiful', 'Win 10 cases with the full error budget left', () => save.stats.perfect >= 10],
    ['kill500', 'Fifty thousand served', 'Serve 50,000 requests', () => save.stats.kills >= 500],
    ['kill5000', 'Half a million served', 'Serve 500,000 requests', () => save.stats.kills >= 5000],
    ['kill20000', 'Two million served', 'Serve 2,000,000 requests', () => save.stats.kills >= 20000],
    ['boss1', 'Peak survived', 'Survive a peak wave', () => save.stats.bosses >= 1],
    ['boss25', 'Black Friday veteran', 'Survive 25 peak waves', () => save.stats.bosses >= 25],
    ['q10', 'Quick study', 'Answer 10 design review questions right', () => save.stats.qr >= 10],
    ['q100', 'Staff engineer', 'Answer 100 design review questions right', () => save.stats.qr >= 100],
    ['build100', 'Architect', 'Build 100 components', () => save.stats.built >= 100],
    ['wall', 'Drain the bad route', 'Close an entry route with a traffic switch', () => save.stats.walls >= 1],
    ['restore', 'Back online', 'Bring 10 knocked-out components back', () => save.stats.restores >= 10],
    ['freed', 'Bots shown the door', 'Drop 50 bot requests with a level 3 rate limiter', () => save.stats.freed >= 50],
    ['codexE', 'Know your failure modes', 'Meet all 8 kinds of traffic and failure', () => Object.keys(save.codex.en).length >= 8],
    ['codexD', 'Full toolbox', 'Build all 10 kinds of component', () => Object.keys(save.codex.def).length >= 10],
    ['read50', 'Postmortem reader', 'Read 50 real postmortems', () => Object.keys(save.codex.cases).length >= 50],
    ['daily1', 'Daily duty', 'Finish a daily challenge', () => save.daily.best >= 1],
    ['daily7', 'Week on call', 'Reach a 7 day daily streak', () => save.daily.best >= 7],
    ['end10', 'Long night', 'Survive 10 waves in endless mode', () => Object.values(save.endless).some((v) => v >= 10)],
    ['end25', 'Infinite scale', 'Survive 25 waves in endless mode', () => Object.values(save.endless).some((v) => v >= 25)],
    ['nohint', 'On my own', 'Win an Advanced or Expert case without hints', () => save.stats.nohintHard >= 1],
    ['whale', 'No more whales', 'Win the Twitter Fail Whale case', () => save.cases.failwhale && save.cases.failwhale.stars],
    ['bgp', 'Back on the map', 'Win the Facebook 2021 case', () => save.cases.fb2021 && save.cases.fb2021.stars],
    ['crowd', 'Staged rollout', 'Win the CrowdStrike case', () => save.cases.crowdstrike && save.cases.crowdstrike.stars],
  ];

  function checkAch() {
    for (const [id, n] of ACH) {
      if (save.ach[id]) continue;
      const a = ACH.find((x) => x[0] === id);
      let ok = false; try { ok = !!a[3](); } catch (e) { ok = false; }
      if (ok) { save.ach[id] = Date.now(); toast('🏅 ' + n); sfx('win'); }
    }
  }

  // ---------- screens ----------
  let mode = 'title';
  function show(id) {
    if (id !== 'battle') { closeModal(); paused = false; $('#panel').hidden = true; $('#hintBox').hidden = true; $('#raoSay').classList.toggle('on', false); }
    $$('.scr').forEach((s) => s.classList.toggle('on', s.id === 'scr-' + id));
    $('#hud').hidden = id !== 'battle'; $('#dock').hidden = id !== 'battle'; $('#hMet').hidden = id !== 'battle'; if (id !== 'battle') $('#fc').hidden = true;
    mode = id;
  }
  let toastT = 0;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('on'), 2200); }
  function modal(html, cls) { const m = $('#modal'); m.className = 'modal on ' + (cls || ''); $('#modalBox').innerHTML = html; return $('#modalBox'); }
  function closeModal() { $('#modal').className = 'modal'; }

  document.addEventListener('click', (e) => {
    const go = e.target.closest('[data-go]'); if (!go) return;
    sfx('tap'); const to = go.dataset.go;
    if (to === 'title') showTitle(); else if (to === 'map') showMap(); else if (to === 'codex') showCodex(); else if (to === 'ach') showAch(); else if (to === 'settings') showSettings(); else if (to === 'stats') showStats();
  });

  function showTitle() {
    show('title'); Sfx.music(0);
    const resume = save.snap && byId[save.snap.caseId];
    $('#bResume').hidden = !resume;
    if (resume) $('#bResume').textContent = '▶ Resume ' + byId[save.snap.caseId].title + ' (wave ' + (save.snap.wave + 1) + ')';
    $('#tStars').textContent = '★ ' + totalStars() + ' · 🏅 ' + Object.keys(save.ach).length + '/' + ACH.length;
  }

  let mapTier = 'Training';
  function showMap() {
    show('map');
    $('#mapStars').textContent = '★ ' + totalStars();
    $('#tierTabs').innerHTML = TIERS.map((t) => `<button class="tab ${t === mapTier ? 'on' : ''} ${tierOpen(t) ? '' : 'locked'}" data-tier="${t}">${tierOpen(t) ? '' : '🔒 '}${t} <small>${doneIn(t)}/${tierCases(t).length}</small></button>`).join('');
    const open = tierOpen(mapTier);
    const prev = TIERS[TIERS.indexOf(mapTier) - 1];
    $('#mapList').innerHTML = `<p class="chapter">${esc(CHAPTER[mapTier] || '')}</p>` + (open ? '' : `<p class="lockmsg">Win 5 ${prev} cases to open this tier. You have ${doneIn(prev)}.</p>`) +
      tierCases(mapTier).map((c) => {
        const s = save.cases[c.id] || {}, t = FF.classify(c)[0];
        return `<button class="card ${open ? '' : 'dim'}" data-case="${c.id}" ${open ? '' : 'disabled'}>
          <canvas class="cic" width="44" height="44" data-en="${t}"></canvas>
          <span class="ct"><b>${esc(c.title)}</b><small>${esc(c.org)} · ${esc(c.year)}</small><small class="atk">${esc(c.attack)}</small></span>
          <span class="st">${'★'.repeat(s.stars || 0)}<i>${'★'.repeat(3 - (s.stars || 0))}</i></span></button>`;
      }).join('');
    $$('.cic').forEach((cv) => { const c2 = cv.getContext('2d'); R.enemyIcon(c2, cv.dataset.en, 22, 22, 12); });
  }
  $('#tierTabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tier]'); if (!b) return; sfx('tap'); mapTier = b.dataset.tier; showMap(); });
  $('#mapList').addEventListener('click', (e) => { const b = e.target.closest('[data-case]'); if (!b || b.disabled) return; sfx('tap'); showBrief(byId[b.dataset.case], {}); });

  // ---------- mentor ----------
  const RAO = `<svg viewBox="0 0 120 140" class="rao" aria-hidden="true">
    <ellipse cx="60" cy="134" rx="34" ry="5" fill="rgba(0,0,0,.35)"/>
    <path d="M22 132 Q24 92 60 90 Q96 92 98 132Z" fill="#2fb8a3"/><path d="M50 92 L60 112 L70 92Z" fill="#e9fffb"/>
    <rect x="52" y="78" width="16" height="16" rx="6" fill="#b07a55"/>
    <g class="head"><ellipse cx="60" cy="56" rx="26" ry="29" fill="#c68b62"/>
    <path d="M33 52 Q34 24 60 24 Q88 24 87 52 Q80 36 60 38 Q42 38 33 52Z" fill="#1d1d2b"/>
    <g class="eyes"><ellipse cx="50" cy="58" rx="3.4" ry="4" fill="#1d1d2b"/><ellipse cx="70" cy="58" rx="3.4" ry="4" fill="#1d1d2b"/></g>
    <rect x="41" y="51" width="16" height="12" rx="4" fill="none" stroke="#1d1d2b" stroke-width="2"/><rect x="63" y="51" width="16" height="12" rx="4" fill="none" stroke="#1d1d2b" stroke-width="2"/><path d="M57 56 H63" stroke="#1d1d2b" stroke-width="2"/>
    <ellipse class="mouth" cx="60" cy="73" rx="6" ry="2" fill="#7a3b2e"/></g>
    <rect x="80" y="104" width="22" height="16" rx="3" fill="#132a40" stroke="#5ef0d2" stroke-width="2"/></svg>`;
  let typeTimer = 0;
  function typeLines(el, lines, done) {
    clearInterval(typeTimer);
    const full = lines.map((l) => '<p>' + esc(l) + '</p>').join('');
    if (save.settings.reduceMotion) { el.innerHTML = full; done && done(); return; }
    let li = 0, ci = 0; el.innerHTML = ''; const host = el.closest('.brief'); if (host) host.classList.add('talk');
    let p = document.createElement('p'); el.appendChild(p);
    typeTimer = setInterval(() => {
      if (li >= lines.length) { clearInterval(typeTimer); if (host) host.classList.remove('talk'); done && done(); return; }
      ci += 2; p.textContent = lines[li].slice(0, ci);
      if (ci >= lines[li].length) { li++; ci = 0; if (li < lines.length) { p = document.createElement('p'); el.appendChild(p); } }
    }, 18);
    el.onclick = () => { clearInterval(typeTimer); el.innerHTML = full; if (host) host.classList.remove('talk'); done && done(); el.onclick = null; };
  }

  // ---------- briefing ----------
  let cur = null, curOpts = {};
  function showBrief(c, opts) {
    cur = c; curOpts = opts || {}; S = null;
    show('brief'); Sfx.music(1);
    const P = FF.prepCase(c, curOpts);
    const types = [...new Set(P.waves.flat().map((q) => q.type))];
    const tag = curOpts.daily ? `<span class="pill gold">Daily challenge: ${esc(twistName(curOpts.twist))}</span>` : curOpts.endless ? '<span class="pill gold">Endless mode</span>' : '';
    $('#briefHead').innerHTML = `${tag}<h2>${esc(c.title)}</h2><p class="meta">${esc(c.org)} · ${esc(c.year)} · <b>${esc(c.tier)}</b> · ${esc(c.attack)}</p>`;
    $('#briefRao').innerHTML = RAO;
    typeLines($('#briefText'), c.brief);
    $('#briefThreats').innerHTML = '<h4>Expected traffic and failures</h4>' + types.map((t) => `<span class="chip" data-codex-en="${t}"><canvas width="30" height="30" data-en="${t}"></canvas>${esc(EN[t].n)}${t === P.main ? ' <b>peak</b>' : ''}</span>`).join('');
    $('#briefDefs').innerHTML = '<h4>Your components</h4>' + P.unlocked.map((d) => `<span class="chip" data-codex-def="${d}"><canvas width="30" height="30" data-def="${d}"></canvas>${esc(DEF[d].n)} <small>$${DEF[d].cost}</small></span>`).join('');
    $$('#scr-brief canvas[data-en]').forEach((cv) => R.enemyIcon(cv.getContext('2d'), cv.dataset.en, 15, 15, 9));
    $$('#scr-brief canvas[data-def]').forEach((cv) => R.towerIcon(cv.getContext('2d'), cv.dataset.def, 15, 15, 0, 0.62));
    $('#briefInfo').textContent = curOpts.endless ? 'Survive as many waves as you can.' : `${P.waves.length} waves · ${(c.qs || []).length} design review questions · ${P.map.paths.length} entry route${P.map.paths.length > 1 ? 's' : ''} · protecting ${coreLabel(c)}`;
  }
  $('#scr-brief').addEventListener('click', (e) => {
    const en = e.target.closest('[data-codex-en]'), df = e.target.closest('[data-codex-def]');
    if (en) codexCard('en', en.dataset.codexEn); else if (df) codexCard('def', df.dataset.codexDef);
  });
  $('#bStart').onclick = () => { sfx('gate'); startBattle(cur, curOpts); };

  // ---------- battle ----------
  let S = null, ui = { sel: null, hintSlot: null, hintPath: null, wallPick: false, coreLabel: '' }, paused = false, speed = 1, quizQ = [], quizAt = [], asked = 0;
  let hintLevel = 0, hintUsed = false, quizHintUsed = false, wrongs = 0, idle = 0, lastHits = 0, battleKills0 = 0;
  function startBattle(c, opts, snap) {
    S = FF.newBattle(c, opts);
    if (snap) FF.restoreSnap(S, snap);
    ui = { sel: null, hintSlot: null, hintPath: null, wallPick: false, coreLabel: coreLabel(c) };
    paused = false; speed = save.settings.speed || 1; hintLevel = 0; hintUsed = !!(snap && snap.hintUsed); quizHintUsed = false; wrongs = 0; idle = 0; lastHits = 0; battleKills0 = S.kills;
    const qs = (c.qs || []).map((q) => ({ ...q, ord: shuffle([0, 1, 2, 3]) }));
    quizQ = opts.endless ? [] : qs;
    const n = S.nWaves, m = quizQ.length;
    quizAt = []; for (let k = 0; k < m; k++) quizAt.push(Math.min(n - 1, Math.max(1, Math.round((k + 1) * n / (m + 1)))));
    asked = snap ? snap.asked || 0 : 0;
    R.reset(); show('battle'); R.resize(); Sfx.music(2);
    save.codex.cases[c.id] = save.codex.cases[c.id] || 0;
    buildDock(); hud(); closeModal(); fitBoard();
    if (c.id === 'train' && !save.tut) tutorial(0);
    else rao(opts.endless ? 'Endless mode. Traffic keeps growing. How long can you keep the system up?' : snap ? 'Picking up where you left off.' : firstTip(c));
  }
  function firstTip(c) {
    const P = S, main = EN[P.main], ctr = DEF[COUNTER[P.main]];
    return `Watch for ${main.n.toLowerCase()} here. ${ctr && COUNTER[P.main] !== 'firewall' ? 'A ' + ctr.n + ' is the answer.' : 'App servers along the route will do the heavy lifting.'}`;
  }
  let raoT = 0;
  function rao(text, ms) {
    const b = $('#raoSay'); b.innerHTML = `<span class="mini">${RAO}</span><span>${esc(text)}</span>`; b.classList.add('on');
    clearTimeout(raoT); raoT = setTimeout(() => b.classList.remove('on'), ms || 4500);
  }

  function buildDock() {
    $('#dockDefs').innerHTML = S.unlocked.filter((d) => d !== 'wall').map((d) => `<button class="def" data-def="${d}"><canvas width="44" height="44" data-def="${d}"></canvas><small>$${DEF[d].cost}</small></button>`).join('') +
      (S.unlocked.includes('wall') ? `<button class="def" id="bWall"><canvas width="44" height="44" id="cvWall"></canvas><small>$${DEF.wall.cost}</small></button>` : '');
    $$('#dockDefs canvas[data-def]').forEach((cv) => R.towerIcon(cv.getContext('2d'), cv.dataset.def, 22, 22, 0, 0.9));
    const w = $('#cvWall'); if (w) { const c2 = w.getContext('2d'); c2.fillStyle = '#adb5bd'; c2.fillRect(8, 8, 28, 28); c2.strokeStyle = '#495057'; c2.lineWidth = 2; for (let k = 0; k < 3; k++) { c2.beginPath(); c2.moveTo(10, 15 + k * 8); c2.lineTo(34, 15 + k * 8); c2.stroke(); } }
  }
  let pick = null; // defence chosen in the dock, waiting for a square
  $('#dockDefs').addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b || !S) return; sfx('tap');
    if (b.id === 'bWall') { ui.wallPick = !ui.wallPick; pick = null; ui.sel = null; if (ui.wallPick) rao('Tap the yellow box on the route you want to drain. One route always stays open.'); refreshDock(); return; }
    const d = b.dataset.def;
    if (ui.sel != null && !S.towers[ui.sel]) { tryBuild(ui.sel, d); return; }
    pick = pick === d ? null : d; ui.wallPick = false;
    if (pick) showInfo(d); refreshDock();
  });
  function showInfo(d) { const x = DEF[d]; $('#panel').innerHTML = `<b>${esc(x.n)}</b> <span class="pill">$${x.cost}</span><p>${esc(x.d)}</p><p class="dim">Now tap a + square.</p>`; $('#panel').hidden = false; }
  function tryBuild(slot, d) {
    const err = FF.build(S, slot, d);
    if (err === 'cash') { toast('Not enough budget'); sfx('wrong'); return; }
    if (err) return;
    save.stats.built++; if (!save.codex.def[d]) { save.codex.def[d] = 1; }
    pick = null; ui.sel = slot; hintLevel = 0; ui.hintSlot = null; idle = 0; towerPanel(slot);
    if (tutStep >= 0) tutorial(tutStep + 1);
  }
  function towerPanel(slot) {
    const t = S.towers[slot]; const p = $('#panel');
    if (!t) { // empty square: offer what can be built here
      p.innerHTML = '<b>Add a component</b><div class="opts">' + S.unlocked.filter((d) => d !== 'wall').map((d) => `<button class="btn sm ${S.cash < DEF[d].cost ? 'off' : ''}" data-b="${d}">${esc(DEF[d].n)} $${DEF[d].cost}</button>`).join('') + '</div>';
      p.hidden = false; return;
    }
    const st = FF.towerStat(t), up = t.lv < 3 ? FF.upCost(t) : null;
    p.innerHTML = `<b>${esc(DEF[t.type].n)}</b> <span class="pill">Level ${t.lv}</span> <span class="pill">${fmt(t.kills * REQ)} served</span>${t.boost ? ` <span class="pill lbp">+${Math.round((t.boost - 1) * 100)}% from load balancer</span>` : ''}
      <p>${esc(DEF[t.type].d)}</p>${t.type === 'limiter' && t.lv < 3 ? '<p class="dim">Level 3 drops abusive bot traffic outright.</p>' : ''}
      <div class="opts">${t.frozen ? '<button class="btn sm gold" data-a="restore">Bring back online</button>' : ''}${t.worn ? '<button class="btn sm gold" data-a="repair">Restart $12</button>' : ''}
      ${up ? `<button class="btn sm ${S.cash < up ? 'off' : ''}" data-a="up">Upgrade $${up}</button>` : '<span class="pill">Max level</span>'}
      <button class="btn sm ghost" data-a="sell">Sell $${Math.round(t.invested * 0.6)}</button> <a class="why" data-codex-def="${t.type}">How does this work?</a></div>`;
    p.hidden = false;
    void st;
  }
  $('#panel').addEventListener('click', (e) => {
    const b = e.target.closest('[data-b],[data-a],[data-codex-def]'); if (!b || !S) return;
    if (b.dataset.codexDef) { codexCard('def', b.dataset.codexDef); return; }
    sfx('tap');
    if (b.dataset.b) { tryBuild(ui.sel, b.dataset.b); return; }
    const a = b.dataset.a, slot = ui.sel;
    if (a === 'up') { const e2 = FF.upgrade(S, slot); if (e2 === 'cash') { toast('Not enough budget'); sfx('wrong'); } else { hintLevel = 0; ui.hintSlot = null; } }
    if (a === 'sell') { FF.sell(S, slot); ui.sel = null; $('#panel').hidden = true; return; }
    if (a === 'restore') { FF.restore(S, slot); save.stats.restores++; sfx('right'); }
    if (a === 'repair') { if (FF.repair(S, slot) === 'cash') toast('Not enough budget'); }
    towerPanel(slot);
  });

  // tap on the battlefield
  $('#cv').addEventListener('pointerdown', (e) => {
    if (mode !== 'battle' || !S || paused) return;
    Sfx.unlock && Sfx.unlock();
    const [x, y] = R.toWorld(e.clientX, e.clientY);
    if (ui.wallPick) {
      const pi = S.map.paths.findIndex((p, i) => { if (S.walls.includes(i)) return false; const q = p.at(42); return Math.hypot(q[0] - x, q[1] - y) < 34; });
      if (pi >= 0) {
        const err = FF.addWall(S, pi);
        if (err === 'cash') toast('Not enough budget'); else if (err === 'last') toast('One route must stay open'); else if (!err) { save.stats.walls++; save.codex.def.wall = 1; sfx('slam'); rao('Route drained. All traffic now flows through your other paths.'); }
        ui.wallPick = false; ui.hintPath = null; refreshDock();
      }
      return;
    }
    const slot = S.map.slots.find((s) => Math.abs(s.x - x) < 28 && Math.abs(s.y - y) < 28);
    if (!slot) { ui.sel = null; pick = null; $('#panel').hidden = true; refreshDock(); return; }
    const t = S.towers[slot.i];
    if (t && t.frozen) { FF.restore(S, slot.i); save.stats.restores++; sfx('right'); }
    if (!t && pick) { tryBuild(slot.i, pick); return; }
    ui.sel = slot.i; towerPanel(slot.i);
  });

  function refreshDock() {
    if (!S) return;
    $$('#dockDefs .def').forEach((b) => {
      const d = b.dataset.def || 'wall';
      b.classList.toggle('off', S.cash < DEF[d].cost);
      b.classList.toggle('on', pick === d || (d === 'wall' && ui.wallPick));
    });
  }
  function hud() {
    if (!S) return;
    $('#hCash').textContent = '$' + S.cash;
    $('#hCore').textContent = 'Error budget ' + S.core;
    const served = S.kills * REQ, errs = S.leaks * REQ, avail = served + errs ? 100 * served / (served + errs) : 100;
    $('#hMet').innerHTML = `<span>Served <b>${fmt(served)}</b></span><span>Errors <b class="${errs ? 'bad' : ''}">${fmt(errs)}</b></span><span>Availability <b class="${avail < 99 ? 'bad' : avail < 99.9 ? 'warn' : 'ok'}">${avail.toFixed(avail >= 99.95 || avail < 90 ? 1 : 2)}%</b></span>`;
    $('#hCore').classList.toggle('low', S.core <= 6);
    $('#hWave').textContent = S.endless ? 'Wave ' + (S.wave + (S.running ? 1 : 0)) : 'Wave ' + Math.min(S.nWaves, S.wave + (S.running ? 1 : 0)) + '/' + S.nWaves;
    $('#hTitle').textContent = cur.title;
    $('#bSpeed').textContent = speed + '×';
    const canStart = !S.running && !S.over;
    $('#bWave').hidden = !canStart;
    if (canStart) forecast(); else if ($('#fc').dataset.k) { $('#fc').dataset.k = ''; $('#fc').hidden = true; }
    $('#bHint').classList.toggle('glow', needHint());
    refreshDock();
    if (S.boss) { $('#bossBar').hidden = false; $('#bossFill').style.width = (100 * Math.max(0, S.boss.hp / S.boss.max)) + '%'; $('#bossName').textContent = 'Peak load: ' + EN[S.boss.type].n; } else $('#bossBar').hidden = true;
  }
  function forecast() {
    const wt = FF.waveTypes(S, S.wave), peak = (S.waves[S.wave] || []).some((q) => q.boss);
    const key = S.wave + ':' + JSON.stringify(wt) + peak;
    $('#bWave').innerHTML = '▶ Send wave ' + (S.wave + 1);
    const fc = $('#fc'); if (fc.dataset.k === key) return; fc.dataset.k = key; fc.hidden = !Object.keys(wt).length;
    fc.innerHTML = '<b>Forecast</b>' + Object.entries(wt).map(([k, v]) => `<span class="fchip" data-codex-en="${k}"><canvas width="26" height="26" data-en="${k}"></canvas>${v}× ${esc(EN[k].n)}</span>`).join('') + (peak ? '<span class="fchip peak">PEAK</span>' : '');
    fc.querySelectorAll('canvas').forEach((cv) => R.enemyIcon(cv.getContext('2d'), cv.dataset.en, 13, 13, 8));
  }
  function needHint() { return idle > 60 || S.hitsThisWave >= 2 || wrongs >= 2; }
  function fitBoard() { requestAnimationFrame(() => { const d = $('#dock').getBoundingClientRect(), left = save.settings.left; R.inset = { t: $('#hud').getBoundingClientRect().height, r: left ? 0 : window.innerWidth - d.left + 4, l: left ? d.right + 4 : 0, b: 0 }; R.resize(); }); }
  window.addEventListener('resize', () => { if (mode === 'battle') fitBoard(); });
  $('#bWave').onclick = () => { if (!S) return; sfx('alarm'); FF.startWave(S); ui.hintSlot = null; ui.hintPath = null; hintLevel = 0; $('#panel').hidden = true; ui.sel = null; save.snap = null; persist(); idle = 0; };
  $('#bSpeed').onclick = () => { speed = speed === 1 ? 2 : speed === 2 ? 3 : 1; sfx('tap'); hud(); };
  $('#bPause').onclick = () => pauseMenu();
  $('#fc').addEventListener('click', (e) => { const c2 = e.target.closest('[data-codex-en]'); if (c2) codexCard('en', c2.dataset.codexEn); });

  // ---------- hints: nudge, pointer, answer ----------
  function hintText(a, lvl) {
    const slotWord = 'the glowing square';
    switch (a.act) {
      case 'restore': return ['One of your components went dark.', 'A cascading outage knocked a component offline. Look for the grey square.', 'Tap the offline component to bring it back.'][lvl];
      case 'repair': return ['Some components are running degraded.', 'A degraded component, like one leaking memory, works at 60%. Tap it.', 'Tap the degraded component and press Restart for $12.'][lvl];
      case 'build': {
        if (a.for === 'boost') return ['Your app servers are working alone.', 'A Load balancer spreads work across every part around it, so each serves up to 60% more.', `Build a Load balancer on the glowing square, among your busiest parts ($${a.cost}).`][lvl];
        const why = a.for ? EN[a.for].n.toLowerCase() + ' is coming' : 'you need more capacity';
        if (a.for) return [`The next wave brings ${EN[a.for].n.toLowerCase()}. Which component handles that?`, `${EN[a.for].n}: ${EN[a.for].d}`, `Build a ${DEF[a.type].n} on ${slotWord} ($${a.cost}).`][lvl];
        return [`More of the route needs cover, because ${why}.`, 'Look for a square that covers a long stretch of route, near a bend.', `Build a ${DEF[a.type].n} on ${slotWord} ($${a.cost}).`][lvl];
      }
      case 'wall': return ['Two entry routes split your capacity in half.', 'A Traffic switch drains one route at DNS, like moving traffic away from a sick region.', `Drain the route marked with the yellow ring ($${a.cost}).`][lvl];
      case 'upgrade': return ['Your best placed component could do more.', 'Scaling up costs less than adding new parts and serves far more.', `Upgrade the component in the glowing ring ($${a.cost}).`][lvl];
      default: return ['Looks ready. Send the wave when you are.', 'Keep some budget for the next surprise if you like.', 'Press Send wave.'][lvl];
    }
  }
  $('#bHint').onclick = () => {
    if (!S || S.over) return; sfx('hook');
    const a = FF.advise(S);
    if (hintLevel === 0) { save.stats.hints++; }
    hintUsed = true;
    const lvl = Math.min(2, hintLevel);
    const text = hintText(a, lvl);
    ui.hintSlot = lvl >= 1 && a.slot != null ? a.slot : null;
    ui.hintPath = lvl >= 1 && a.act === 'wall' ? a.pi : null;
    const isEn = a.for && EN[a.for], key = isEn ? a.for : (a.act === 'build' ? a.type : null);
    $('#hintBox').innerHTML = `<b>Hint ${lvl + 1} of 3</b><p>${esc(text)}</p><div class="opts">${lvl < 2 ? '<button class="btn sm" id="hMore">Show more</button>' : ''}${key ? `<a class="why" data-codex-${isEn ? 'en' : 'def'}="${key}">Why?</a>` : ''}<button class="btn sm ghost" id="hClose">OK</button></div>`;
    $('#hintBox').hidden = false; $('#raoSay').classList.remove('on');
    hintLevel = lvl + 1;
  };
  $('#hintBox').addEventListener('click', (e) => {
    if (e.target.id === 'hMore') { $('#bHint').onclick(); return; }
    if (e.target.id === 'hClose') { $('#hintBox').hidden = true; return; }
    const en = e.target.closest('[data-codex-en]'), df = e.target.closest('[data-codex-def]');
    if (en) codexCard('en', en.dataset.codexEn); if (df) codexCard('def', df.dataset.codexDef);
  });

  // ---------- tutorial (training case) ----------
  let tutStep = -1;
  const TUT = [
    'Requests flow along the routes from the red entry point to your service. Tap a + square next to a route.',
    'Good. Pick App server to build it there. It serves any request it can see.',
    'Build one more app server further along the route, then press Send wave.',
  ];
  function tutorial(i) {
    tutStep = i;
    if (i >= TUT.length || S.wave > 0) { tutStep = -1; save.tut = true; return; }
    rao(TUT[i], 9000);
    if (i === 0) { const a = FF.advise(S); ui.hintSlot = a.slot; }
    if (i === 2) { ui.hintSlot = FF.bestSlot(S, 'firewall').i; }
  }

  // ---------- intel quiz between waves ----------
  function maybeQuiz() {
    if (asked < quizQ.length && quizAt[asked] <= S.wave) { quiz(quizQ[asked]); asked++; return true; }
    return false;
  }
  function quiz(q) {
    paused = true; quizHintUsed = false;
    const box = modal(`<div class="qhead"><span class="mini">${RAO}</span><b>Design review</b><span class="pill">Right answer: +$35 budget</span></div>
      <p class="qq">${esc(q.q)}</p><div class="qo">${q.ord.map((i) => `<button class="btn ans" data-i="${i}">${esc(q.o[i])}</button>`).join('')}</div>
      <div class="opts"><button class="btn sm ghost" id="qHint">Hint: remove 2 wrong answers</button></div><p class="expl" id="qWhy" hidden></p>`, 'quiz');
    box.querySelector('#qHint').onclick = () => {
      quizHintUsed = true; hintUsed = true; sfx('hook');
      const wrong = shuffle([1, 2, 3]).slice(0, 2);
      box.querySelectorAll('.ans').forEach((b) => { if (wrong.includes(+b.dataset.i)) { b.disabled = true; b.classList.add('off'); } });
      box.querySelector('#qHint').disabled = true;
    };
    box.querySelectorAll('.ans').forEach((b) => b.onclick = () => {
      const i = +b.dataset.i, ok = i === 0;
      box.querySelectorAll('.ans').forEach((x) => { x.disabled = true; if (+x.dataset.i === 0) x.classList.add('right'); });
      if (ok) { S.cash += 35; S.quizRight++; save.stats.qr++; sfx('right'); R.float(480, 270, '+$35', '#ffd166'); }
      else { b.classList.add('wrong'); S.quizWrong++; save.stats.qw++; wrongs++; sfx('wrong'); }
      const w = box.querySelector('#qWhy'); w.hidden = false; w.innerHTML = `<b>${ok ? 'Right.' : 'Not quite.'}</b> ${esc(q.why)}`;
      box.querySelector('.opts').innerHTML = '<button class="btn" id="qGo">Back to the system</button>';
      box.querySelector('#qGo').onclick = () => { closeModal(); paused = false; hud(); snapNow(); };
    });
  }
  function snapNow() { if (!S || S.over || S.running || S.endless || curOpts.daily) return; save.snap = Object.assign(FF.snapshot(S), { asked, hintUsed }); persist(); }

  // ---------- new enemy cards ----------
  function codexCard(kind, key) {
    const x = kind === 'en' ? EN[key] : DEF[key];
    const wasPaused = paused; paused = true;
    const box = modal(`<canvas width="90" height="90" id="ccv"></canvas><h3>${esc(x.n)}</h3><p>${esc(x.d)}</p>
      ${kind === 'en' ? `<p class="dim">Best counter: <b>${esc(DEF[COUNTER[key]].n)}</b>. ${esc(realLink(key))}</p>` : `<p class="dim">Cost $${x.cost}. Level 2 and 3 serve more and reach further.${key === 'lb' ? ' Stacks with nothing else: one load balancer per component counts.' : ''}</p>`}
      <button class="btn" id="ccOk">Got it</button>`, 'card');
    const c2 = box.querySelector('#ccv').getContext('2d');
    if (kind === 'en') R.enemyIcon(c2, key, 45, 45, 22); else R.towerIcon(c2, key, 45, 45, 1, 1.6);
    box.querySelector('#ccOk').onclick = () => { closeModal(); paused = false; void wasPaused; };
  }
  function realLink(k) {
    return {
      bot: 'Real example: the 2018 GitHub memcached flood peaked at 1.35 terabits per second.',
      worm: 'Real example: retries piled onto Amazon Kinesis in 2020 and kept it down for hours.',
      ransom: 'Real example: EBS trouble in one AWS zone in 2011 spread into a regional outage.',
      phish: 'Real example: one celebrity video or ticket sale can send millions to the same few rows.',
      cred: 'Real example: the 2017 GitLab outage began with a database under heavy load.',
      stealth: 'Real example: Microsoft Teams went down in 2020 because a certificate expired.',
      supply: 'Real example: one CrowdStrike content update crashed 8.5 million Windows PCs in 2024.',
      exploit: 'Real example: Pokemon Go launch traffic was 50 times what Niantic planned for.',
    }[k];
  }

  // ---------- pause ----------
  function pauseMenu() {
    if (!S) return; paused = true; sfx('tap');
    const box = modal(`<h3>Paused</h3><p class="dim">${esc(cur.title)} · ${esc(cur.org)}</p><div class="col">
      <button class="btn" id="pRes">Resume</button><button class="btn ghost" id="pBrief">Read the design briefing again</button>
      <button class="btn ghost" id="pRetry">Restart this case</button><button class="btn ghost" id="pQuit">Leave to case list</button></div>`);
    box.querySelector('#pRes').onclick = () => { closeModal(); paused = false; };
    box.querySelector('#pBrief').onclick = () => { modal(`<h3>${esc(cur.title)}</h3>${cur.brief.map((l) => '<p>' + esc(l) + '</p>').join('')}<button class="btn" id="pBack">Back</button>`).querySelector('#pBack').onclick = () => pauseMenu(); };
    box.querySelector('#pRetry').onclick = () => { save.snap = null; startBattle(cur, curOpts); };
    box.querySelector('#pQuit').onclick = () => { snapNow(); closeModal(); S = null; showMap(); };
  }

  // ---------- results ----------
  function finish() {
    if (!S) return;
    const c = cur, win = S.win;
    const stars = win ? 1 + (S.core >= S.coreMax * 0.6 ? 1 : 0) + (S.quizWrong === 0 && !hintUsed ? 1 : 0) : 0;
    save.snap = null;
    save.stats.kills += S.kills - battleKills0; save.stats.leaks += S.leaks;
    if (S.endless) {
      const best = save.endless[c.id] || 0; save.endless[c.id] = Math.max(best, S.wave);
    } else if (win) {
      save.stats.wins++; if (S.core === S.coreMax) save.stats.perfect++; save.stats.bosses++;
      if (!hintUsed && S.L >= 3) save.stats.nohintHard = (save.stats.nohintHard || 0) + 1;
      const old = save.cases[c.id] || {}; save.cases[c.id] = { stars: Math.max(old.stars || 0, stars), best: Math.max(old.best || 0, S.core) };
      save.codex.cases[c.id] = 1;
      if (curOpts.daily) {
        const today = dayKey(0), yest = dayKey(-1);
        if (save.daily.last !== today) { save.daily.streak = save.daily.last === yest ? save.daily.streak + 1 : 1; save.daily.last = today; }
        save.daily.best = Math.max(save.daily.best, save.daily.streak); save.daily.done[today] = 1;
      }
    } else save.stats.losses++;
    persist(); checkAch(); persist();
    Sfx.stopMusic(); sfx(win || S.endless ? 'win' : 'die');
    const next = nextCase(c);
    show('result');
    const served = S.kills * REQ, errs = S.leaks * REQ, avail = served + errs ? 100 * served / (served + errs) : 100;
    const best = Object.values(S.towers).sort((a, b) => b.kills - a.kills)[0];
    const lead = (c.brief || [])[0] || '';
    $('#resHead').innerHTML = S.endless ? `<h2>Endless: ${S.wave} waves held</h2><p class="meta">Best on this case: ${save.endless[c.id]}</p>`
      : win ? `<h2 class="ok">System stayed up</h2><div class="stars">${[0, 1, 2].map((i) => `<span class="${i < stars ? 'on' : ''}" style="animation-delay:${0.25 * i}s">★</span>`).join('')}</div>
        <p class="dim">★ system stayed up · ★ 60% or more of the error budget left · ★ every review answer right and no hints</p>`
        : `<h2 class="bad">Outage: ${esc(coreLabel(c))} went down</h2><p class="meta">Reached wave ${S.wave + 1} of ${S.nWaves}. ${esc(lossTip())}</p>`;
    const met = `<div class="mets"><div><b>${fmt(served)}</b><small>requests served</small></div><div><b class="${errs ? 'bad' : 'ok'}">${fmt(errs)}</b><small>failed requests</small></div><div><b class="${avail < 99 ? 'bad' : 'ok'}">${avail.toFixed(2)}%</b><small>availability</small></div><div><b>${S.core}/${S.coreMax}</b><small>error budget left</small></div></div>`;
    $('#resStory').innerHTML = `<h3 class="pmh">Postmortem: ${esc(c.title)}</h3><p class="dim">${esc(c.org)} · ${esc(c.year)} · ${esc(c.attack)}</p>
      <h4>Impact in your run</h4>${met}
      <h4>What happened in real life</h4>${c.brief.map((l) => '<p>' + esc(l) + '</p>').join('')}
      <h4>Root cause</h4><p>${esc(c.attack)}. ${esc(lead.split('. ')[0])}.</p>
      <h4>What went well</h4><ul>${best ? `<li>Your ${esc(DEF[best.type].n.toLowerCase())} served ${fmt(best.kills * REQ)} requests, the most of any part.</li>` : ''}<li>Design review: ${S.quizRight} of ${S.quizRight + S.quizWrong} right.</li>${S.leaks === 0 ? '<li>Not a single failed request.</li>' : ''}</ul>
      <h4>Action items</h4><ul class="todo">${(c.lessons || []).map((l) => '<li>' + esc(l) + '</li>').join('')}</ul>`;
    $('#resBtns').innerHTML = (win && next && !S.endless && !curOpts.daily ? `<button class="btn big" id="rNext">Next case: ${esc(next.title)}</button>` : '') +
      `<button class="btn" id="rRetry">${win ? 'Play again' : 'Try again'}</button><button class="btn ghost" data-go="map">Case list</button>`;
    const rn = $('#rNext'); if (rn) rn.onclick = () => showBrief(next, {});
    $('#rRetry').onclick = () => startBattle(c, curOpts);
    S = null;
  }
  function lossTip() {
    const t = S.main; const c = COUNTER[t];
    return c && c !== 'firewall' ? `Tip: for ${EN[t].n.toLowerCase()} traffic, build ${DEF[c].n.toLowerCase()} close to the cable. The hint button shows where.` : 'Tip: upgrade your busiest app servers, put a load balancer among them, and build near bends.';
  }
  function nextCase(c) {
    const i = CASES.indexOf(c);
    for (let k = i + 1; k < CASES.length; k++) if (tierOpen(CASES[k].tier)) return CASES[k];
    return null;
  }

  // ---------- daily challenge and endless ----------
  function dayKey(off) { const d = new Date(Date.now() + off * 86400000); return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate(); }
  const twistName = (t) => ({ budget: 'one third less budget to start', fast: 'traffic moves faster' }[t] || t);
  function daily() {
    const key = dayKey(0), r = FF.rng('daily' + key);
    const pool = CASES.filter((c) => c.tier !== 'Training' && tierOpen(c.tier));
    const c = pool[Math.floor(r() * pool.length)], twist = r() < 0.5 ? 'budget' : 'fast';
    const done = save.daily.done[key];
    const box = modal(`<h3>Daily challenge</h3><p>${esc(c.title)} · ${esc(c.org)} ${esc(c.year)}</p><p class="dim">Today's twist: ${esc(twistName(twist))}.</p>
      <p>Streak: <b>${save.daily.streak}</b> day${save.daily.streak === 1 ? '' : 's'} · best ${save.daily.best}</p>${done ? '<p class="gold">Done for today. You can still play it again.</p>' : ''}
      <div class="col"><button class="btn big" id="dGo">Play</button><button class="btn ghost" id="dNo">Back</button></div>`);
    box.querySelector('#dGo').onclick = () => { closeModal(); showBrief(c, { daily: true, twist, mapSeed: 'd' + key }); };
    box.querySelector('#dNo').onclick = closeModal;
  }
  function endless() {
    const won = CASES.filter((c) => save.cases[c.id] && save.cases[c.id].stars && c.id !== 'train');
    if (!won.length) { toast('Win a real case first to open endless mode'); return; }
    const box = modal(`<h3>Endless mode</h3><p class="dim">Pick a case you have won. Traffic never stops and keeps growing.</p><div class="elist">${won.map((c) => `<button class="btn sm" data-e="${c.id}">${esc(c.title)} <small>best ${save.endless[c.id] || 0}</small></button>`).join('')}</div><button class="btn ghost" id="eNo">Back</button>`);
    box.querySelectorAll('[data-e]').forEach((b) => b.onclick = () => { closeModal(); showBrief(byId[b.dataset.e], { endless: true }); });
    box.querySelector('#eNo').onclick = closeModal;
  }

  // ---------- codex, achievements, stats, settings ----------
  function showCodex() {
    show('codex');
    const en = Object.keys(EN).map((k) => { const seen = save.codex.en[k]; return `<button class="card" ${seen ? `data-codex-en="${k}"` : 'disabled'}><canvas width="44" height="44" data-en="${seen ? k : ''}"></canvas><span class="ct"><b>${seen ? esc(EN[k].n) : '???'}</b><small>${seen ? esc(EN[k].d) : 'Not met yet'}</small></span></button>`; }).join('');
    const df = DEF_ORDER.map((k) => `<button class="card" data-codex-def="${k}"><canvas width="44" height="44" data-def="${k}"></canvas><span class="ct"><b>${esc(DEF[k].n)}</b><small>$${DEF[k].cost} · ${esc(DEF[k].d)}</small></span></button>`).join('');
    const read = CASES.filter((c) => save.codex.cases[c.id] === 1);
    const cs = read.map((c) => `<button class="card" data-story="${c.id}"><span class="ct"><b>${esc(c.title)}</b><small>${esc(c.org)} · ${esc(c.year)}</small></span></button>`).join('') || '<p class="dim">Win a case to unlock its postmortem here.</p>';
    $('#codexBody').innerHTML = `<h4>Traffic and failures</h4><div class="grid">${en}</div><h4>Components</h4><div class="grid">${df}</div><h4>Postmortems (${read.length}/${CASES.length})</h4><div class="grid">${cs}</div>`;
    $$('#codexBody canvas[data-en]').forEach((cv) => { if (cv.dataset.en) R.enemyIcon(cv.getContext('2d'), cv.dataset.en, 22, 22, 12); });
    $$('#codexBody canvas[data-def]').forEach((cv) => R.towerIcon(cv.getContext('2d'), cv.dataset.def, 22, 22, 0, 0.9));
  }
  $('#codexBody').addEventListener('click', (e) => {
    const en = e.target.closest('[data-codex-en]'), df = e.target.closest('[data-codex-def]'), st = e.target.closest('[data-story]');
    if (en) codexCard('en', en.dataset.codexEn); else if (df) codexCard('def', df.dataset.codexDef);
    else if (st) { const c = byId[st.dataset.story]; modal(`<h3>${esc(c.title)}</h3><p class="dim">${esc(c.org)} · ${esc(c.year)} · ${esc(c.attack)}</p>${c.brief.map((l) => '<p>' + esc(l) + '</p>').join('')}<h4>Lessons</h4><ul>${(c.lessons || []).map((l) => '<li>' + esc(l) + '</li>').join('')}</ul><button class="btn" id="sOk">Close</button>`).querySelector('#sOk').onclick = closeModal; }
  });
  function showAch() {
    show('ach');
    $('#achBody').innerHTML = `<p class="dim">${Object.keys(save.ach).length} of ${ACH.length} unlocked</p><div class="grid">` + ACH.map(([id, n, d]) => `<div class="card ${save.ach[id] ? '' : 'dim'}"><span class="medal">${save.ach[id] ? '🏅' : '🔒'}</span><span class="ct"><b>${esc(n)}</b><small>${esc(d)}</small></span></div>`).join('') + '</div>';
  }
  function showStats() {
    show('stats'); const s = save.stats;
    const rows = [['Cases won', s.wins], ['Battles lost', s.losses], ['Stars', totalStars() + ' of ' + CASES.length * 3], ['Requests served', fmt(s.kills * REQ)], ['Failed requests', fmt(s.leaks * REQ)], ['Components built', s.built], ['Design review answers right', s.qr + ' of ' + (s.qr + s.qw)], ['Hints used', s.hints], ['Daily streak', save.daily.streak + ' (best ' + save.daily.best + ')'], ['Best endless run', Math.max(0, ...Object.values(save.endless)) + ' waves']];
    $('#statsBody').innerHTML = '<table>' + rows.map(([a, b]) => `<tr><td>${esc(a)}</td><td><b>${esc(b)}</b></td></tr>`).join('') + '</table>';
  }
  function showSettings() {
    show('settings'); const s = save.settings;
    const tog = (k, n, d) => `<label class="row"><span><b>${n}</b>${d ? `<small>${d}</small>` : ''}</span><input type="checkbox" data-k="${k}" ${s[k] ? 'checked' : ''}></label>`;
    $('#setBody').innerHTML = tog('sfx', 'Sound effects') + tog('music', 'Music') + tog('vibrate', 'Vibrate when requests fail') + tog('reduceMotion', 'Reduce motion', 'Less shaking, fewer particles, instant text') +
      tog('cb', 'Colour-blind palette', 'Attackers use colours that are easier to tell apart') + tog('left', 'Left-handed layout', 'Moves the component bar to the left') + tog('crt', 'Retro screen', 'Scanlines and a soft glow, like an old ops monitor') +
      tog('openAll', 'Open all cases', 'Skip the 5-wins rule between tiers') +
      `<label class="row"><span><b>Text size</b></span><select data-k="text"><option value="0.9">Small</option><option value="1">Normal</option><option value="1.15">Large</option><option value="1.3">Extra large</option></select></label>
       <label class="row"><span><b>Effects</b><small>Glow, trails and particles</small></span><select data-k="fx"><option value="0">Low</option><option value="1">Medium</option><option value="2">High</option></select></label>
       <label class="row"><span><b>Starting game speed</b></span><select data-k="speed"><option value="1">1×</option><option value="2">2×</option><option value="3">3×</option></select></label>
       <button class="btn ghost danger" id="bReset">Reset all progress</button><p class="dim">Scale Frontier 1.0 · All cases are real, public outages and scaling stories. Northwind Cloud and its people are fictional.</p>`;
    $('#setBody select[data-k="text"]').value = String(s.text); $('#setBody select[data-k="speed"]').value = String(s.speed); $('#setBody select[data-k="fx"]').value = String(s.fx);
  }
  $('#setBody').addEventListener('change', (e) => {
    const k = e.target.dataset.k; if (!k) return;
    save.settings[k] = e.target.type === 'checkbox' ? e.target.checked : +e.target.value;
    applySettings(); persist(); sfx('tap');
  });
  $('#setBody').addEventListener('click', (e) => {
    if (e.target.id !== 'bReset') return;
    const box = modal('<h3>Reset all progress?</h3><p>Stars, achievements, streaks and stats will be erased. Settings stay.</p><div class="col"><button class="btn danger" id="rsYes">Erase progress</button><button class="btn ghost" id="rsNo">Keep it</button></div>');
    box.querySelector('#rsYes').onclick = () => { const st = save.settings; save = null; try { localStorage.removeItem(KEY); } catch (er) { /* ignore */ } if (window.AndroidSave) try { window.AndroidSave.save(''); } catch (er) { /* ignore */ } load(); save.settings = st; persist(); closeModal(); toast('Progress erased'); };
    box.querySelector('#rsNo').onclick = closeModal;
  });

  // ---------- title buttons ----------
  $('#bPlay').onclick = () => { sfx('tap'); Sfx.unlock && Sfx.unlock(); if (!save.cases.train) showBrief(byId.train, {}); else { mapTier = TIERS.slice().reverse().find((t) => tierOpen(t) && doneIn(t) < tierCases(t).length) || 'Easy'; showMap(); } };
  $('#bResume').onclick = () => { sfx('tap'); const z = save.snap; cur = byId[z.caseId]; curOpts = { twist: z.twist }; startBattle(cur, curOpts, z); };
  $('#bDaily').onclick = () => { sfx('tap'); daily(); };
  $('#bEndless').onclick = () => { sfx('tap'); endless(); };

  // ---------- title background: live architecture diagram with flowing requests ----------
  const TF = { nodes: [], links: [], pk: [], t: 0 };
  (function buildTitle() {
    const N = [['Users', 0.07, 0.5], ['CDN', 0.22, 0.28], ['Load balancer', 0.3, 0.6], ['App', 0.5, 0.3], ['App', 0.52, 0.55], ['App', 0.5, 0.8], ['Cache', 0.72, 0.25], ['Queue', 0.7, 0.75], ['Database', 0.9, 0.42], ['Replica', 0.9, 0.7]];
    TF.nodes = N.map(([n, x, y]) => ({ n, x, y, glow: 0 }));
    TF.links = [[0, 1], [0, 2], [1, 3], [2, 3], [2, 4], [2, 5], [3, 6], [4, 6], [4, 8], [5, 7], [7, 8], [6, 8], [8, 9], [5, 9]];
  })();
  function titleFx(dt) {
    const cv = $('#titleFx'); if (!cv || mode !== 'title') return;
    const w = cv.clientWidth, h = cv.clientHeight, d = Math.min(2, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * d)) { cv.width = Math.round(w * d); cv.height = Math.round(h * d); }
    const c = cv.getContext('2d'); c.setTransform(d, 0, 0, d, 0, 0); c.clearRect(0, 0, w, h);
    TF.t += dt; const rm = save.settings.reduceMotion;
    const P = (i) => [TF.nodes[i].x * w, TF.nodes[i].y * h];
    c.lineWidth = 1.5;
    for (const [a, b] of TF.links) { const [x1, y1] = P(a), [x2, y2] = P(b); c.strokeStyle = 'rgba(120,150,255,.18)'; c.setLineDash([6, 6]); c.lineDashOffset = -TF.t * 20; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); }
    c.setLineDash([]);
    if (!rm && Math.random() < dt * (9 + 6 * Math.sin(TF.t * 0.5))) { const L = TF.links[Math.floor(Math.random() * TF.links.length)]; TF.pk.push({ L, p: 0, sp: 0.4 + Math.random() * 0.6, bad: Math.random() < 0.06 }); }
    for (const k of TF.pk) {
      k.p += k.sp * dt; const [x1, y1] = P(k.L[0]), [x2, y2] = P(k.L[1]); const x = x1 + (x2 - x1) * k.p, y = y1 + (y2 - y1) * k.p;
      c.fillStyle = k.bad ? '#ff4d6d' : '#a5c4ff'; c.shadowColor = c.fillStyle; c.shadowBlur = 10; c.beginPath(); c.arc(x, y, k.bad ? 4 : 2.6, 0, 7); c.fill(); c.shadowBlur = 0;
      if (k.p >= 1) TF.nodes[k.L[1]].glow = k.bad ? -1 : 1;
    }
    TF.pk = TF.pk.filter((k) => k.p < 1);
    c.font = '600 11px system-ui'; c.textAlign = 'center';
    for (const n of TF.nodes) {
      const x = n.x * w, y = n.y * h, g = n.glow; n.glow *= Math.pow(0.05, dt);
      c.fillStyle = 'rgba(16,26,56,.9)'; c.strokeStyle = g < -0.1 ? 'rgba(255,77,109,' + (0.4 - g * 0.6) + ')' : 'rgba(165,196,255,' + (0.3 + g * 0.6) + ')'; c.lineWidth = 2;
      c.beginPath(); c.roundRect ? c.roundRect(x - 34, y - 13, 68, 26, 8) : c.rect(x - 34, y - 13, 68, 26); c.fill(); c.stroke();
      c.fillStyle = 'rgba(200,215,255,.7)'; c.fillText(n.n, x, y + 4);
    }
  }

  // ---------- loop ----------
  let last = performance.now(), hudT = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (mode === 'title') titleFx(dt);
    if (mode === 'battle' && S) {
      if (!paused) {
        if (!S.running) idle += dt;
        const steps = Math.round(dt / FF.DT * speed) || 1;
        for (let i = 0; i < steps && !S.over; i++) FF.step(S);
        const evs = S.events.splice(0);
        R.events(S, evs, sfx);
        for (const e of evs) {
          if (e.k === 'newEnemy' && !save.codex.en[e.type]) { save.codex.en[e.type] = 1; setTimeout(() => codexCard('en', e.type), 50); }
          if (e.k === 'boss') rao(`Peak load incoming: ${EN[e.type] ? EN[e.type].n.toLowerCase() : 'big wave'}. Hold the SLO.`);
          if (e.k === 'freeze') rao('A cascading failure knocked a component offline. Tap it to bring it back.', 3500);
          if (e.k === 'shot' && e.type === 'free') save.stats.freed++;
          if (e.k === 'cleared') {
            sfx('gate'); R.float(480, 120, 'Wave served +$' + e.bonus, '#5ef0d2');
            if (!S.over) { setTimeout(() => { if (S && !S.over && !maybeQuiz()) { snapNow(); advisor(); } }, 600); }
          }
          if (e.k === 'win' || e.k === 'lose') { const s0 = S; setTimeout(() => { if (S && S === s0) finish(); }, 1300); }
        }
      }
      R.draw(S, ui, paused ? 0 : dt);
      hudT += dt; if (hudT > 0.12) { hudT = 0; hud(); }
    }
    requestAnimationFrame(frame);
  }

  // smart advisor: after a clean wave, look at the next one and say what matters, unless the player already set it up
  function advisor() {
    if (!S || S.over || S.running || S.endless) return;
    const a = FF.advise(S);
    if (!a || a.act === 'wave' || (a.act === 'build' && !a.for && S.L >= 2)) { if (S.hitsThisWave === 0 && Math.random() < 0.35) rao(['Clean wave. Nice work.', 'Error budget untouched. Keep it boring.', 'Graphs are flat. That is the dream.'][Math.floor(Math.random() * 3)], 2600); return; }
    rao(hintText(a, 0) + ' Tap 💡 if you want more.', 5200);
  }

  // ---------- Android hooks ----------
  window.__onPause = () => { if (mode === 'battle' && S && !S.over) { paused = true; snapNow(); if (!$('#modal.on')) pauseMenu(); } persist(); Sfx.stopMusic(); };
  window.__onResume = () => { if (save.settings.music) Sfx.music(mode === 'battle' ? 2 : mode === 'brief' ? 1 : 0); };
  window.__onBack = () => {
    if ($('#modal.on')) { if (mode === 'battle' && !S) closeModal(); else if ($('#ccOk')) $('#ccOk').click(); else if ($('#pRes')) $('#pRes').click(); return true; }
    if (mode === 'battle') { pauseMenu(); return true; }
    if (mode === 'title') return false;
    if (mode === 'brief' || mode === 'result') { showMap(); return true; }
    showTitle(); return true;
  };
  window.addEventListener('resize', () => R.resize());

  // test hooks
  window.__sf = window.__ff = { get S() { return S; }, get save() { return save; }, startBattle: (id, o) => { cur = byId[id]; curOpts = o || {}; startBattle(cur, curOpts); }, finish, showBrief: (id) => showBrief(byId[id], {}), CASES, ACH, get mode() { return mode; }, set speed(v) { speed = v; }, quizOpen: () => !!$('.modal.quiz.on') };

  load(); applySettings(); R.init($('#cv')); showTitle(); requestAnimationFrame(frame);
})();
