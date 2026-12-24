// Quiet sounds made on the spot: a drop of water, a soft heartbeat, a run of drops. No noise and no instruments.
export function makeSound() {
  let ac, out, wet;
  const open = () => {
    if (ac) { if (ac.state !== 'running') ac.resume().catch(() => {}); return; } // `interrupted` after a call on the iPhone
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    ac = new A({ latencyHint: 'interactive' });
    const lim = ac.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 5; lim.attack.value = .003; lim.release.value = .18; lim.connect(ac.destination);
    out = ac.createGain(); out.gain.value = .75; out.connect(lim);
    // a little room around the drops
    wet = ac.createGain(); wet.gain.value = .30;
    const d = ac.createDelay(1), f = ac.createBiquadFilter(), g = ac.createGain(); d.delayTime.value = .17; f.type = 'lowpass'; f.frequency.value = 1500; g.gain.value = .34;
    wet.connect(d); d.connect(f); f.connect(g); g.connect(d); f.connect(out);
  };
  const tone = (t, f0, f1, up, len, vol, echo) => {
    const o = ac.createOscillator(), g = ac.createGain();
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + up);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + .004); g.gain.exponentialRampToValueAtTime(.0004, t + len);
    o.connect(g); g.connect(out); if (echo) g.connect(wet); o.start(t); o.stop(t + len + .02);
  };
  const drop = (t, k, vol) => { const f = 360 * 2 ** (k * .95) * (1 + (Math.random() - .5) * .03); tone(t, f, f * 1.75, .055, .17, vol, true); };
  const thump = (t, vol) => tone(t, 82, 44, .09, .20, vol, false);
  const ok = () => ac && ac.state === 'running';
  return {
    open,
    /** k: place in the string of beads, 0..1 */
    tap(k) { if (!ok()) return; const t = ac.currentTime; thump(t, .50); drop(t + .008, k, .20); },
    beat(s) { if (!ok()) return; const t = ac.currentTime + .05; thump(t, .16 * s); tone(t + .20, 96, 58, .07, .15, .10 * s, false); },
    row() { if (!ok()) return; const t = ac.currentTime; for (let i = 0; i < 6; i++) drop(t + .06 + i * .062, .35 + i * .15, .15 - i * .012); },
    finale() {
      if (!ok()) return; const t = ac.currentTime; tone(t, 74, 36, .5, 1.5, .75, false);
      for (let i = 0; i < 18; i++) drop(t + .10 + i * .075 + i * i * .003, .1 + (i % 6) * .16 + Math.floor(i / 6) * .22, .16 * (1 - i / 24));
    },
    rest() { ac?.suspend?.(); },
  };
}
