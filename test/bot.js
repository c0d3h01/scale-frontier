// Plays every case with the advice-driven bot and reports wins, core left, and the classification.
global.window = global;
for (const f of ['sd1', 'sd2', 'sd3']) require('../www/js/' + f + '.js');
const FF = require('../www/js/engine.js');
const cases = window.CASES;
const out = { win: 0, lose: 0, byTier: {}, fails: [], types: {} };
function play(c, skill) {
  const S = FF.newBattle(c);
  let guard = 0;
  while (!S.over && guard++ < 400) {
    // spend between waves
    for (let k = 0; k < 12; k++) { const a = FF.advise(S); if (a.act === 'wave') break; if (skill < 1 && Math.random() > skill) break; if (FF.doAdvice(S, a)) break; }
    FF.startWave(S);
    let t = 0;
    while (S.running && t++ < 30 * 400) {
      FF.step(S);
      if (t % 30 === 0) { const a = FF.advise(S); if (a.act === 'restore') FF.doAdvice(S, a); }
    }
    S.cash += 35; // average quiz reward
  }
  return S;
}
for (const c of cases) {
  const S = play(c, 1);
  const tier = c.tier; out.byTier[tier] = out.byTier[tier] || { w: 0, n: 0, core: 0 };
  out.byTier[tier].n++; out.byTier[tier].core += S.core;
  if (S.win) { out.win++; out.byTier[tier].w++; } else { out.lose++; out.fails.push(c.id + ' (' + tier + ', ' + S.main + ', wave ' + S.wave + ')'); }
  out.types[S.main] = (out.types[S.main] || 0) + 1;
}
for (const t in out.byTier) out.byTier[t].core = +(out.byTier[t].core / out.byTier[t].n).toFixed(1);
// weak player: buys only app servers
let weakWins = 0;
for (const c of cases.filter((c) => c.tier !== 'Training')) {
  const S = FF.newBattle(c); let g = 0;
  while (!S.over && g++ < 400) { const sl = FF.bestSlot(S, 'firewall'); if (sl && S.cash >= 50) FF.build(S, sl.i, 'firewall'); FF.startWave(S); let t = 0; while (S.running && t++ < 12000) FF.step(S); }
  if (S.win) weakWins++;
}
console.log(JSON.stringify({ win: out.win, lose: out.lose, byTier: out.byTier, types: out.types, weakFirewallOnlyWins: weakWins, fails: out.fails.slice(0, 30) }, null, 1));
