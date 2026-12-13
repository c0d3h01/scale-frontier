// Scale Frontier: canvas drawing. Reads the battle state, turns engine events into effects,
// and runs a small top-down physics pass for debris (drag, spin, bounces off defences and the edges).
(function () {
  'use strict';
  const FF = window.FF;
  const { W, H, CELL, COLS, ROWS, DEF, EN } = FF;
  const R = {};
  let cv, cx, scale = 1, ox = 0, oy = 0, dpr = 1;
  let fx = [], beams = [], rings = [], floats = [], shake = 0, flash = 0, t = 0;
  const opt = { reduceMotion: false, cb: false, fx: 2 };
  let trails = new Map();
  R.opt = opt;

  const PAL = { bot: '#ff5d73', worm: '#9be564', ransom: '#ff9f1c', phish: '#4cc9f0', cred: '#ffd166', stealth: '#c77dff', supply: '#f15bb5', exploit: '#ff7b00' };
  const PAL_CB = { bot: '#d55e00', worm: '#009e73', ransom: '#e69f00', phish: '#56b4e9', cred: '#f0e442', stealth: '#cc79a7', supply: '#0072b2', exploit: '#ffffff' };
  const col = (type) => (opt.cb ? PAL_CB : PAL)[type] || '#fff';
  R.col = col;

  R.init = (canvas) => { cv = canvas; cx = cv.getContext('2d'); R.resize(); };
  R.resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = cv.clientWidth || window.innerWidth, h = cv.clientHeight || window.innerHeight;
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const I = R.inset || { t: 0, r: 0, b: 0, l: 0 }, aw = w - I.l - I.r, ah = h - I.t - I.b;
    scale = Math.min(aw / W, ah / H); ox = I.l + (aw - W * scale) / 2; oy = I.t + (ah - H * scale) / 2;
  };
  R.toWorld = (px, py) => { const r = cv.getBoundingClientRect(); return [((px - r.left) - ox) / scale, ((py - r.top) - oy) / scale]; };
  R.toScreen = (x, y) => { const r = cv.getBoundingClientRect(); return [r.left + ox + x * scale, r.top + oy + y * scale]; };
  R.scale = () => scale;
  R.reset = () => { fx = []; beams = []; rings = []; floats = []; shake = 0; flash = 0; trails = new Map(); };

  // ---------- effects from engine events ----------
  function burst(x, y, c, n, speed, size) {
    if (opt.reduceMotion || opt.fx === 0) n = Math.ceil(n / 3); else if (opt.fx >= 2) n = Math.ceil(n * 1.4);
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random());
      fx.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 0.6 + Math.random() * 0.7, max: 1.3, c, sz: size * (0.6 + Math.random() * 0.8), rot: Math.random() * 6, vr: (Math.random() - 0.5) * 14, sq: Math.random() < 0.6 });
    }
  }
  R.float = (x, y, text, c) => floats.push({ x, y, text, c: c || '#fff', life: 1.2 });
  R.events = (S, evs, sfx) => {
    const slots = S.map.slots;
    for (const e of evs) {
      switch (e.k) {
        case 'shot': {
          const s = slots[e.slot];
          beams.push({ x1: s.x, y1: s.y, x2: e.x2, y2: e.y2, c: e.type === 'free' ? '#7CFFB2' : DEF[e.type] ? DEF[e.type].col : '#fff', life: 0.12, w: e.type === 'mfa' ? 4 : 2.5 });
          if (sfx && Math.random() < 0.35) sfx(e.type === 'free' ? 'chip' : 'tap');
          break;
        }
        case 'die': burst(e.x, e.y, col(e.type), e.boss ? 60 : 9, e.boss ? 260 : 140, e.boss ? 7 : 3.5); if (e.boss) { shake = 0.6; flash = 0.4; if (sfx) sfx('boom'); } else if (sfx && Math.random() < 0.4) sfx('pop'); break;
        case 'hit': shake = Math.min(0.5, shake + 0.25); flash = 0.25; burst(S.map.core.x, S.map.core.y, '#ff4d6d', 14, 160, 4); R.float(S.map.core.x - 20, S.map.core.y - 34, '-' + e.dmg, '#ff4d6d'); if (sfx) sfx('crush'); if (navigator.vibrate && R.vibrate) navigator.vibrate(40); break;
        case 'split': burst(e.x, e.y, col('worm'), 10, 90, 3); R.float(e.x, e.y - 20, 'split!', col('worm')); break;
        case 'reveal': rings.push({ x: e.x, y: e.y, r: 4, max: 34, c: '#ffffff', life: 0.5 }); break;
        case 'freeze': { const s = slots[e.slot]; rings.push({ x: s.x, y: s.y, r: 6, max: 40, c: '#a0e7ff', life: 0.6 }); if (sfx) sfx('slam'); break; }
        case 'restore': { const s = slots[e.slot]; rings.push({ x: s.x, y: s.y, r: 6, max: 44, c: '#5fd08a', life: 0.6 }); break; }
        case 'vault': { R.float(S.map.core.x - 30, S.map.core.y - 50, '+' + e.back + ' restored', '#5fd08a'); break; }
        case 'lure': { const s = slots[e.slot]; rings.push({ x: s.x, y: s.y, r: 8, max: 60, c: DEF.honeypot.col, life: 0.7 }); break; }
        case 'build': case 'upgrade': { const s = slots[e.slot]; burst(s.x, s.y, '#bfffe9', 12, 110, 3); rings.push({ x: s.x, y: s.y, r: 10, max: 36, c: '#bfffe9', life: 0.4 }); break; }
        case 'boss': shake = 0.3; break;
        default: break;
      }
    }
  };

  // ---------- physics for debris: drag, spin, bounce off defences and the screen edge ----------
  function physics(S, dt) {
    const solids = S ? Object.keys(S.towers).map((i) => S.map.slots[i]) : [];
    for (const p of fx) {
      p.vx *= Math.pow(0.12, dt); p.vy *= Math.pow(0.12, dt); p.rot += p.vr * dt; p.vr *= Math.pow(0.3, dt);
      p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
      for (const s of solids) {
        const dx = p.x - s.x, dy = p.y - s.y, d = Math.hypot(dx, dy);
        if (d < 20 && d > 0.01) { const nx = dx / d, ny = dy / d, dot = p.vx * nx + p.vy * ny; if (dot < 0) { p.vx -= 1.7 * dot * nx; p.vy -= 1.7 * dot * ny; p.vr *= -1; } p.x = s.x + nx * 20; p.y = s.y + ny * 20; }
      }
      if (p.x < 0 || p.x > W) { p.vx *= -0.7; p.x = Math.max(0, Math.min(W, p.x)); }
      if (p.y < 0 || p.y > H) { p.vy *= -0.7; p.y = Math.max(0, Math.min(H, p.y)); }
    }
    fx = fx.filter((p) => p.life > 0);
    if (fx.length > 600) fx.splice(0, fx.length - 600);
    for (const b of beams) b.life -= dt; beams = beams.filter((b) => b.life > 0);
    for (const r of rings) { r.life -= dt; r.r += (r.max - r.r) * Math.min(1, dt * 8); } rings = rings.filter((r) => r.life > 0);
    for (const f of floats) { f.life -= dt; f.y -= 26 * dt; } floats = floats.filter((f) => f.life > 0);
    shake = Math.max(0, shake - dt); flash = Math.max(0, flash - dt);
  }

  // ---------- drawing helpers ----------
  function rr(x, y, w, h, r) { cx.beginPath(); cx.moveTo(x + r, y); cx.arcTo(x + w, y, x + w, y + h, r); cx.arcTo(x + w, y + h, x, y + h, r); cx.arcTo(x, y + h, x, y, r); cx.arcTo(x, y, x + w, y, r); cx.closePath(); }
  function poly(x, y, n, r, rot) { cx.beginPath(); for (let i = 0; i < n; i++) { const a = rot + i * Math.PI * 2 / n; cx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r); } cx.closePath(); }

  function drawBoard(S) {
    // background grid
    const g = cx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0b1626'); g.addColorStop(1, '#07101c');
    cx.fillStyle = g; cx.fillRect(0, 0, W, H);
    cx.strokeStyle = 'rgba(120,180,255,0.05)'; cx.lineWidth = 1;
    for (let i = 0; i <= COLS; i++) { cx.beginPath(); cx.moveTo(i * CELL, 0); cx.lineTo(i * CELL, H); cx.stroke(); }
    for (let j = 0; j <= ROWS; j++) { cx.beginPath(); cx.moveTo(0, j * CELL); cx.lineTo(W, j * CELL); cx.stroke(); }
    // paths: network cables with moving packets
    S.map.paths.forEach((p, pi) => {
      const closed = S.walls.includes(pi);
      cx.lineCap = 'round'; cx.lineJoin = 'round';
      cx.strokeStyle = closed ? 'rgba(120,130,150,0.18)' : 'rgba(91,140,255,0.16)'; cx.lineWidth = 34;
      cx.beginPath(); p.pts.forEach(([x, y], i) => cx[i ? 'lineTo' : 'moveTo'](x, y)); cx.stroke();
      cx.strokeStyle = closed ? 'rgba(140,150,170,0.35)' : 'rgba(140,170,255,0.6)'; cx.lineWidth = 2; cx.setLineDash([10, 8]);
      cx.lineDashOffset = closed ? 0 : -t * 40; cx.stroke(); cx.setLineDash([]);
      // entrance marker
      const [sx, sy] = p.at(48);
      cx.fillStyle = closed ? '#6c757d' : '#ff5d73'; cx.beginPath(); cx.arc(sx, sy, 7, 0, 7); cx.fill();
      if (closed) {
        const [wx, wy] = p.at(42);
        cx.fillStyle = '#adb5bd'; rr(wx - 16, wy - 16, 32, 32, 5); cx.fill();
        cx.strokeStyle = '#495057'; cx.lineWidth = 2; for (let k = -1; k <= 1; k++) { cx.beginPath(); cx.moveTo(wx - 14, wy + k * 9); cx.lineTo(wx + 14, wy + k * 9); cx.stroke(); }
      }
    });
  }
  function drawCore(S, label) {
    const { x, y } = S.map.core, pct = S.core / S.coreMax;
    const pulse = 1 + Math.sin(t * 3) * 0.04;
    cx.save(); cx.translate(x, y); cx.scale(pulse, pulse);
    cx.shadowColor = pct > 0.5 ? '#5b8cff' : '#ff4d6d'; cx.shadowBlur = 22;
    cx.fillStyle = '#122338'; rr(-24, -28, 48, 56, 8); cx.fill(); cx.shadowBlur = 0;
    cx.strokeStyle = pct > 0.5 ? '#5b8cff' : '#ff4d6d'; cx.lineWidth = 2.5; cx.stroke();
    for (let i = 0; i < 4; i++) { cx.fillStyle = (i / 4) < pct ? (pct > 0.5 ? '#a5c4ff' : '#ff8fa3') : '#22344d'; rr(-16, -20 + i * 11, 32, 7, 2); cx.fill(); }
    cx.restore();
    cx.fillStyle = '#cfe8ff'; cx.font = '600 11px system-ui,sans-serif'; cx.textAlign = 'center';
    const lb = label || 'Service', lw = cx.measureText(lb).width;
    const lx = Math.max(lw / 2 + 4, Math.min(W - lw / 2 - 4, x - 6)), ly = y + 44 > H - 4 ? y - 40 : y + 44;
    cx.fillText(lb, lx, ly);
  }
  function drawSlots(S, ui) {
    for (const s of S.map.slots) {
      if (S.towers[s.i]) continue;
      const hl = ui.hintSlot === s.i, sel = ui.sel === s.i;
      cx.strokeStyle = hl ? '#ffd166' : sel ? '#ffffff' : 'rgba(160,200,255,0.28)';
      cx.lineWidth = hl || sel ? 3 : 1.5; cx.setLineDash(hl ? [] : [5, 5]);
      rr(s.x - 22, s.y - 22, 44, 44, 8); cx.stroke(); cx.setLineDash([]);
      if (hl) { cx.globalAlpha = 0.25 + 0.2 * Math.sin(t * 6); cx.fillStyle = '#ffd166'; cx.fill(); cx.globalAlpha = 1; }
      cx.fillStyle = 'rgba(160,200,255,0.35)'; cx.font = '700 16px system-ui'; cx.textAlign = 'center'; cx.fillText('+', s.x, s.y + 6);
    }
  }
  function towerIcon(type, x, y, lv, ang, s) {
    s = s || 1; const c = DEF[type].col;
    cx.save(); cx.translate(x, y); cx.scale(s, s);
    cx.fillStyle = '#132a40'; rr(-21, -21, 42, 42, 9); cx.fill();
    cx.strokeStyle = c; cx.lineWidth = 2.5; cx.stroke();
    cx.fillStyle = c; cx.strokeStyle = c;
    switch (type) {
      case 'firewall': for (let k = 0; k < 3; k++) { rr(-13, -13 + k * 9, 26, 7, 2); cx.fill(); cx.fillStyle = '#132a40'; cx.beginPath(); cx.arc(8, -9.5 + k * 9, 1.6, 0, 7); cx.fill(); cx.fillStyle = (Math.sin(t * 7 + k * 2) > 0) ? '#e9fffb' : c; cx.fillRect(-10, -10.5 + k * 9, 8, 1.5); cx.fillStyle = c; } break;
      case 'limiter': cx.lineWidth = 3; cx.beginPath(); cx.arc(0, 2, 12, Math.PI, 0); cx.stroke(); cx.save(); cx.rotate(-0.6 + Math.sin(t * 2) * 0.4); cx.beginPath(); cx.moveTo(0, 2); cx.lineTo(0, -10); cx.stroke(); cx.restore(); break;
      case 'email': cx.beginPath(); cx.moveTo(3, -14); cx.lineTo(-8, 2); cx.lineTo(-1, 2); cx.lineTo(-4, 14); cx.lineTo(9, -3); cx.lineTo(2, -3); cx.closePath(); cx.fill(); break;
      case 'patch': cx.lineWidth = 3; cx.beginPath(); cx.moveTo(-14, 6); cx.lineTo(-6, 6); cx.stroke(); cx.beginPath(); cx.moveTo(6, 6); cx.lineTo(14, 6); cx.stroke(); cx.beginPath(); cx.arc(-6, 6, 2.5, 0, 7); cx.fill(); cx.beginPath(); cx.arc(6, 6, 2.5, 0, 7); cx.fill(); cx.save(); cx.translate(-6, 6); cx.rotate(-0.5 - Math.abs(Math.sin(t * 1.5)) * 0.35); cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(13, 0); cx.stroke(); cx.restore(); cx.fillRect(-2, -12, 4, 6); break;
      case 'mfa': cx.lineWidth = 2.5; for (let k = 0; k < 2; k++) { const ox2 = k ? 5 : -5, oy2 = k ? 3 : -3; cx.beginPath(); cx.ellipse(ox2, oy2 - 7, 8, 3, 0, 0, 7); cx.stroke(); cx.beginPath(); cx.moveTo(ox2 - 8, oy2 - 7); cx.lineTo(ox2 - 8, oy2 + 7); cx.ellipse(ox2, oy2 + 7, 8, 3, 0, Math.PI, 0, true); cx.lineTo(ox2 + 8, oy2 - 7); cx.stroke(); } break;
      case 'sentinel': cx.lineWidth = 2.5; cx.beginPath(); for (let k = 0; k <= 12; k++) { const xx = -13 + k * 26 / 12, yy = Math.sin(k * 1.3 + t * 4) * 5 + (k === 7 ? -6 : 0); cx[k ? 'lineTo' : 'moveTo'](xx, yy); } cx.stroke(); cx.lineWidth = 1.5; cx.strokeRect(-14, -13, 28, 26); break;
      case 'honeypot': for (let k = 0; k < 4; k++) { const on = ((t * 3) | 0) % 4 >= k; cx.globalAlpha = on ? 1 : 0.35; rr(-13 + k * 7, -7, 5, 14, 1.5); cx.fill(); } cx.globalAlpha = 1; break;
      case 'wall': cx.fillStyle = '#adb5bd'; cx.lineWidth = 3; cx.strokeStyle = '#adb5bd'; cx.beginPath(); cx.moveTo(-13, 0); cx.lineTo(-3, 0); cx.lineTo(8, -9); cx.moveTo(-3, 0); cx.lineTo(13, 0); cx.stroke(); cx.beginPath(); cx.arc(-3, 0, 3, 0, 7); cx.fill(); break;
      case 'vault': cx.lineWidth = 2; cx.beginPath(); cx.arc(0, 0, 12, 0, 7); cx.stroke(); cx.beginPath(); cx.ellipse(0, 0, 5 + Math.sin(t) * 1.5, 12, 0, 0, 7); cx.stroke(); cx.beginPath(); cx.moveTo(-12, 0); cx.lineTo(12, 0); cx.stroke(); break;
      case 'lb': cx.lineWidth = 3; cx.beginPath(); cx.moveTo(-13, 0); cx.lineTo(-2, 0); cx.moveTo(-2, 0); cx.lineTo(11, -9); cx.moveTo(-2, 0); cx.lineTo(12, 0); cx.moveTo(-2, 0); cx.lineTo(11, 9); cx.stroke(); cx.beginPath(); cx.arc(-2, 0, 3.5, 0, 7); cx.fill(); break;
      default: break;
    }
    for (let i = 0; i < lv; i++) { cx.fillStyle = '#ffd166'; cx.beginPath(); cx.arc(-12 + i * 8, 17, 2.6, 0, 7); cx.fill(); }
    cx.restore();
  }
  R.towerIcon = (c2, type, x, y, lv, s) => { const o = cx; cx = c2; towerIcon(type, x, y, lv || 1, 0, s); cx = o; };
  function drawLinks(S) {
    const L = Object.entries(S.towers).filter(([, tw]) => tw.type === 'lb' && !tw.frozen);
    if (!L.length) return;
    cx.save(); cx.lineWidth = 1.5; cx.setLineDash([3, 6]); cx.lineDashOffset = -t * 30;
    for (const [li, lb] of L) {
      const a = S.map.slots[li], rg = FF.towerStat(lb).range;
      for (const [oi, o] of Object.entries(S.towers)) {
        if (oi === li || o.type === 'lb') continue; const b = S.map.slots[oi];
        if (Math.hypot(a.x - b.x, a.y - b.y) > rg) continue;
        cx.strokeStyle = 'rgba(76,201,240,' + (0.25 + 0.2 * Math.sin(t * 4 + +oi)) + ')'; cx.beginPath(); cx.moveTo(a.x, a.y); cx.lineTo(b.x, b.y); cx.stroke();
      }
    }
    cx.restore();
  }
  function drawTowers(S, ui) {
    for (const [i, tw] of Object.entries(S.towers)) {
      const s = S.map.slots[i];
      if (ui.sel === +i || ui.hintSlot === +i) {
        const st = FF.towerStat(tw); cx.strokeStyle = ui.hintSlot === +i ? '#ffd166' : 'rgba(255,255,255,0.5)'; cx.fillStyle = 'rgba(255,255,255,0.05)';
        cx.lineWidth = 1.5; cx.beginPath(); cx.arc(s.x, s.y, st.range, 0, 7); cx.fill(); cx.stroke();
      }
      const kick = tw.fire > 0 ? 1.08 : 1;
      cx.globalAlpha = tw.worn ? 0.7 : 1;
      if (opt.fx >= 1 && !tw.frozen) { cx.save(); cx.shadowColor = DEF[tw.type].col; cx.shadowBlur = 8 + (tw.fire > 0 ? 14 : 0) + tw.lv * 3; towerIcon(tw.type, s.x, s.y, tw.lv, tw.ang, kick); cx.restore(); }
      else towerIcon(tw.type, s.x, s.y, tw.lv, tw.ang, kick);
      if (tw.boost > 1 && !tw.frozen) { cx.fillStyle = DEF.lb.col; cx.font = '800 9px system-ui'; cx.textAlign = 'center'; cx.fillText('+' + Math.round((tw.boost - 1) * 100) + '%', s.x + 16, s.y - 17); }
      cx.globalAlpha = 1;
      if (tw.frozen > 0) {
        cx.fillStyle = 'rgba(20,24,32,0.78)'; rr(s.x - 23, s.y - 23, 46, 46, 9); cx.fill();
        cx.strokeStyle = (Math.sin(t * 8) > 0) ? '#ff4d6d' : '#7a2433'; cx.lineWidth = 2; cx.stroke();
        cx.fillStyle = '#ff8fa3'; cx.font = '800 9px system-ui'; cx.textAlign = 'center'; cx.fillText('OFFLINE', s.x, s.y + 3); cx.fillStyle = '#ffd166'; cx.fillText('TAP', s.x, s.y + 34);
      }
      if (tw.worn) { cx.fillStyle = '#ff9f1c'; cx.font = '700 10px system-ui'; cx.textAlign = 'center'; cx.fillText('degraded', s.x, s.y - 26); }
    }
  }
  function enemyShape(e, x, y) {
    const c = col(e.type), r = e.r, k = e.hitT > 0 ? 1.15 : 1;
    cx.save(); cx.translate(x, y); cx.scale(k, k);
    if (e.boss) { cx.shadowColor = c; cx.shadowBlur = 18; }
    cx.fillStyle = e.hitT > 0 ? '#fff' : c; cx.strokeStyle = '#08121f'; cx.lineWidth = 2;
    const wob = Math.sin(t * 8 + e.wob) * 1.5;
    switch (e.type) {
      case 'bot': rr(-r, -r * 0.7, r * 2, r * 1.4, 3); cx.fill(); cx.stroke(); cx.fillStyle = '#08121f'; cx.beginPath(); cx.arc(0, 0, r * 0.45, 0, 7); cx.fill(); cx.fillStyle = '#ff2d55'; cx.beginPath(); cx.arc(0, 0, r * 0.2, 0, 7); cx.fill(); break;
      case 'worm': for (let i = 3; i >= 0; i--) { cx.beginPath(); cx.arc(-i * r * 0.7, Math.sin(t * 9 + i + e.wob) * 3, r * (1 - i * 0.15), 0, 7); cx.fill(); cx.stroke(); } break;
      case 'ransom': for (let k = 2; k >= 0; k--) { cx.save(); cx.translate(-k * r * 0.55, 0); cx.rotate(-0.25 * k + Math.sin(t * 3 + e.wob) * 0.1); rr(-r * 0.35, -r, r * 0.7, r * 2, 2); cx.fill(); cx.stroke(); cx.restore(); } cx.strokeStyle = '#08121f'; cx.lineWidth = 1.5; cx.beginPath(); cx.moveTo(-2, -r * 0.6); cx.lineTo(2, -1); cx.lineTo(-1, 3); cx.lineTo(2, r * 0.6); cx.stroke(); break;
      case 'phish': cx.globalAlpha = e.revealed ? 1 : 0.55; if (!e.revealed) cx.fillStyle = '#9fb3c8'; cx.beginPath(); cx.moveTo(0, -r * 1.2 - wob); cx.quadraticCurveTo(r * 1.1, -r * 0.1, r * 0.7, r * 0.6); cx.quadraticCurveTo(0, r * 1.2, -r * 0.7, r * 0.6); cx.quadraticCurveTo(-r * 1.1, -r * 0.1, 0, -r * 1.2 - wob); cx.fill(); cx.stroke(); cx.fillStyle = e.revealed ? '#fff3b0' : '#dfe7ef'; cx.beginPath(); cx.arc(0, r * 0.3, r * 0.38, 0, 7); cx.fill(); break;
      case 'cred': rr(-r, -r * 0.8, r * 2, r * 1.6, 3); cx.fill(); cx.stroke(); cx.fillStyle = '#08121f'; cx.font = '800 ' + Math.round(r * 0.8) + 'px monospace'; cx.textAlign = 'center'; cx.fillText('SQL', 0, r * 0.3); break;
      case 'stealth': cx.globalAlpha = e.revealed ? 1 : 0.12 + 0.08 * Math.sin(t * 5 + e.wob); poly(0, 0, 3, r * 1.1, t * 0.8); cx.fill(); cx.stroke(); cx.fillStyle = '#08121f'; cx.beginPath(); cx.arc(0, 0, r * 0.3, 0, 7); cx.fill(); break;
      case 'supply': rr(-r, -r, r * 2, r * 2, 3); cx.fill(); cx.stroke(); cx.fillStyle = '#08121f'; cx.fillRect(-1.8, -r * 0.6, 3.6, r * 0.75); cx.beginPath(); cx.arc(0, r * 0.5, 2, 0, 7); cx.fill(); break;
      case 'exploit': cx.beginPath(); cx.moveTo(r * 1.3, 0); cx.lineTo(-r, -r * 0.8); cx.lineTo(-r * 0.4, 0); cx.lineTo(-r, r * 0.8); cx.closePath(); cx.fill(); cx.stroke(); break;
      default: cx.beginPath(); cx.arc(0, 0, r, 0, 7); cx.fill();
    }
    cx.restore();
    if (e.held > 0) { cx.strokeStyle = DEF.honeypot.col; cx.lineWidth = 2; cx.beginPath(); cx.arc(x, y, r + 6, 0, 7); cx.stroke(); }
    if (e.slow < 1) { cx.strokeStyle = 'rgba(142,202,230,0.6)'; cx.lineWidth = 1.5; cx.beginPath(); cx.arc(x, y, r + 3, 0, 7); cx.stroke(); }
    if (e.hp < e.max && (e.revealed || e.type !== 'stealth')) {
      const w = e.boss ? 54 : 22; cx.fillStyle = '#08121f'; cx.fillRect(x - w / 2, y - r - 10, w, 4);
      cx.fillStyle = e.hp / e.max > 0.4 ? '#a5c4ff' : '#ff4d6d'; cx.fillRect(x - w / 2, y - r - 10, w * Math.max(0, e.hp / e.max), 4);
    }
  }
  R.enemyIcon = (c2, type, x, y, r) => { const o = cx; cx = c2; enemyShape({ type, r: r || 11, hitT: 0, revealed: true, wob: 0, hp: 1, max: 1, slow: 1 }, x, y); cx = o; };

  R.draw = (S, ui, dt) => {
    t += dt;
    physics(S, dt);
    const w = cv.width, h = cv.height;
    cx.setTransform(1, 0, 0, 1, 0, 0);
    cx.fillStyle = '#050b14'; cx.fillRect(0, 0, w, h);
    let sx = 0, sy = 0;
    if (shake > 0 && !opt.reduceMotion) { sx = (Math.random() - 0.5) * 14 * shake; sy = (Math.random() - 0.5) * 14 * shake; }
    cx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (ox + sx * scale), dpr * (oy + sy * scale));
    cx.save(); cx.beginPath(); cx.rect(0, 0, W, H); cx.clip();
    drawBoard(S);
    drawSlots(S, ui);
    drawCore(S, ui.coreLabel);
    drawLinks(S);
    drawTowers(S, ui);
    const live = new Set();
    for (const e of S.enemies) {
      const [x, y] = FF.posOf(S, e);
      if (opt.fx >= 2 && !opt.reduceMotion && (e.revealed || e.type !== 'stealth')) {
        let tr = trails.get(e); if (!tr) { tr = []; trails.set(e, tr); } live.add(e);
        tr.push(x, y); if (tr.length > 16) tr.splice(0, 2);
        cx.strokeStyle = col(e.type); cx.lineCap = 'round';
        for (let k = 2; k < tr.length; k += 2) { cx.globalAlpha = 0.05 + 0.35 * k / tr.length; cx.lineWidth = e.r * 0.9 * k / tr.length; cx.beginPath(); cx.moveTo(tr[k - 2], tr[k - 1]); cx.lineTo(tr[k], tr[k + 1]); cx.stroke(); }
        cx.globalAlpha = 1;
      }
      enemyShape(e, x, y);
    }
    if (trails.size > live.size) for (const k of trails.keys()) if (!live.has(k)) trails.delete(k);
    cx.lineCap = 'round';
    if (opt.fx >= 1) { cx.save(); cx.globalCompositeOperation = 'lighter'; for (const b of beams) { cx.strokeStyle = b.c; cx.globalAlpha = Math.min(0.5, b.life * 5); cx.lineWidth = b.w * 3.5; cx.beginPath(); cx.moveTo(b.x1, b.y1); cx.lineTo(b.x2, b.y2); cx.stroke(); } cx.restore(); }
    for (const b of beams) { cx.strokeStyle = b.c; cx.globalAlpha = Math.min(1, b.life * 10); cx.lineWidth = b.w; cx.beginPath(); cx.moveTo(b.x1, b.y1); cx.lineTo(b.x2, b.y2); cx.stroke(); }
    cx.globalAlpha = 1;
    for (const r of rings) { cx.strokeStyle = r.c; cx.globalAlpha = Math.max(0, r.life * 1.8); cx.lineWidth = 2; cx.beginPath(); cx.arc(r.x, r.y, r.r, 0, 7); cx.stroke(); }
    cx.globalAlpha = 1;
    if (opt.fx >= 2) cx.globalCompositeOperation = 'lighter';
    for (const p of fx) {
      cx.globalAlpha = Math.max(0, Math.min(1, p.life / 0.5)); cx.fillStyle = p.c;
      cx.save(); cx.translate(p.x, p.y); cx.rotate(p.rot);
      if (p.sq) cx.fillRect(-p.sz / 2, -p.sz / 2, p.sz, p.sz); else { cx.beginPath(); cx.moveTo(p.sz, 0); cx.lineTo(-p.sz / 2, p.sz * 0.8); cx.lineTo(-p.sz / 2, -p.sz * 0.8); cx.fill(); }
      cx.restore();
    }
    cx.globalAlpha = 1; cx.globalCompositeOperation = 'source-over';
    cx.textAlign = 'center'; cx.font = '800 15px system-ui,sans-serif';
    for (const f of floats) { cx.globalAlpha = Math.min(1, f.life * 2); cx.fillStyle = '#08121f'; cx.fillText(f.text, f.x + 1, f.y + 1); cx.fillStyle = f.c; cx.fillText(f.text, f.x, f.y); }
    cx.globalAlpha = 1;
    if (ui.wallPick) S.map.paths.forEach((p, pi) => { if (S.walls.includes(pi)) return; const [x, y] = p.at(42); cx.strokeStyle = '#ffd166'; cx.lineWidth = 3; cx.setLineDash([6, 4]); rr(x - 20, y - 20, 40, 40, 6); cx.stroke(); cx.setLineDash([]); cx.fillStyle = '#ffd166'; cx.font = '700 11px system-ui'; cx.fillText('switch here', x, y + 34); });
    if (ui.hintPath != null) { const p = S.map.paths[ui.hintPath]; if (p) { const [x, y] = p.at(42); cx.strokeStyle = '#ffd166'; cx.lineWidth = 3; cx.beginPath(); cx.arc(x, y, 26 + Math.sin(t * 6) * 4, 0, 7); cx.stroke(); } }
    if (flash > 0) { cx.fillStyle = `rgba(255,60,90,${flash * 0.5})`; cx.fillRect(0, 0, W, H); }
    cx.restore();
  };
  window.Render = R;
})();
