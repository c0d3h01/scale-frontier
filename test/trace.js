global.window = global;
for (const f of ['sd1', 'sd2', 'sd3']) require('../www/js/' + f + '.js');
const FF = require('../www/js/engine.js');
const c = window.CASES.find((x) => x.id === process.argv[2]);
const S = FF.newBattle(c);
console.log(c.tier, c.attack, 'main', S.main, S.second, S.third, 'paths', S.map.paths.length, 'slots', S.map.slots.length, 'cash', S.cash, 'unlocked', S.unlocked.join(','));
let g = 0;
while (!S.over && g++ < 20) {
  const acts = [];
  for (let k = 0; k < 12; k++) { const a = FF.advise(S); if (a.act === 'wave') break; const e = FF.doAdvice(S, a); acts.push(a.act + ':' + (a.type || a.slot) + (e ? '!' + e : '')); if (e) break; }
  const wt = FF.waveTypes(S, S.wave);
  const core0 = S.core; FF.startWave(S); let t = 0; const leaks = {};
  S.events.length = 0;
  while (S.running && t++ < 12000) { FF.step(S); for (const ev of S.events) if (ev.k === 'hit') leaks[ev.type] = (leaks[ev.type] || 0) + ev.dmg; S.events.length = 0; if (t % 30 === 0) { const a = FF.advise(S); if (a.act === 'restore') FF.doAdvice(S, a); } }
  console.log('w' + S.wave, JSON.stringify(wt), 'acts', acts.join(' '), '| core', core0, '->', S.core, 'leaks', JSON.stringify(leaks), 'cash', S.cash, 'towers', Object.values(S.towers).map((t) => t.type[0] + t.lv).join(''));
  S.cash += 35;
}
console.log(S.win ? 'WIN' : 'LOSE');
