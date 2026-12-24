import { startEngine } from './glue.js';
import { PROGRAMS, LAYERS, T } from './words.js';
import { makeSound } from './sound.js';
import { connect } from './cloud.js';

const $ = (s) => document.querySelector(s);
const GOAL = 100, BEADS = 33, HOUR = 36e5, KEY = 'taza-zhurek', SHAPE = 2; // SHAPE: raise it when the order of the points of the heart changes, saved spots belong to one order
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const native = window.Native; // bridge: the Android app, or phone.js in the app on the Home Screen of an iPhone

// ---------------------------------------------------------------- what is remembered
const fresh = () => ({ v: 1, lang: /[?&]ru\b/.test(location.search) ? 'ru' : 'kk', sound: true, vib: true, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, vol: false, remind: true, prog: 'salah', pos: 0, wash: 0, top: 0, layer: 0, day: dayKey(), last: 0, days: {}, total: 0, hearts: 0, seen: false, mask: '', at: 0 });
let S = fresh();
const load = (o) => { if (o && o.v === 1) S = { ...fresh(), top: o.wash || 0, ...o }; };
for (const read of [() => localStorage.getItem(KEY), () => native?.kept?.()]) try { const o = JSON.parse(read()); if ((o?.total || 0) >= S.total) load(o); } catch {}
let dirty = false;
const save = (withMask) => {
  if (withMask && X) { S.mask = packMask(); S.shape = SHAPE; }
  const s = JSON.stringify(S);
  try { localStorage.setItem(KEY, s); } catch {}
  native?.keep?.(s);
  if (withMask) { dirty = false; plan(); link?.later(); }
};
const HEART = ['prog', 'pos', 'wash', 'top', 'layer', 'day', 'last', 'mask', 'shape'], KEPT = ['v', 'lang', 'seen', 'at', 'total', 'hearts', 'days', ...HEART];
const pick = (o, keys) => Object.fromEntries(keys.filter((k) => o[k] !== undefined).map((k) => [k, o[k]]));
let link = null, linked = -1; // the record shared by the devices of one person, and the moment of its last change
/** The person has changed something: of two records with the same number of words the later one is right. */
const changed = () => { S.at = Math.max(Date.now(), S.at + 1, linked + 1); };
/** What the store holds, or null; `sure`: it holds this now, not an old copy. */
function newer(o, sure) {
  let alone = !!S.total && !S.synced; try { alone &&= !JSON.parse(localStorage.getItem(KEY)).synced; } catch {}
  if (sure) S.synced = true; // from now on this device goes on from the common record, its own echo is not added again
  if (o?.v !== 1 || !(o.total >= 0)) return;
  linked = o.at || 0;
  if (alone) { // both devices counted on their own until today: nobody's words are lost
    if (!sure) return;
    const days = { ...S.days }; for (const k in o.days) days[k] = (days[k] || 0) + o.days[k];
    Object.assign(S, o.last > S.last ? pick(o, HEART) : {}, { days, total: S.total + o.total, hearts: S.hearts + o.hearts }); changed();
  } else if (o.total > S.total || (o.total === S.total && o.at > S.at)) Object.assign(S, pick(o, KEPT), { days: { ...o.days }, synced: true });
  else return;
  save();
  if (!X) return;
  newDay(); paint(); shownDone = S.pos; if (card) { card = 0; $('#card').hidden = true; $('#words').hidden = false; $('#foot').hidden = false; } texts(); layout();
}
function mine() {
  if (!S.seen || S.at <= linked) return null;
  if (X) { S.mask = packMask(); S.shape = SHAPE; }
  const at = S.at; return { body: JSON.parse(JSON.stringify(pick(S, KEPT))), done() { linked = Math.max(linked, at); } };
}
const t = () => T[S.lang];
const feel = () => document.documentElement.classList.toggle('still', !S.vib); // the iPhone ticks by itself, this turns it off
const program = () => PROGRAMS.find((p) => p.id === S.prog) || PROGRAMS[0];

let E, X; // engine and its functions
const packMask = () => {
  const n = X.cells(), f = new Uint8Array(E.mem(), X.flags(), n), b = new Uint8Array(Math.ceil(n / 8));
  for (let i = 0; i < n; i++) if (f[i]) b[i >> 3] |= 1 << (i & 7);
  let s = ''; for (let i = 0; i < b.length; i += 4096) s += String.fromCharCode(...b.subarray(i, i + 4096));
  return btoa(s);
};
const unpackMask = (s) => {
  try {
    const b = Uint8Array.from(atob(s), (c) => c.charCodeAt(0)), n = X.cells(); if (b.length !== Math.ceil(n / 8)) return false;
    const f = new Uint8Array(E.mem(), X.flags(), n); for (let i = 0; i < n; i++) f[i] = b[i >> 3] >> (i & 7) & 1; return true;
  } catch { return false; }
};

// ---------------------------------------------------------------- the place in the dhikr
/** Which words belong to word number `i` (0..99) and how it is counted. */
const place = (i) => {
  let from = 0;
  for (const s of program().steps) {
    if (i < from + s.n) {
      const k = i - from, size = s.n === 1 ? 1 : i >= 66 && s.n === 100 ? 34 : BEADS, start = s.n === 100 ? Math.min(2, Math.floor(i / BEADS)) * BEADS : 0;
      return { s, k, n: s.n, bead: k - start, size };
    }
    from += s.n;
  }
};

const sound = makeSound(), beads = $('#beads');
beads.innerHTML = Array.from({ length: BEADS }, (_, i) => `<circle cx="${6 + i * 10}" cy="${(6 + 25 * Math.sin(Math.PI * i / 32)).toFixed(1)}" r="3.9"/>`).join('') + '<circle cx="166" cy="42" r="6"/>';
const dots = [...beads.children];
const again = (el, c) => { el.classList.remove(c); void el.getBoundingClientRect(); el.classList.add(c); };

let shown = null, card = 0;
function words(anim) {
  const p = place(S.pos);
  if (p.s === shown && !anim) return;
  shown = p.s;
  const [tr, me] = p.s[S.lang], w = $('#words'), ar = w.querySelector('.ar');
  ar.textContent = p.s.ar; ar.classList.toggle('long', p.s.ar.length > 60);
  w.querySelector('.tr').textContent = tr; w.querySelector('.me').textContent = me;
  if (anim) again(w, 'next');
}
/** `done`: words said in this round, shown on the number and the beads. */
function counter(done, pop) {
  const p = place(Math.max(0, done - 1)), k = done ? p.k + 1 : 0, one = p.n === 1;
  const [b, s] = $('#num').children; b.textContent = one ? GOAL : k; s.textContent = t().of + (one ? GOAL : p.n);
  if (pop) again($('#num'), 'hit');
  const lit = !done ? 0 : one ? BEADS : Math.min(BEADS, Math.ceil((p.bead + 1) * BEADS / p.size));
  dots.forEach((d, i) => { const on = i < BEADS ? i < lit : one; if (d.classList.contains('on') !== on) d.classList.toggle('on', on); });
  if (pop && lit) again(dots[one ? BEADS : lit - 1], 'now');
  if (pop && lit === BEADS && p.bead + 1 === p.size) again(beads, 'full');
}
const today = () => { $('#today').textContent = S.days[S.day] || 0; };
let toastT; const toast = (s) => { const e = $('#toast'); e.textContent = s; e.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(() => e.classList.remove('on'), 2200); };
const buzz = (p, a = 90) => { if (!S.vib) return; if (native?.buzz) native.buzz(JSON.stringify(p), a); else navigator.vibrate?.(p); };

// ---------------------------------------------------------------- one dhikr
let shownDone = 0, touched = 0;
function count(x = -1, y = -1) {
  if (!X || sheet.open) return;
  sound.open(); touched = performance.now(); native?.awake?.();
  if (!S.seen) { if (touched - card > 900) begin(); return; }
  if (card && performance.now() - card > 1600) hideCard();
  const p = place(S.pos), light = S.wash >= GOAL, now = Date.now();
  X.tap(x, y);
  S.pos++; S.total++; S.last = now; S.days[S.day] = (S.days[S.day] || 0) + 1; dirty = true; changed();
  if (!light) S.wash++;
  S.top = S.wash;
  shownDone = S.pos;
  counter(shownDone, true); today();
  const rowEnd = p.bead + 1 === p.size;
  sound.tap((p.bead + 1) / p.size);
  if (S.pos >= GOAL) S.pos = 0;
  if (light) X.flow(S.pos === 0 ? 1 : S.pos / GOAL, 0);
  const whole = !light && S.wash === GOAL;
  if (whole) { S.hearts++; }
  else if (light && S.pos === 0) { X.finale(); setTimeout(() => X.flow(0.001, 0), 5200); }
  if (whole || (light && S.pos === 0)) buzz([40, 70, 40, 70, 120], 200); else if (rowEnd) { buzz([25, 50, 45], 150); sound.row(); } else buzz([14], 80);
  if (S.pos !== 0 && place(S.pos).s !== p.s) setTimeout(() => words(true), 260);
  save(whole); // every word is kept at once, the washed places a little later
}
function finale() {
  sound.finale();
  if (S.wash < GOAL || !$('#card').hidden) return;
  if (S.pos <= 3) showCard(); else { foot(); toast(t().cleanH); } // in the middle of a round the words stay in sight
}
function showCard() {
  card = performance.now();
  const c = $('#card'), q = t();
  c.querySelector('h1').textContent = q.cleanH; c.querySelector('.ar').textContent = T.kk.introAr; c.querySelector('.me').textContent = q.ayah;
  $('#bGo').textContent = q.next; c.querySelector('.hint').textContent = q.go; c.hidden = false; c.className = '';
  $('#words').hidden = true; $('#foot').hidden = true;
}
function hideCard() {
  card = 0; $('#card').hidden = true; $('#words').hidden = false; $('#foot').hidden = false; shown = null; words(true); foot();
}
function foot() {
  $('#bProg span').textContent = (program().short || program())[S.lang];
  $('#bNew').hidden = S.wash < GOAL; $('#bNew').textContent = t().next;
}
/** Dirt comes back: `falls` shows it coming down from above. */
function cover(layer, falls) {
  S.layer = layer; S.wash = S.top = 0; S.pos = 0; S.mask = ''; shownDone = 0; changed();
  if (X) { X.flow(-.1, falls ? 0 : 1); X.layer(layer, GOAL, 0, 0, falls ? 1 : 0); hideCard(); counter(0); today(); }
}
function newLayer() {
  cover((S.layer + 1) % LAYERS.length, true); save(); buzz([60], 60); toast(t().layer(S.layer + 1, LAYERS[S.layer][S.lang]));
}
function newDay() {
  // words said around midnight belong to the day that is ending
  if (S.day === dayKey() || Date.now() - S.last < 3 * HOUR) return;
  S.day = dayKey(); today();
  for (const k of Object.keys(S.days).sort().slice(0, -400)) delete S.days[k];
}

// ---------------------------------------------------------------- time without dhikr
const COVER = 3 * HOUR, CALL = 5 * HOUR; // without dhikr the heart is covered again in three hours, after five the phone calls
/** How many words of washing are still on the heart at the moment `at`. */
const left = (at) => Math.round(S.top * (1 - Math.min(1, Math.max(0, (at - S.last) / COVER))));
/** Dirt comes back little by little. `tell`: the person has just come in. */
function age(show, tell) {
  if (!S.seen || !S.last || !X) return;
  const now = Date.now(); if (S.last > now + HOUR) S.last = now; // the clock of the phone was set back
  const n = left(now); if (n >= S.wash || (n && S.wash - n < 8)) return; // small spots would look like holes
  if (S.wash >= GOAL) S.layer = (S.layer + 1) % LAYERS.length;
  S.wash = n; X.flow(-.1, show ? 0 : 1); X.soil(S.layer, n, show ? 1 : 0);
  if (!n) { S.pos = shownDone = 0; counter(0); } // a new heart begins a new round
  if (card) hideCard(); else foot();
  if (tell) toast(t().soiled);
  save(true);
}
/** One message when nobody came for five hours. At night the phone keeps silent until seven. */
function plan() {
  if (!native?.remind) return;
  if (!S.remind || !S.seen || !S.last) return native.remind('');
  const d = new Date(S.last + CALL), h = d.getHours(), [title, text] = t().call;
  if (h >= 23) d.setDate(d.getDate() + 1);
  if (h >= 23 || h < 7) d.setHours(7, 0, 0, 0);
  if (d.getTime() <= Date.now()) return native.remind(''); // that message has already come
  native.remind(JSON.stringify({ at: d.getTime(), title, text, pic: S.top >= GOAL ? (S.layer + 1) % LAYERS.length : S.layer }));
}
const streak = () => {
  let n = 0; const d = new Date(`${S.day}T12:00`);
  if ((S.days[dayKey(d)] || 0) < GOAL) d.setDate(d.getDate() - 1);
  while ((S.days[dayKey(d)] || 0) >= GOAL) { n++; d.setDate(d.getDate() - 1); }
  return n;
};

// ---------------------------------------------------------------- sheets
const sheet = $('#sheet'), body = $('#body');
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const show = (html) => { body.innerHTML = html; body.scrollTop = 0; if (!sheet.open) sheet.showModal(); };
sheet.addEventListener('click', (e) => { if (e.target === sheet) sheet.close(); });
const closeRow = () => `<button class="row" data-a="close" type="button" style="justify-content:center">${t().close}</button>`;
const pages = {
  prog() {
    show(`<h2>${t().choose}</h2>` + PROGRAMS.map((p) => `<button class="item${p.id === S.prog ? ' on' : ''}" data-p="${p.id}" type="button"><b>${esc(p[S.lang])}</b><span class="ar" lang="ar" dir="rtl">${p.steps.slice(0, 3).map((s) => s.ar).join('، ')}</span><span class="why">${esc(p.why[S.lang])}</span></button>`).join('') + closeRow());
  },
  stat() {
    const q = t(), d = new Date(`${S.day}T12:00`), week = Array.from({ length: 7 }, (_, i) => { const x = new Date(d); x.setDate(d.getDate() - 6 + i); return [q.days[x.getDay()], S.days[dayKey(x)] || 0]; }), top = Math.max(GOAL, ...week.map((w) => w[1]));
    const f = (n) => n.toLocaleString('ru-RU');
    show(`<h2>${q.stats}</h2><div class="figs"><p><b>${f(S.days[S.day] || 0)}</b><span>${q.sToday}</span></p><p><b>${f(S.total)}</b><span>${q.sAll}</span></p><p><b>${f(S.hearts)}</b><span>${q.sHearts}</span></p><p><b>${f(streak())}</b><span>${q.sRow}</span></p></div><div class="week">${week.map(([n, v], i) => `<div class="${i === 6 ? 't' : ''}">${v || ''}<i style="height:${Math.round(v / top * 82)}px"></i>${n}</div>`).join('')}</div>` + closeRow());
  },
  auto() { show(`<h2>${t().autoH}</h2><p>${t().autoP}</p><button class="main wide" data-a="auto" type="button">${t().autoGo}</button>` + closeRow()); },
  set() {
    const q = t(), sw = (k) => `<button class="row" role="switch" aria-checked="${!!S[k]}" data-s="${k}" type="button">${q[k]}<span class="sw"></span></button>`;
    show(`<h2>${q.settings}</h2><div class="row">${q.lang}<span class="seg"><button data-l="kk" class="${S.lang === 'kk' ? 'on' : ''}" type="button">Қазақша</button><button data-l="ru" class="${S.lang === 'ru' ? 'on' : ''}" type="button">Русский</button></span></div>${sw('sound')}${sw('vib')}${native?.volume ? sw('vol') : ''}${native?.remind ? `<button class="row" role="switch" aria-checked="${S.remind && native.notes() === 'on'}" data-a="note" type="button">${q.remind}<span class="sw"></span></button>${native.autostart?.() === 'off' ? `<button class="row" data-a="auto" type="button">${q.auto}</button>` : ''}` : ''}${sw('calm')}<button class="row" data-a="again" type="button">${q.again}</button>${closeRow()}<p class="note">${q.rule}</p><p class="note">${q.note}</p><p class="note">${q.credit}</p>`);
  },
};
body.addEventListener('click', (e) => {
  const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
  if (d.a === 'close') sheet.close();
  if (d.a === 'note') {
    S.remind = !(S.remind && native.notes() === 'on');
    if (S.remind) { if (native.notes() === 'on') native.sample(...t().sample, S.layer); else native.askNotes(); }
    b.setAttribute('aria-checked', S.remind && native.notes() === 'on');
  }
  if (d.a === 'auto') native.openAutostart();
  if (d.a === 'again') { cover(S.layer, true); sheet.close(); }
  if (d.p) { if (d.p !== S.prog) { S.prog = d.p; S.pos = 0; shownDone = 0; counter(0); changed(); } if (card) hideCard(); words(true); foot(); sheet.close(); }
  if (d.l) { S.lang = d.l; texts(); pages.set(); }
  if (d.s) { S[d.s] = !S[d.s]; b.setAttribute('aria-checked', S[d.s]); X.calm(S.calm ? 1 : 0); native?.volume?.(S.vol); if (d.s === 'vib') { feel(); buzz([30], 120); } if (d.s === 'sound') { sound.open(); if (!S.sound) setTimeout(() => sound.rest(), 60); } }
  save(true);
});
$('#bStat').onclick = pages.stat; $('#bSet').onclick = pages.set; $('#bProg').onclick = pages.prog; $('#bNew').onclick = newLayer;
$('#bLang').onclick = () => { S.lang = S.lang === 'kk' ? 'ru' : 'kk'; texts(); layout(); };
const begin = () => { S.seen = true; changed(); save(true); hideCard(); who(); if (S.remind) native?.askNotes?.(); };
$('#bGo').onclick = () => { sound.open(); S.seen ? newLayer() : begin(); };

function intro() {
  const c = $('#card'), q = t(); card = performance.now();
  c.querySelector('h1').textContent = q.introH; c.querySelector('.ar').textContent = ''; c.querySelector('.me').textContent = q.intro; $('#bGo').textContent = q.start; c.querySelector('.hint').textContent = q.introHint;
  c.hidden = false; $('#words').hidden = true; $('#foot').hidden = true;
}
/** Until the first dhikr there is nothing to count yet: the other language stands in the corner instead of the number. */
const who = () => { $('#bLang').hidden = S.seen; $('#bStat').hidden = !S.seen; $('#bLang').textContent = S.lang === 'kk' ? 'Русский' : 'Қазақша'; };
function texts() {
  feel(); document.documentElement.lang = S.lang; document.title = 'Таза жүрек'; document.querySelector('[data-t]').textContent = t().today; $('#bSet').ariaLabel = t().settings; $('#hit').ariaLabel = t().choose;
  shown = null; words(false); counter(shownDone); foot(); today(); who();
  if (!S.seen) intro(); else if (card) showCard();
}

// ---------------------------------------------------------------- touch and keys
const hit = $('#hit'), live = new Map();
hit.addEventListener('pointerdown', (e) => {
  if (e.button) return;
  if (e.pointerType !== 'touch') { e.preventDefault(); hit.setPointerCapture?.(e.pointerId); } // a finger is captured by itself, and the iPhone gives its tick only for an untouched tap
  live.set(e.pointerId, [e.clientX, e.clientY, 0]); count((e.clientX - box.left) / box.width, (e.clientY - box.top) / box.height);
});
hit.addEventListener('pointermove', (e) => {
  const p = live.get(e.pointerId); if (!p || !X) return;
  const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[2] += Math.hypot(dx, dy); p[0] = e.clientX; p[1] = e.clientY;
  if (p[2] > 14) X.drag(dx * .0075, dy * .005);
});
const up = (e) => { if (live.delete(e.pointerId) && !live.size) X?.release(); };
hit.addEventListener('pointerup', up); hit.addEventListener('pointercancel', up);
addEventListener('contextmenu', (e) => e.preventDefault());
for (const k of ['touchend', 'click']) addEventListener(k, () => { if (S.seen) sound.open(); }, { capture: true, passive: true }); // Safari lets sound begin only when the finger goes up
addEventListener('keydown', (e) => { if (e.repeat || sheet.open || e.target.closest?.('button') || (e.code !== 'Space' && e.code !== 'Enter')) return; e.preventDefault(); count(); });

// ---------------------------------------------------------------- picture
const view = $('#view');
let box = { left: 0, top: 0, width: innerWidth, height: innerHeight }; // where the picture is
let scale = 1, frames = 0, spent = 0, before = 0, rest = 0;
/** A slower phone gets a slightly coarser picture instead of a slower one. */
function pace(dt, now) {
  frames++; spent += dt; if (frames < 45) return;
  const avg = spent / frames, was = before; frames = spent = before = 0;
  if (now < rest) return;
  if (was && avg > was * .93) { scale = Math.min(1, scale * 1.25); rest = now + 30000; } // did not help: the phone itself holds the speed down, as when saving battery
  else if (avg > .0205 && scale > .5) { before = avg; scale *= .8; }
  else return;
  S.scale = scale; layout();
}
function layout() {
  box = view.getBoundingClientRect();
  const d = Math.min(devicePixelRatio || 1, 2), w = Math.round(box.width * d), h = Math.round(box.height * d);
  if (view.width !== w || view.height !== h) { view.width = w; view.height = h; }
  X.resize(w, h, scale);
  const top = $('#num').getBoundingClientRect().bottom, low = $('#low').getBoundingClientRect(), bottom = S.seen && !card ? beads.getBoundingClientRect().top : Math.max(low.top, innerHeight * .5);
  const a = top + 2, b = Math.max(bottom - 2, a + 120);
  want = [((a + b) / 2 + 3 - box.top) / box.height, (b - a) / box.height * .92];
}
let want = [.4, .5], have = null;
/** The Android app tells how high its system bars are. */
const insets = () => { const [a, b] = (native?.insets?.() || '0 0').split(' '), r = document.documentElement.style; r.setProperty('--st', a + 'px'); r.setProperty('--sb', b + 'px'); if (X) layout(); };
/** Answer of the person to the question of Android about notifications. */
const noted = (yes) => {
  if (yes) plan();
  const asleep = yes && native.autostart?.() === 'off';
  if (asleep && !S.autoTold) { S.autoTold = true; save(); pages.auto(); }
  else if (sheet.open && body.querySelector('[data-a=note]')) pages.set();
  else if (!asleep && body.querySelector('.wide[data-a=auto]')) sheet.close();
};
const back = () => { const o = sheet.open; if (o) sheet.close(); return o; };
// light words on the dark sky, dark words on the morning sky; they change over where both read equally well
let inkNow = -1, inkTo = -1, inkSet = '';
function ink(k, dt) {
  const to = k > .65 ? 1 : 0; if (to !== inkTo) { inkTo = to; native?.bars?.(to === 1); }
  inkNow = inkNow < 0 ? to : inkNow + (to - inkNow) * (1 - Math.exp(-9 * dt));
  const c = [255, 255, 255].map((a, i) => Math.round(a + ([58, 18, 20][i] - a) * inkNow)).join(' ');
  if (c !== inkSet) { inkSet = c; const r = document.documentElement.style; r.setProperty('--ink', c); r.setProperty('--bead', inkNow > .5 ? '217 43 58' : '255 196 110'); }
}
let last = 0, maskAt = 0;
export function frame(dt) {
  X.step(dt);
  const n = X.events_len();
  if (n) {
    const ev = new Float32Array(E.mem(), X.events(), n * 4).slice(); X.events_clear();
    for (let i = 0; i < n; i++) { if (ev[i * 4] === 2) finale(); else if (ev[i * 4] === 3 && S.sound && S.seen) sound.beat(ev[i * 4 + 1] * Math.max(0, 1 - (performance.now() - touched) / 15000)); }
  }
  have ??= want.slice(); const e = 1 - Math.exp(-5 * dt); have = have.map((v, i) => v + (want[i] - v) * e); X.place(have[0], have[1]);
  ink(X.clean(), dt); X.draw();
}
function loop(now) {
  requestAnimationFrame(loop);
  if (document.hidden) return;
  const dt = (now - last) / 1000; last = now;
  if (dt > 0 && dt < .2) pace(dt, now);
  frame(Math.min(dt, .05));
  if (dirty && now - maskAt > 4000) { maskAt = now; save(true); }
}
new ResizeObserver(() => X && layout()).observe($('#low'));
addEventListener('resize', () => X && layout());
document.addEventListener('visibilitychange', () => { if (document.hidden) { save(true); link?.send(); sound.rest(); } else { newDay(); age(true, true); last = performance.now(); if (S.sound && S.seen) sound.open(); } });
addEventListener('pagehide', () => { save(true); link?.send(); });

view.addEventListener('webglcontextlost', (e) => { e.preventDefault(); save(true); }); view.addEventListener('webglcontextrestored', () => location.reload());

/** The engine gets the heart as it is remembered, then the time that has passed since. */
function paint() {
  const masked = S.mask && S.shape === SHAPE && unpackMask(S.mask); X.layer(S.layer, GOAL, S.wash, masked ? 1 : 0, 0);
  X.flow(S.wash >= GOAL && S.pos ? S.pos / GOAL : -.1, 1); age(true, true);
}

// ---------------------------------------------------------------- start
const s0 = sound.open, silent = () => {}; sound.open = () => (S.sound ? s0() : silent());
async function start(kept) {
  load(kept?.state);
  const found = connect(newer, mine).then((l) => { link = l; return l?.first; }).catch(() => {});
  try { E = await startEngine(view, 'heart.wasm', location.hash === '#test'); } catch (e) { console.error(e); $('#wait').textContent = t().fail; return; }
  const x = E.x; x.calm(S.calm ? 1 : 0);
  if (!S.seen) await Promise.race([found, new Promise((r) => setTimeout(r, 2500))]); // a new device: the heart may be known already
  X = x; newDay(); insets(); native?.volume?.(S.vol); shownDone = S.pos; texts();
  paint(); plan(); setInterval(() => document.hidden || age(true), 30000);
  scale = Math.min(1, (S.scale || 1) * 1.25); layout(); have = want.slice(); X.place(have[0], have[1]); frame(.016);
  $('#wait').classList.add('off'); setTimeout(() => $('#wait').remove(), 600);
  window.app = { S, X, frame, count, layout, insets, back, noted, age, plan, left, newer, toast, words: t };
  if (location.hash === '#test') return;
  requestAnimationFrame((n) => { last = n; loop(n); });
}
const hot = window.claude?.hot;
hot?.snapshot?.(() => { if (X) { S.mask = packMask(); S.shape = SHAPE; } return { state: S }; });
hot?.ready ? hot.ready(start) : start(hot?.data);
