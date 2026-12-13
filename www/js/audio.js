// Firewall Frontier: chiptune sound effects and music, synthesized with WebAudio (no audio files).
(function () {
  'use strict';
  let ac = null, master = null, musicGain = null, musicTimer = null, step = 0, nextT = 0, song = 0;
  const A = { sfxOn: true, musicOn: true };
  function ctx() {
    if (!ac) {
      try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
      master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
      musicGain = ac.createGain(); musicGain.gain.value = 0.16; musicGain.connect(master);
    }
    if (ac.state === 'suspended') ac.resume();
    return ac;
  }
  function tone(f, d, type, vol, slide, when, dest) {
    const c = ctx(); if (!c) return;
    const t = when || c.currentTime;
    const o = c.createOscillator(), g = c.createGain();
    o.type = type || 'square'; o.frequency.setValueAtTime(f, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, slide), t + d);
    g.gain.setValueAtTime(vol || 0.2, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    o.connect(g); g.connect(dest || master); o.start(t); o.stop(t + d + 0.02);
  }
  function noise(d, vol) {
    const c = ctx(); if (!c) return;
    const b = c.createBuffer(1, Math.floor(c.sampleRate * d), c.sampleRate), a = b.getChannelData(0);
    for (let i = 0; i < a.length; i++) a[i] = (Math.random() * 2 - 1) * (1 - i / a.length);
    const s = c.createBufferSource(), g = c.createGain(); s.buffer = b; g.gain.value = vol || 0.2; s.connect(g); g.connect(master); s.start();
  }
  const FX = {
    jump: () => tone(380, 0.12, 'square', 0.12, 760),
    land: () => tone(120, 0.05, 'triangle', 0.15),
    chip: () => { tone(988, 0.06, 'square', 0.12); setTimeout(() => tone(1319, 0.1, 'square', 0.12), 60); },
    die: () => { noise(0.25, 0.25); tone(300, 0.35, 'sawtooth', 0.15, 60); },
    spring: () => tone(220, 0.25, 'square', 0.14, 1200),
    stomp: () => { tone(500, 0.08, 'square', 0.15, 150); noise(0.06, 0.15); },
    crumble: () => noise(0.12, 0.12),
    shake: () => tone(90, 0.1, 'triangle', 0.1),
    pop: () => tone(1200, 0.05, 'square', 0.1, 400),
    hook: () => tone(900, 0.18, 'triangle', 0.1, 200),
    term: () => { tone(660, 0.08, 'square', 0.1); setTimeout(() => tone(880, 0.08, 'square', 0.1), 80); },
    gate: () => { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.1, 'square', 0.1), i * 70)); },
    right: () => { [659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'square', 0.12), i * 80)); },
    wrong: () => { tone(200, 0.25, 'sawtooth', 0.14, 120); },
    win: () => { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.14, 'square', 0.12), i * 110)); },
    alarm: () => { for (let i = 0; i < 3; i++) setTimeout(() => tone(880, 0.15, 'sawtooth', 0.1, 440), i * 220); },
    killswitch: () => { [784, 659, 523, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'square', 0.12), i * 90)); },
    troll: () => { [400, 300, 200].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'square', 0.12), i * 90)); },
    wake: () => tone(150, 0.3, 'sawtooth', 0.12, 400),
    boom: () => { noise(0.4, 0.3); tone(100, 0.4, 'sawtooth', 0.2, 40); },
    splash: () => {},
    crush: () => { tone(70, 0.3, 'square', 0.12, 110); noise(0.2, 0.08); },
    slam: () => { noise(0.3, 0.35); tone(80, 0.3, 'triangle', 0.25, 35); },
    tap: () => tone(600, 0.04, 'square', 0.08),
  };
  A.play = (name) => { if (!A.sfxOn) return; const f = FX[name]; if (f) try { f(); } catch (e) { /* audio can fail on some devices */ } };

  // music: a short loop per song; bass + arpeggio
  const SONGS = [
    { bpm: 132, bass: [45, 45, 52, 52, 48, 48, 50, 52], arp: [0, 7, 12, 7] },     // calm
    { bpm: 146, bass: [45, 48, 50, 52, 45, 48, 55, 52], arp: [0, 3, 7, 12] },     // tense
    { bpm: 158, bass: [40, 40, 43, 45, 40, 40, 47, 45], arp: [0, 7, 10, 12] },    // urgent
  ];
  const mf = (n) => 440 * Math.pow(2, (n - 69) / 12);
  function schedule() {
    const c = ctx(); if (!c) return;
    const S = SONGS[song];
    const spb = 60 / S.bpm / 2;
    while (nextT < c.currentTime + 0.2) {
      const bar = Math.floor(step / 8) % S.bass.length;
      const b = S.bass[bar];
      if (step % 2 === 0) tone(mf(b), spb * 1.6, 'triangle', 0.5, 0, nextT, musicGain);
      tone(mf(b + 24 + S.arp[step % 4]), spb * 0.7, 'square', 0.13, 0, nextT, musicGain);
      if (step % 4 === 2) { tone(mf(b + 36), spb * 0.4, 'square', 0.05, 0, nextT, musicGain); }
      nextT += spb; step++;
    }
  }
  A.music = (which) => {
    A.stopMusic();
    if (!A.musicOn) return;
    const c = ctx(); if (!c) return;
    song = which || 0; step = 0; nextT = c.currentTime + 0.05;
    musicTimer = setInterval(schedule, 60); schedule();
  };
  A.stopMusic = () => { if (musicTimer) clearInterval(musicTimer); musicTimer = null; };
  A.unlock = () => ctx();
  window.Sfx = A;
})();
