// Scale Frontier: battle engine. Pure logic, no drawing, so the same code runs in the game and in the node test bot.
// World is 960 x 540 (16 x 9 cells of 60 px). Real outages become waves of requests that travel cables to your service.
(function (root) {
  'use strict';
  const W = 960, H = 540, CELL = 60, COLS = 16, ROWS = 9, DT = 1 / 30;

  function rng(seed) {
    let h = 2166136261;
    for (const ch of String(seed)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); }
    return () => { h += 0x6D2B79F5; let t = h; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  const ri = (r, a, b) => a + Math.floor(r() * (b - a + 1));
  const pick = (r, a) => a[Math.floor(r() * a.length)];

  // ---------- defences ----------
  const DEF = {
    firewall: { n: 'App server', cost: 50, range: 105, col: '#2fb8a3', d: 'Your workhorse. Serves any request it can see. Cannot see hot reads until a Cache is nearby, or silent failures until Monitoring finds them.' },
    limiter: { n: 'Rate limiter', cost: 40, range: 90, col: '#8ecae6', d: 'Slows all traffic in range so others have time to serve it. At level 3 it drops abusive bot traffic outright.' },
    email: { n: 'Cache', cost: 60, range: 100, col: '#f4a261', d: 'Serves hot reads from memory, slows them, and makes them visible to every other part.' },
    patch: { n: 'Circuit breaker', cost: 70, range: 95, col: '#9b5de5', d: 'Stops retry storms from multiplying and fails fast on traffic spikes. Hits both hard.' },
    mfa: { n: 'Read replica', cost: 80, range: 88, col: '#ffd166', d: 'A database copy built for heavy queries. Shreds them; other parts only do half work on them.' },
    sentinel: { n: 'Monitoring', cost: 90, range: 125, col: '#e76f51', d: 'Tracing and alerts reveal silent failures and catch bad deploys deep inside your system.' },
    honeypot: { n: 'Message queue', cost: 60, range: 92, col: '#c9a227', d: 'Buffers one request off the path for a few seconds, smoothing bursts so others can keep up.' },
    vault: { n: 'Failover region', cost: 100, range: 180, col: '#5fd08a', d: 'Brings knocked-out parts back online and refills error budget after a cascading outage hits.' },
    lb: { n: 'Load balancer', cost: 70, range: 115, col: '#4cc9f0', d: 'Spreads work across the parts around it: everything in range serves 30% more, up to 60% at level 3.' },
    wall: { n: 'Traffic switch', cost: 80, range: 0, col: '#adb5bd', d: 'Closes one entry route at DNS, so all traffic goes through your best-built path.' },
  };
  const DEF_ORDER = ['firewall', 'limiter', 'email', 'patch', 'mfa', 'sentinel', 'honeypot', 'vault', 'lb', 'wall'];

  // ---------- traffic (based on how each kind of real load or failure behaves) ----------
  const EN = {
    bot: { n: 'Bot flood', hp: 3, sp: 62, cash: 2, dmg: 1, r: 9, d: 'Scrapers, bots or a DDoS. Tiny alone, dangerous in huge swarms. A Rate limiter tames them.' },
    worm: { n: 'Retry storm', hp: 8, sp: 46, cash: 4, dmg: 2, r: 11, d: 'Failed calls that retry. Splits in two halfway along unless a Circuit breaker stops it first.' },
    ransom: { n: 'Cascading outage', hp: 24, sp: 28, cash: 10, dmg: 4, r: 15, d: 'A failing zone. Slow and tough, it knocks parts offline as it passes until a Failover region restores them.' },
    phish: { n: 'Hot read', hp: 7, sp: 52, cash: 4, dmg: 2, r: 10, d: 'Everyone reading the same data. App servers ignore it until a Cache is in range to serve it.' },
    cred: { n: 'Heavy query', hp: 14, sp: 42, cash: 5, dmg: 3, r: 11, d: 'An expensive database query. Most parts only do half work on it; a Read replica is built for it.' },
    stealth: { n: 'Silent failure', hp: 10, sp: 40, cash: 6, dmg: 3, r: 11, d: 'A memory leak, expired certificate or bad health check nobody sees. Only Monitoring reveals it.' },
    supply: { n: 'Bad deploy', hp: 13, sp: 40, cash: 6, dmg: 3, r: 12, d: 'A broken release or config push. It appears deep inside your system, past your front line.' },
    exploit: { n: 'Traffic spike', hp: 6, sp: 76, cash: 3, dmg: 2, r: 9, d: 'A fast surge of ordinary requests. App servers handle it.' },
  };
  const TNAME = { spike: 'exploit', flood: 'bot', retry: 'worm', hotread: 'phish', heavy: 'cred', silent: 'stealth', deploy: 'supply', cascade: 'ransom' };
  const COUNTER = { bot: 'limiter', worm: 'patch', ransom: 'vault', phish: 'email', cred: 'mfa', stealth: 'sentinel', supply: 'sentinel', exploit: 'firewall' };

  // ---------- turning a real case into a battle ----------
  const TIERS = ['Training', 'Easy', 'Medium', 'Advanced', 'Expert'];
  const RULES = [
    [/ransom|wiper|locker|shamoon|extortion|data leak and extortion/i, 'ransom'],
    [/botnet|ddos|amplification/i, 'bot'],
    [/worm|macro virus/i, 'worm'],
    [/supply chain|package|update|ci script|backdoored|third-party|vendor|signed|open source|support access|surveillance vendor/i, 'supply'],
    [/phish|social engineering|sim swap|invoice|meeting hijack|fake app|help desk|spear|mfa fatigue|bribe|chat compromise/i, 'phish'],
    [/password|credential|token|session|keys|account|stuffing|spraying|forged auth|validator/i, 'cred'],
    [/espionage|zero-day|spyware|long-hidden|targeted|telecom|intrusion|rootkit|zero-click|government|sabotage|side-channel|grid|safety system|certificate|admin network|hacking tools|heist|swift|atm|false flag/i, 'stealth'],
    [/exploit|injection|vulnerab|exposed|misconfig|unprotected|bug|api|access control|ssrf|remote code|skimming|leak|bridge|reentrancy|memory|server|database|wireless|vehicle|medical|legacy|wallet|faulty|outage|exchange|takedown|recovery|basics/i, 'exploit'],
  ];
  function classify(c) {
    if (c.t && c.t.length) return c.t.map((x) => TNAME[x] || 'exploit');
    const s = c.attack + ' ' + c.title;
    const hits = [];
    for (const [re, t] of RULES) if (re.test(s) && !hits.includes(t)) hits.push(t);
    if (!hits.length) hits.push('exploit');
    return hits;
  }
  const TIER_POOL = [['exploit'], ['exploit', 'bot', 'phish'], ['exploit', 'bot', 'phish', 'worm', 'cred'], ['phish', 'worm', 'cred', 'stealth', 'supply', 'exploit'], ['phish', 'worm', 'cred', 'stealth', 'supply', 'ransom', 'exploit', 'bot']];
  const WAVES_N = [3, 5, 8, 9, 10];
  const HP_K = [0.8, 1.0, 1.15, 1.32, 1.5];
  const START_CASH = [130, 170, 220, 240, 280];
  const UNLOCK = [['firewall'], ['firewall', 'limiter', 'email', 'honeypot'], ['firewall', 'limiter', 'email', 'patch', 'mfa', 'honeypot', 'lb'],
    ['firewall', 'limiter', 'email', 'patch', 'mfa', 'honeypot', 'sentinel', 'vault', 'lb', 'wall'], DEF_ORDER.slice()];

  function tierIndex(c) { return Math.max(0, TIERS.indexOf(c.tier)); }

  // A network map: 1 to 3 paths from entrances on the edges to the core on the right.
  function genMap(seed, nPaths) {
    const r = rng('map:' + seed);
    const cy = ri(r, 2, 6);
    const paths = [];
    const starts = [{ side: 'left', y: ri(r, 1, 7) }];
    if (nPaths >= 2) starts.push(r() < 0.5 ? { side: 'top', x: ri(r, 3, 7) } : { side: 'bottom', x: ri(r, 3, 7) });
    if (nPaths >= 3) starts.push({ side: starts[1].side === 'top' ? 'bottom' : 'top', x: ri(r, 4, 8) });
    for (const st of starts) {
      const pts = [];
      let x, y;
      if (st.side === 'left') { x = 0; y = st.y; pts.push([-1, y], [0, y]); }
      else {
        x = st.x; const y0 = st.side === 'top' ? -1 : ROWS; y = st.side === 'top' ? ri(r, 2, 4) : ri(r, 4, 6);
        pts.push([x, y0], [x, y]);
      }
      let guard = 0;
      while (x < 11 && guard++ < 20) {
        x = Math.min(x + ri(r, 2, 4), 12); pts.push([x, y]);
        if (x >= 12) break;
        let ny; do { ny = ri(r, 1, 7); } while (Math.abs(ny - y) < 2);
        y = ny; pts.push([x, y]);
      }
      if (x < 14) { pts.push([14, y]); }
      if (y !== cy) pts.push([14, cy]);
      pts.push([15, cy]);
      // to pixels (cell centres), dropping repeats
      const px = [];
      for (const [gx, gy] of pts) { const p = [gx * CELL + CELL / 2, gy * CELL + CELL / 2]; const l = px[px.length - 1]; if (!l || l[0] !== p[0] || l[1] !== p[1]) px.push(p); }
      paths.push(makePath(px));
    }
    // cells used by paths
    const used = new Set();
    for (const p of paths) for (let d = 0; d <= p.len; d += 10) { const [x, y] = p.at(d); const gx = Math.floor(x / CELL), gy = Math.floor(y / CELL); if (gx >= 0 && gy >= 0 && gx < COLS && gy < ROWS) used.add(gx + ',' + gy); }
    used.add('15,' + cy); used.add('14,' + cy);
    // slots: free cells next to a path, scored by how much path they cover
    const cand = [];
    for (let gx = 0; gx < COLS; gx++) for (let gy = 0; gy < ROWS; gy++) {
      if (used.has(gx + ',' + gy)) continue;
      let near = false;
      for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) if (used.has((gx + dx) + ',' + (gy + dy))) near = true;
      if (!near) continue;
      const x = gx * CELL + CELL / 2, y = gy * CELL + CELL / 2;
      let cover = 0;
      for (const p of paths) for (let d = 0; d <= p.len; d += 20) { const q = p.at(d); if (Math.hypot(q[0] - x, q[1] - y) < 105) cover++; }
      cand.push({ gx, gy, x, y, cover: cover + r() * 2 });
    }
    cand.sort((a, b) => b.cover - a.cover);
    const want = 12 + nPaths * 3, slots = [];
    for (const c of cand) {
      if (slots.length >= want) break;
      if (slots.some((s) => Math.max(Math.abs(s.gx - c.gx), Math.abs(s.gy - c.gy)) < 2)) continue;
      slots.push(c);
    }
    // top up with the rest if spacing left too few
    for (const c of cand) { if (slots.length >= want) break; if (!slots.includes(c) && !slots.some((s) => s.gx === c.gx && s.gy === c.gy) && !slots.some((s) => Math.abs(s.gx - c.gx) + Math.abs(s.gy - c.gy) < 2)) slots.push(c); }
    slots.forEach((s, i) => { s.i = i; s.cover = Math.round(s.cover); });
    return { paths, slots, core: { x: 15 * CELL + CELL / 2, y: cy * CELL + CELL / 2 }, cy };
  }
  function makePath(pts) {
    const segs = []; let len = 0;
    for (let i = 0; i < pts.length - 1; i++) { const [x1, y1] = pts[i], [x2, y2] = pts[i + 1], l = Math.hypot(x2 - x1, y2 - y1); segs.push({ x1, y1, x2, y2, l, s: len }); len += l; }
    const at = (d) => {
      if (d <= 0) return [segs[0].x1, segs[0].y1];
      for (const s of segs) if (d <= s.s + s.l) { const f = (d - s.s) / s.l; return [s.x1 + (s.x2 - s.x1) * f, s.y1 + (s.y2 - s.y1) * f]; }
      const s = segs[segs.length - 1]; return [s.x2, s.y2];
    };
    return { pts, segs, len, at };
  }

  // Waves for a case: its main threat in most waves, a second threat mixed in, and the signature attack as a boss.
  function genWaves(c, L, types, r, endless) {
    const n = endless ? 999 : WAVES_N[L];
    const main = types[0];
    const pool = TIER_POOL[L].filter((t) => t !== main);
    const second = types[1] || pick(r, pool);
    const third = L >= 3 ? (types[2] || pick(r, pool.filter((t) => t !== second))) : null;
    const waves = [];
    const mk = (w) => {
      const k = HP_K[L] * (1 + 0.11 * w);
      const list = [];
      let mix;
      if (L === 0) mix = ['exploit'];
      else if (w === 0) mix = [L >= 2 ? second : (main === 'ransom' || main === 'stealth' || main === 'supply' ? 'exploit' : main)];
      else if (w % 3 === 1) mix = [main, second];
      else if (w % 3 === 2) mix = third ? [second, third] : [second, main];
      else mix = third && L >= 4 ? [main, second, third] : [main];
      let t = 0;
      for (const ty of mix) {
        let cnt = Math.round((4 + w * 1.3 + L * 0.9) / mix.length * (ty === 'bot' ? 3 : ty === 'ransom' ? 0.3 : ty === 'exploit' ? 1.4 : ty === 'stealth' || ty === 'supply' ? 0.8 : 1));
        cnt = Math.max(1, cnt);
        const gap = ty === 'bot' ? 0.32 : ty === 'exploit' ? 0.6 : ty === 'ransom' ? 2.4 : 0.95 - L * 0.06;
        for (let i = 0; i < cnt; i++) { list.push({ t, type: ty, k }); t += gap; }
        t += 1.2;
      }
      list.sort((a, b) => a.t - b.t);
      return list;
    };
    for (let w = 0; w < Math.min(n, endless ? 1 : n); w++) {
      const list = mk(w);
      if (!endless && w === n - 1) {
        const bt = main;
        list.unshift({ t: 0, type: bt, k: HP_K[L] * (1 + 0.11 * w), boss: true });
        list.forEach((e, i) => { if (i) e.t += 2.5; });
      }
      waves.push(list);
    }
    return { waves, main, second, third, mk };
  }

  function prepCase(c, opts = {}) {
    const L = tierIndex(c);
    const types = classify(c);
    const r = rng('waves:' + c.id + (opts.twist || ''));
    const nPaths = L <= 1 ? 1 : L === 4 ? (rng('p' + c.id)() < 0.3 ? 3 : 2) : 2;
    const map = genMap(c.id + (opts.mapSeed || ''), nPaths);
    const g = genWaves(c, L, types, r, opts.endless);
    const unlocked = new Set(UNLOCK[L]);
    for (const t of [g.main, g.second, g.third]) if (t && COUNTER[t]) unlocked.add(COUNTER[t]);
    if (L >= 2 || nPaths > 1) unlocked.add('wall');
    if (nPaths === 1) unlocked.delete('wall');
    return { L, map, waves: g.waves, main: g.main, second: g.second, third: g.third, mk: g.mk, unlocked: DEF_ORDER.filter((d) => unlocked.has(d)) };
  }

  // ---------- the simulation ----------
  function newBattle(c, opts = {}) {
    const P = prepCase(c, opts);
    let cash = START_CASH[P.L];
    if (opts.twist === 'budget') cash = Math.round(cash * 0.65);
    const S = {
      caseId: c.id, L: P.L, map: P.map, waves: P.waves, mk: P.mk, endless: !!opts.endless, twist: opts.twist || null,
      main: P.main, second: P.second, third: P.third, unlocked: P.unlocked,
      cash, core: 20, coreMax: 20, wave: 0, nWaves: opts.endless ? Infinity : P.waves.length,
      running: false, over: false, win: false, t: 0, wt: 0, queue: [], enemies: [], towers: {}, walls: [],
      kills: 0, leaks: 0, hitsThisWave: 0, seen: {}, events: [], uid: 1, built: 0, spent: 0, quizRight: 0, quizWrong: 0, boss: null,
    };
    return S;
  }
  function openPaths(S) { const o = S.map.paths.map((p, i) => i).filter((i) => !S.walls.includes(i)); return o.length ? o : [0]; }
  function towerStat(t) {
    const lv = t.lv, k = [1, 1.75, 2.7][lv - 1], worn = t.worn ? 0.6 : 1;
    const base = DEF[t.type];
    return { range: base.range + (lv - 1) * 12, k: k * worn };
  }
  function canBuild(S, slot, type) {
    if (S.over) return 'over';
    if (!S.unlocked.includes(type) || type === 'wall') return 'locked';
    if (S.towers[slot]) return 'taken';
    if (S.cash < DEF[type].cost) return 'cash';
    return null;
  }
  function build(S, slot, type) {
    const e = canBuild(S, slot, type); if (e) return e;
    S.cash -= DEF[type].cost; S.spent += DEF[type].cost; S.built++;
    S.towers[slot] = { type, lv: 1, cd: 0, ang: 0, fire: 0, frozen: 0, worn: false, age: 0, invested: DEF[type].cost, kills: 0 };
    S.events.push({ k: 'build', slot, type });
    return null;
  }
  const upCost = (t) => Math.round(DEF[t.type].cost * 0.8 * t.lv);
  function upgrade(S, slot) {
    const t = S.towers[slot]; if (!t) return 'none'; if (t.lv >= 3) return 'max';
    const c = upCost(t); if (S.cash < c) return 'cash';
    S.cash -= c; S.spent += c; t.invested += c; t.lv++; S.events.push({ k: 'upgrade', slot }); return null;
  }
  function sell(S, slot) { const t = S.towers[slot]; if (!t) return 'none'; S.cash += Math.round(t.invested * 0.6); delete S.towers[slot]; S.events.push({ k: 'sell', slot }); return null; }
  function restore(S, slot) { const t = S.towers[slot]; if (!t || !t.frozen) return 'none'; t.frozen = 0; S.events.push({ k: 'restore', slot }); return null; }
  function repair(S, slot) { const t = S.towers[slot]; if (!t || !t.worn) return 'none'; if (S.cash < 12) return 'cash'; S.cash -= 12; t.worn = false; t.age = 0; S.events.push({ k: 'repair', slot }); return null; }
  function addWall(S, pi) {
    if (!S.unlocked.includes('wall')) return 'locked';
    if (S.walls.includes(pi)) return 'taken';
    if (openPaths(S).length <= 1) return 'last';
    if (S.cash < DEF.wall.cost) return 'cash';
    S.cash -= DEF.wall.cost; S.spent += DEF.wall.cost; S.walls.push(pi); S.events.push({ k: 'wall', pi }); return null;
  }
  function startWave(S) {
    if (S.running || S.over || S.wave >= S.nWaves) return 'no';
    if (S.endless && !S.waves[S.wave]) S.waves[S.wave] = S.mk(S.wave);
    const sp = S.twist === 'fast' ? 0.75 : 1;
    S.queue = S.waves[S.wave].map((e) => ({ ...e, t: e.t * sp }));
    S.wt = 0; S.running = true; S.hitsThisWave = 0; S.vaultUsed = {};
    for (const t of Object.values(S.towers)) { t.age++; if (S.L >= 4 && t.age >= 5 && t.type !== 'vault') t.worn = true; }
    S.events.push({ k: 'wave', boss: S.queue.some((q) => q.boss) });
    return null;
  }
  function spawn(S, q) {
    const B = EN[q.type], op = openPaths(S);
    const pi = op[(S.uid) % op.length];
    const p = S.map.paths[pi];
    const hp = Math.round(B.hp * q.k * (q.boss ? (q.type === 'cred' ? 8 : q.type === 'bot' ? 30 : q.type === 'supply' ? 9 : 12) : 1) * 10) / 10;
    const e = { id: S.uid++, type: q.type, boss: !!q.boss, pi, d: q.type === 'supply' ? p.len * 0.35 : 0, hp, max: hp,
      sp: B.sp * (q.boss ? 0.55 : 1) * (S.twist === 'fast' ? 1.25 : 1), r: B.r * (q.boss ? 2 : 1), slow: 1, held: 0,
      revealed: !(q.type === 'phish' || q.type === 'stealth'), patched: false, split: false, child: !!q.child, froze: [], wob: (S.uid * 37) % 100 };
    if (q.child) { e.d = q.d; e.hp = e.max = q.hp; e.child = true; e.split = true; }
    S.enemies.push(e);
    if (!S.seen[q.type]) { S.seen[q.type] = 1; S.events.push({ k: 'newEnemy', type: q.type }); }
    if (e.boss) { S.boss = e; S.events.push({ k: 'boss' }); }
    return e;
  }
  const posOf = (S, e) => S.map.paths[e.pi].at(e.d);
  const visible = (e) => e.revealed;
  function damage(S, e, amt, src) {
    if (e.hp <= 0) return;
    let a = amt;
    if (e.type === 'cred' && src !== 'mfa') a *= 0.5;
    e.hp -= a; e.hitT = 0.12;
    if (e.hp <= 0) {
      S.kills++; S.cash += EN[e.type].cash * (e.boss ? 15 : 1); e.dead = true;
      const [x, y] = posOf(S, e);
      S.events.push({ k: 'die', type: e.type, x, y, boss: e.boss, r: e.r });
      if (e.boss) S.boss = null;
    }
  }
  function step(S, dt = DT) {
    if (S.over) return;
    S.t += dt;
    for (const t of Object.values(S.towers)) { if (t.fire > 0) t.fire -= dt; if (t.frozen > 0) { t.frozen -= dt; if (t.frozen < 0) t.frozen = 0; } }
    if (!S.running) return;
    S.wt += dt;
    while (S.queue.length && S.queue[0].t <= S.wt) spawn(S, S.queue.shift());
    const slots = S.map.slots;
    const T = Object.entries(S.towers).map(([i, t]) => ({ i: +i, t, x: slots[i].x, y: slots[i].y, st: towerStat(t) }));
    // reveals, slows, patches
    for (const e of S.enemies) {
      e.slow = 1; if (e.hitT) e.hitT -= dt;
      const [x, y] = posOf(S, e);
      for (const { t, x: tx, y: ty, st } of T) {
        if (t.frozen) continue;
        const dist = Math.hypot(tx - x, ty - y);
        if (dist > st.range) continue;
        if (t.type === 'limiter') e.slow = Math.min(e.slow, [0.58, 0.48, 0.38][t.lv - 1]);
        if (t.type === 'email' && e.type === 'phish') { if (!e.revealed) { e.revealed = true; S.events.push({ k: 'reveal', x, y }); } e.slow = Math.min(e.slow, 0.6); }
        if (t.type === 'sentinel' && e.type === 'stealth' && !e.revealed) { e.revealed = true; S.events.push({ k: 'reveal', x, y }); }
        if (t.type === 'patch' && e.type === 'worm') e.patched = true;
      }
    }
    // movement, splitting, freezing, reaching the core
    const born = [];
    for (const e of S.enemies) {
      if (e.dead) continue;
      if (e.held > 0) { e.held -= dt; continue; }
      const p = S.map.paths[e.pi];
      e.d += e.sp * e.slow * dt;
      if (e.type === 'worm' && !e.split && !e.patched && e.d > p.len * 0.5) {
        e.split = true; e.hp = e.max = Math.max(1, e.hp * 0.6);
        born.push({ type: 'worm', k: 1, child: true, d: e.d - 14, hp: e.hp, pi: e.pi });
        S.events.push({ k: 'split', x: p.at(e.d)[0], y: p.at(e.d)[1] });
      }
      if (e.type === 'ransom') {
        const [x, y] = p.at(e.d), R = e.boss ? 95 : 62;
        for (const { i, t, x: tx, y: ty } of T) if (!t.frozen && !e.froze.includes(i) && Math.hypot(tx - x, ty - y) < R && t.type !== 'vault') {
          e.froze.push(i); t.frozen = 14; S.events.push({ k: 'freeze', slot: i });
        }
      }
      if (e.d >= p.len) {
        e.dead = true; e.leak = true; S.leaks++; S.hitsThisWave++;
        const dmg = e.boss ? 10 : EN[e.type].dmg;
        S.core -= dmg;
        S.events.push({ k: 'hit', dmg, type: e.type });
        if (e.boss) S.boss = null;
        if (e.type === 'ransom') {
          const v = T.find(({ i, t }) => t.type === 'vault' && !t.frozen && !S.vaultUsed[i]);
          if (v) { S.vaultUsed[v.i] = 1; const back = Math.min(dmg, 2 + v.t.lv * 2); S.core = Math.min(S.coreMax, S.core + back); S.events.push({ k: 'vault', slot: v.i, back }); }
        }
      }
    }
    for (const b of born) { const e = spawn(S, b); e.pi = b.pi; }
    // vaults thaw frozen defences nearby
    for (const v of T) if (v.t.type === 'vault' && !v.t.frozen) for (const o of T) if (o.t.frozen > 0 && o.t.frozen < 12.5 && Math.hypot(o.x - v.x, o.y - v.y) < v.st.range) { o.t.frozen = 0; S.events.push({ k: 'restore', slot: o.i }); }
    // towers act
    const live = S.enemies.filter((e) => !e.dead);
    const LBS = T.filter((o) => o.t.type === 'lb' && !o.t.frozen);
    for (const o of T) {
      const { t, x, y, st } = o;
      if (t.frozen) continue;
      let boost = 1;
      for (const l of LBS) if (l !== o && Math.hypot(l.x - x, l.y - y) <= l.st.range) boost = Math.max(boost, 1 + [0.3, 0.45, 0.6][l.t.lv - 1]);
      o.boost = boost; t.boost = boost;
      t.cd -= dt; if (t.cd > 0) continue;
      const inR = live.filter((e) => !e.dead && Math.hypot(posOf(S, e)[0] - x, posOf(S, e)[1] - y) <= st.range);
      const prog = (e) => e.d / S.map.paths[e.pi].len;
      const best = (list) => list.sort((a, b) => prog(b) - prog(a))[0];
      let tgt = null, amt = 0, rate = 1;
      switch (t.type) {
        case 'firewall': tgt = best(inR.filter(visible)); amt = 2.4 * st.k; rate = [0.55, 0.42, 0.34][t.lv - 1]; break;
        case 'email': tgt = best(inR.filter((e) => e.type === 'phish')); amt = 2.2 * st.k; rate = 0.6; break;
        case 'patch': tgt = best(inR.filter((e) => visible(e) && (e.type === 'worm' || e.type === 'exploit'))); amt = 3 * st.k; rate = 0.75; break;
        case 'mfa': {
          tgt = best(inR.filter((e) => e.type === 'cred'));
          if (tgt) { amt = 5 * st.k; rate = 0.5; } else { tgt = best(inR.filter(visible)); amt = 1 * st.k; rate = 0.9; }
          break;
        }
        case 'sentinel': tgt = best(inR.filter((e) => e.revealed && (e.type === 'stealth' || e.type === 'supply'))); amt = 3 * st.k; rate = 0.6; break;
        case 'limiter':
          if (t.lv >= 3) { tgt = best(inR.filter((e) => e.type === 'bot' && !e.boss)); if (tgt) { rate = 0.9; tgt.freed = true; damage(S, tgt, 999, 'limiter'); S.events.push({ k: 'shot', slot: o.i, x2: posOf(S, tgt)[0], y2: posOf(S, tgt)[1], type: 'free' }); t.cd = rate; t.fire = 0.2; t.kills++; } }
          tgt = null; break;
        case 'honeypot': {
          const c2 = best(inR.filter((e) => visible(e) && !e.boss && !e.held && !e.lured));
          if (c2) { c2.held = 2.2 + t.lv * 0.6; c2.lured = true; t.cd = [6, 4.8, 3.8][t.lv - 1]; t.fire = 0.4; S.events.push({ k: 'lure', slot: o.i, id: c2.id }); }
          break;
        }
        default: break;
      }
      if (tgt && amt) {
        const [ex, ey] = posOf(S, tgt);
        t.ang = Math.atan2(ey - y, ex - x); t.cd = rate; t.fire = 0.15;
        S.events.push({ k: 'shot', slot: o.i, x2: ex, y2: ey, type: t.type });
        const was = tgt.dead; damage(S, tgt, amt * boost, t.type); if (!was && tgt.dead) t.kills++;
      }
    }
    S.enemies = S.enemies.filter((e) => !e.dead);
    if (S.core <= 0) { S.core = 0; S.over = true; S.win = false; S.running = false; S.events.push({ k: 'lose' }); return; }
    if (!S.queue.length && !S.enemies.length) {
      S.running = false; S.wave++;
      const bonus = 20 + S.wave * 4; S.cash += bonus;
      S.events.push({ k: 'cleared', bonus });
      if (S.wave >= S.nWaves) { S.over = true; S.win = true; S.events.push({ k: 'win' }); }
    }
  }

  // ---------- advice: drives Rao's hints and the test bot ----------
  function waveTypes(S, w) { const list = S.waves[w] || (S.endless ? S.mk(w) : []); const c = {}; for (const q of list) c[q.type] = (c[q.type] || 0) + 1; return c; }
  function slotScore(S, slot, type) {
    const range = DEF[type].range + 12;
    let s = 0;
    for (const pi of openPaths(S)) {
      const p = S.map.paths[pi];
      for (let d = 0; d <= p.len; d += 15) {
        const q = p.at(d);
        if (Math.hypot(q[0] - slot.x, q[1] - slot.y) < range) {
          const f = d / p.len;
          if (type === 'email' || type === 'sentinel') s += 1.6 - f;    // unmask early so everyone can hit
          else if (type === 'vault') s += 0.2;
          else if (type === 'firewall' || type === 'mfa') s += 0.6 + f * 0.6;
          else s += 1;
        }
      }
    }
    if (type === 'lb') { let n = 0; for (const [i, t] of Object.entries(S.towers)) if (t.type !== 'lb' && t.type !== 'vault' && Math.hypot(S.map.slots[i].x - slot.x, S.map.slots[i].y - slot.y) < DEF.lb.range) n += t.lv; return n * 4; }
    if (type === 'vault') { let n = 0; for (const [i, t] of Object.entries(S.towers)) if (Math.hypot(S.map.slots[i].x - slot.x, S.map.slots[i].y - slot.y) < 180) n += t.lv; s += n * 3; }
    return s;
  }
  function bestSlot(S, type) {
    let b = null, bs = -1;
    for (const sl of S.map.slots) { if (S.towers[sl.i]) continue; const s = slotScore(S, sl, type); if (s > bs) { bs = s; b = sl; } }
    return b;
  }
  function advise(S) {
    const frozen = Object.entries(S.towers).find(([, t]) => t.frozen > 0);
    if (frozen) return { act: 'restore', slot: +frozen[0], why: 'ransom' };
    const worn = Object.entries(S.towers).find(([, t]) => t.worn);
    if (worn && S.cash >= 12 && !S.running) return { act: 'repair', slot: +worn[0] };
    const w = S.running ? S.wave : S.wave;
    const need = waveTypes(S, w);
    if (!S.running) { const nx = waveTypes(S, w + 1); for (const k in nx) if (!need[k]) need[k] = Math.ceil(nx[k] / 2); }
    const have = {}; for (const t of Object.values(S.towers)) have[t.type] = (have[t.type] || 0) + t.lv;
    const order = Object.keys(need).sort((a, b) => need[b] * EN[b].hp - need[a] * EN[a].hp);
    for (const ty of order) {
      const c = COUNTER[ty];
      if (c === 'firewall' || !S.unlocked.includes(c)) continue;
      let enough = ty === 'bot' || ty === 'ransom' ? 1 : ty === 'cred' ? 1 + Math.floor(S.wave / 3) + (S.L >= 4 && S.wave >= 3 ? 1 : 0) : (need[ty] > 8 && S.L >= 3 ? 2 : 1);
      if (S.L >= 4 && S.wave >= 2 && (ty === 'phish' || ty === 'stealth' || ty === 'supply' || ty === 'worm')) enough = Math.max(enough, Math.min(ty === 'phish' ? 3 : 2, openPaths(S).length));
      if ((have[c] || 0) < enough) {
        const sl = bestSlot(S, c); if (sl) return { act: 'build', type: c, slot: sl.i, for: ty, cost: DEF[c].cost };
      }
    }
    // a wall on an extra entrance makes everyone walk past the same defences
    if (S.unlocked.includes('wall') && openPaths(S).length > 1 && S.wave >= 1 && Object.keys(S.towers).length >= 4 && S.cash >= DEF.wall.cost) {
      const cov = (pi) => { const p = S.map.paths[pi]; let n = 0; for (const [i, t] of Object.entries(S.towers)) { const sl = S.map.slots[i], R = DEF[t.type].range; for (let d = 0; d <= p.len; d += 20) { const q = p.at(d); if (Math.hypot(q[0] - sl.x, q[1] - sl.y) < R) n += t.lv; } } return n; };
      const op = openPaths(S); const weakest = op.slice().sort((a, b) => cov(a) - cov(b))[0];
      return { act: 'wall', pi: weakest, cost: DEF.wall.cost };
    }
    if (need.bot && S.unlocked.includes('limiter')) {
      const lim = Object.entries(S.towers).find(([, t]) => t.type === 'limiter' && t.lv < 3);
      if (lim && need.bot > 10 && S.wave >= 2) return { act: 'upgrade', slot: +lim[0], cost: upCost(lim[1]) };
    }
    if (S.unlocked.includes('lb') && Object.keys(S.towers).length >= 5) {
      const lbs = Object.values(S.towers).filter((t) => t.type === 'lb').length;
      if (lbs < 1 + Math.floor(S.wave / 4)) { const sl = bestSlot(S, 'lb'); if (sl && slotScore(S, sl, 'lb') >= 12 && S.cash >= DEF.lb.cost) return { act: 'build', type: 'lb', slot: sl.i, cost: DEF.lb.cost, for: 'boost' }; }
    }
    const fwCount = Object.values(S.towers).filter((t) => t.type === 'firewall').length;
    const target = 2 + Math.floor(S.L / 2) + Math.floor(S.wave / 2);
    if (fwCount < target) { const sl = bestSlot(S, 'firewall'); if (sl) return { act: 'build', type: 'firewall', slot: sl.i, cost: DEF.firewall.cost }; }
    // upgrade the busiest damage dealer
    const up = Object.entries(S.towers).filter(([, t]) => t.lv < 3 && t.type !== 'vault' && t.type !== 'honeypot')
      .map(([i, t]) => ({ i: +i, t, s: slotScore(S, S.map.slots[i], t.type) * (t.type === 'firewall' ? 1.2 : 1) / t.lv })).sort((a, b) => b.s - a.s)[0];
    const sl = bestSlot(S, 'firewall');
    if (up && (!sl || up.s > slotScore(S, sl, 'firewall') * 0.8)) return { act: 'upgrade', slot: up.i, cost: upCost(up.t) };
    if (sl) return { act: 'build', type: 'firewall', slot: sl.i, cost: DEF.firewall.cost };
    if (up) return { act: 'upgrade', slot: up.i, cost: upCost(up.t) };
    return { act: 'wave' };
  }
  function doAdvice(S, a) {
    if (a.act === 'build') return build(S, a.slot, a.type);
    if (a.act === 'upgrade') return upgrade(S, a.slot);
    if (a.act === 'restore') return restore(S, a.slot);
    if (a.act === 'repair') return repair(S, a.slot);
    if (a.act === 'wall') return addWall(S, a.pi);
    return 'wave';
  }
  // Save between waves: only plain data, the map and waves are rebuilt from the case.
  function snapshot(S) { return { caseId: S.caseId, cash: S.cash, core: S.core, wave: S.wave, towers: S.towers, walls: S.walls, kills: S.kills, leaks: S.leaks, seen: S.seen, spent: S.spent, built: S.built, quizRight: S.quizRight, quizWrong: S.quizWrong, twist: S.twist, endless: S.endless }; }
  function restoreSnap(S, z) { Object.assign(S, { cash: z.cash, core: z.core, wave: z.wave, towers: z.towers, walls: z.walls, kills: z.kills, leaks: z.leaks, seen: z.seen, spent: z.spent, built: z.built, quizRight: z.quizRight, quizWrong: z.quizWrong }); for (const t of Object.values(S.towers)) { t.frozen = 0; t.cd = 0; t.fire = 0; } return S; }

  const API = { W, H, CELL, COLS, ROWS, DT, DEF, DEF_ORDER, EN, TNAME, COUNTER, TIERS, WAVES_N, rng, classify, prepCase, genMap, newBattle, build, upgrade, upCost, sell, restore, repair, addWall, openPaths,
    startWave, step, advise, doAdvice, bestSlot, waveTypes, towerStat, posOf, canBuild, snapshot, restoreSnap, tierIndex };
  if (typeof module !== 'undefined') module.exports = API; else root.FF = API;
})(typeof window !== 'undefined' ? window : globalThis);
