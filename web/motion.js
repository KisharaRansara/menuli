// Everything in the app that moves from JavaScript. Tapped things are mostly CSS (motion.css); this is for what has to follow
// a finger, keep its speed, or know where it came from. Presets: springs.js.
const { P, spring, settle } = window.springs, root = document.documentElement;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
export const reduced = () => calm.matches;

// ── springs on elements ──
// x, y, scale and opacity of an element, moved by springs. They run on the graphics thread (Web Animations), so a busy
// page doesn't make them stutter. A new one starts from where the element is right now, at the speed it has right now.
const live = new WeakMap(), liveB = new WeakMap(), on = (pseudo) => (pseudo ? liveB : live); // element (or its ::before) → { a: the animation, t0, tracks: { x: { to, s } … } }
const REST = { x: 0, y: 0, top: 0, scale: 1, sx: 1, sy: 1, opacity: 1 }, EPS = { x: .3, y: .3, top: .3, scale: .0015, sx: .0015, sy: .0015, opacity: .01 };
const px = (n) => `${n.toFixed(2)}px`, num = (n) => n.toFixed(4);
function frame(k, at) {
  const o = {};
  if ("x" in k || "y" in k) o.translate = `${px(at("x"))} ${px(at("y"))}`;
  if ("top" in k) o.top = px(at("top"));
  if ("scale" in k) o.scale = num(at("scale")); else if ("sx" in k || "sy" in k) o.scale = `${num(at("sx"))} ${num(at("sy"))}`;
  if ("opacity" in k) o.opacity = num(Math.max(0, Math.min(1, at("opacity"))));
  return o;
}
// where it is now and how fast it moves (in units per second)
export function now(el, key, pseudo) {
  const l = on(pseudo).get(el), tr = l?.tracks[key]; if (!tr) return { x: REST[key], v: 0 };
  const t = Math.min(l.T, (performance.now() - l.t0) / 1000); return { x: tr.to + tr.s.at(t), v: l.T <= t ? 0 : tr.s.v(t) };
}
// spring(el, { x: 0 }, { preset, from: { x: 120 }, v: { x: -900 }, hold, pseudo }): hold keeps the end position until the next one
export function move(el, to, { preset = "screen", from = {}, v = {}, hold = false, pseudo, delay = 0 } = {}) {
  if (!el?.animate) return Promise.resolve();
  const map = on(pseudo), was = map.get(el), all = { ...to };
  for (const k in was?.tracks) if (!(k in all)) { all[k] = was.tracks[k].to; if (all[k] !== REST[k]) hold = true; } // carry on with what was still on its way
  if (reduced() && !hold) { stop(el, pseudo); return Promise.resolve(); }
  const tracks = {}; let T = 0;
  for (const k in all) {
    const c = now(el, k, pseudo), x0 = from[k] ?? c.x, s = spring(P[preset], x0 - all[k], v[k] ?? (k in from ? 0 : c.v));
    tracks[k] = { to: all[k], s }; T = Math.max(T, settle(s, Math.abs(x0 - all[k]) + Math.abs(v[k] ?? 0) * .05, EPS[k]));
  }
  if (reduced()) T = .001;
  const n = Math.max(2, Math.ceil(T * 60)), kf = []; for (let i = 0; i <= n; i++) kf.push(frame(tracks, (k) => (tracks[k] ? tracks[k].to + (i === n ? 0 : tracks[k].s.at(T * i / n)) : REST[k])));
  const a = el.animate(kf, { duration: T * 1000, delay, easing: "linear", fill: hold ? "both" : "backwards", ...(pseudo && { pseudoElement: pseudo }) });
  was?.a.cancel(); const l = { a, tracks, T, t0: performance.now() + delay }; map.set(el, l);
  return a.finished.then(() => { if (map.get(el) === l && !hold) map.delete(el); }, () => {});
}
export function stop(el, pseudo) { const m = on(pseudo), l = m.get(el); if (l) { m.delete(el); l.a.cancel(); } }
// a position set directly, while a finger holds it
export function put(el, vals) { stop(el); const o = frame(vals, (k) => vals[k] ?? REST[k]); for (const k in o) el.style[k] = o[k]; }
export function free(el) { el.style.translate = el.style.scale = el.style.opacity = ""; }
// past a limit things still follow, but less and less
export const rubber = (d, size = innerWidth) => Math.sign(d) * (1 - 1 / (Math.abs(d) * .55 / size + 1)) * size;

// ── haptics: three levels and two patterns, only where something really happened ──
const BUZZ = { tick: 6, tap: 10, firm: 18, yes: [12, 50, 24], no: [30, 40, 30] };
export const haptic = (k) => { try { navigator.vibrate?.(BUZZ[k]); } catch {} };

// ── pressing: starts with the touch itself, springs back with the speed it has ──
const CAN = "button, .btn, .who, .link-btn, .avatar-edit, .sq, .call-pip, .irow, .mrow, .quote, .msg:not(.ping-row) .bubble, [role=button]", NOT = ":disabled, .watch-grow, .rec-wave, .list-grip, .lightbox img";
export const last = { x: 0, y: 0, t: -1e9, el: null }; // the last touch: where new things grow from
let held = null;
const depth = (el) => { const w = el.offsetWidth || 40, h = el.offsetHeight || 40, m = Math.max(w, h); return m <= 64 ? .9 : m <= 300 ? .96 : .98; }; // big things give less, or they'd seem to jump
function down(e) {
  if (e.button) return; Object.assign(last, { x: e.clientX, y: e.clientY, t: performance.now(), el: e.target });
  let el = e.target.closest?.(CAN); if (!el || el.matches(NOT)) return;
  const bubble = el.classList.contains("bubble"); if (bubble && (e.pointerType !== "touch" || root.classList.contains("win"))) return;
  if (el.classList.contains("sq")) el = el.querySelector(".pc") || el;
  if (held) up();
  held = { el, id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), touch: e.pointerType === "touch" };
  // a held message sinks in slowly until its menu opens
  move(el, { scale: bubble ? .95 : depth(el) }, { preset: bubble ? "screen" : "press", hold: true });
}
function up() {
  const h = held; if (!h) return; held = null;
  const go = () => { if (held?.el !== h.el) move(h.el, { scale: 1 }, { preset: "pop" }); }, left = 70 - (performance.now() - h.t);
  left > 0 ? setTimeout(go, left) : go(); // a very quick tap still shows
}
addEventListener("pointerdown", down, { capture: true, passive: true });
addEventListener("pointerup", up, { capture: true, passive: true }); addEventListener("pointercancel", up, { capture: true, passive: true });
addEventListener("pointermove", (e) => { if (held && e.pointerId === held.id && Math.hypot(e.clientX - held.x, e.clientY - held.y) > (held.touch ? 9 : 40)) up(); }, { capture: true, passive: true });
addEventListener("keydown", (e) => { if ((e.key === "Enter" || e.key === " ") && !e.repeat && document.activeElement?.matches("button, .btn, [role=button]")) { const el = document.activeElement; move(el, { scale: 1 }, { preset: "pop", from: { scale: depth(el) } }); } }, true);

// ── things grow out of what was touched ──
const box = (el) => { let x = 0, y = 0; for (let n = el; n; n = n.offsetParent) { x += n.offsetLeft - (n === el ? 0 : n.scrollLeft); y += n.offsetTop - (n === el ? 0 : n.scrollTop); } return { left: x, top: y, width: el.offsetWidth, height: el.offsetHeight }; }; // where it will be, whatever is moving now
export function growFrom(el, src) {
  const fresh = performance.now() - last.t < 1500, r = src?.getBoundingClientRect?.(), x = r ? r.left + r.width / 2 : fresh ? last.x : innerWidth / 2, y = r ? r.top + r.height / 2 : fresh ? last.y : innerHeight;
  const b = box(el); el.style.transformOrigin = `${Math.round(x - b.left)}px ${Math.round(y - b.top)}px`;
}
export function growers(ids) {
  const seen = new MutationObserver((list) => { for (const m of list) { const el = m.target, hid = el.classList.contains("hidden"); if (hid !== /\bhidden\b/.test(m.oldValue || "") && !hid) growFrom(el); } });
  for (const id of ids) { const el = document.getElementById(id); if (el) seen.observe(el, { attributeFilter: ["class"], attributeOldValue: true }); }
}

// ── one picture that travels between two places ──
const trips = new Map(); // name → { g: the travelling copy, to }
export function travel(name, from, to, { radius, preset = "screen", hide } = {}) { // hide: the place it leaves
  const going = trips.get(name), a = going ? going.g.getBoundingClientRect() : from?.width ? from : from?.getBoundingClientRect?.();
  going?.end(); if (reduced() || !to || !a?.width) return;
  const b = box(to); if (!b.width || b.top < -b.height || b.top > innerHeight) return;
  const g = to.cloneNode(true); g.removeAttribute("id"); g.removeAttribute("data-av"); g.className += " traveller"; const cs = getComputedStyle(to);
  Object.assign(g.style, { left: px(b.left), top: px(b.top), width: px(b.width), height: px(b.height), fontSize: cs.fontSize, borderRadius: radius || cs.borderRadius, background: cs.background });
  document.body.append(g); to.classList.add("away"); hide?.classList.add("away");
  const end = () => { if (trips.get(name)?.g === g) trips.delete(name); g.remove(); to.classList.remove("away"); hide?.classList.remove("away"); };
  trips.set(name, { g, end });
  move(g, { x: 0, y: 0, scale: 1 }, { preset, from: { x: a.left + a.width / 2 - b.left - b.width / 2, y: a.top + a.height / 2 - b.top - b.height / 2, scale: a.width / b.width } }).then(end);
}

// ── small changes of state ──
// a number or short text rolls over to the next one
export function roll(el, text, up_ = true) {
  text = String(text); if (el.textContent === text) return; const had = el.textContent !== ""; el.textContent = text; el.classList.add("rolls");
  if (had && text) move(el, { y: 0, opacity: 1 }, { preset: "pop", from: { y: up_ ? 9 : -9, opacity: 0 } });
}
// an icon turns into another one
export function morph(el, html) {
  if (el.dataset.ic === html) return; el.dataset.ic = html; const old = el.firstElementChild;
  if (!old || reduced()) { el.innerHTML = html; return; }
  const g = old.cloneNode(true); g.classList.add("ic-old");
  const o = old.getBoundingClientRect(), p = el.getBoundingClientRect(), k = el.offsetWidth / (p.width || 1) || 1; g.style.left = px((o.left - p.left) * k); g.style.top = px((o.top - p.top) * k);
  el.innerHTML = html; el.append(g); move(g, { scale: .4, opacity: 0 }, { preset: "press", from: { scale: 1, opacity: 1 }, hold: true }).then(() => g.remove());
  move(el.firstElementChild, { scale: 1, opacity: 1 }, { preset: "pop", from: { scale: .4, opacity: 0 } });
}
export const enter = (els, { y = 14, step = 26, max = 9, preset = "screen", x = 0, scale = 1 } = {}) => [...els].slice(0, 24).forEach((el, i) => move(el, { y: 0, x: 0, opacity: 1, ...(scale !== 1 && { scale: 1 }) }, { preset, from: { y, x, opacity: 0, ...(scale !== 1 && { scale }) }, delay: Math.min(i, max) * step }));
export const pop = (el, from = .6, preset = "pop") => el && move(el, { scale: 1 }, { preset, from: { scale: from } });
// squash, stretch, settle: for the moments that deserve it
export const cheer = (el) => { if (!el || reduced()) return; move(el, { sx: 1, sy: 1 }, { preset: "joy", from: { sx: 1.25, sy: .72 }, v: { sx: -4, sy: 5 } }); };
export function shake(el) { haptic("no"); if (el) move(el, { x: 0 }, { preset: "joy", from: { x: 0 }, v: { x: 620 } }); }

// the highlight of a row of tabs slides to the one you picked (it's the ::before of the chosen button)
const lit = new WeakMap();
export function glide(row, on = ".on") {
  const look = (first) => {
    const b = row.querySelector(on), was = lit.get(row); if (!b || !b.offsetWidth) return; const r = { x: b.offsetLeft, y: b.offsetTop, w: b.offsetWidth, b };
    if (was && !first && (was.x !== r.x || was.y !== r.y) && !reduced()) {
      const c = now(was.b, "x", true).x, w = now(was.b, "sx", true).x; stop(was.b, true); // it may still be sliding
      move(b, { x: 0, sx: 1 }, { preset: "pop", pseudo: "::before", from: { x: was.x + was.w / 2 + c - r.x - r.w / 2, sx: was.w * w / r.w } });
    }
    lit.set(row, r);
  };
  look(true); new MutationObserver(() => look()).observe(row, { subtree: true, childList: true, attributeFilter: ["class"] });
  new ResizeObserver(() => look(true)).observe(row);
}
// a list that changed: what stayed travels to its new place
export function flip(list, key, change, { preset = "screen", win } = {}) {
  const seen = (el) => { const r = el.getBoundingClientRect(); return r.bottom > -80 && r.top < innerHeight + 80 ? r : null; };
  const was = new Map(); if (!reduced()) for (const el of list()) { const r = seen(el); if (r) was.set(key(el), r); }
  change(); if (!was.size) return;
  for (const el of list()) { const a = was.get(key(el)); if (!a) continue; const b = el.getBoundingClientRect(), dy = a.top - b.top, dx = a.left - b.left; if (Math.abs(dy) < 1 && Math.abs(dx) < 1) continue; win ? move(el, { top: 0 }, { preset, from: { top: dy } }) : move(el, { x: 0, y: 0 }, { preset, from: { x: dx, y: dy } }); }
}
// paper confetti, once, for something worth it
export function confetti(x = innerWidth / 2, y = innerHeight * .4, n = innerWidth < 600 ? 26 : 54) {
  if (reduced()) return; const box_ = document.createElement("div"); box_.className = "confetti"; document.body.append(box_); const done = [];
  for (let i = 0; i < n; i++) {
    const p = document.createElement("i"), a = -Math.PI / 2 + (Math.random() - .5) * 2.5, s = 260 + Math.random() * 420, vx = Math.cos(a) * s, vy = Math.sin(a) * s, T = 1.1 + Math.random() * .7, kf = [], spin = (Math.random() - .5) * 900;
    p.style.cssText = `left:${x}px;top:${y}px;background:hsl(${[44, 338, 206, 276, 150, 18][i % 6]} 90% 64%)`;
    for (let k = 0; k <= 16; k++) { const t = T * k / 16, drag = (1 - Math.exp(-2.2 * t)) / 2.2; kf.push({ transform: `translate(${px(vx * drag)}, ${px(vy * drag + 380 * t * t)}) rotate(${Math.round(spin * t)}deg) rotateX(${Math.round(spin * 1.4 * t)}deg)`, opacity: k > 12 ? (16 - k) / 4 : 1 }); }
    box_.append(p); done.push(p.animate(kf, { duration: T * 1000, fill: "both" }).finished.catch(() => {}));
  }
  Promise.all(done).then(() => box_.remove());
}

// ── dragging with a finger ──
// drag(el, { axis, start(e) → false to leave it alone, move(d, along), end(d, speed) }): only claims the touch once it clearly goes that way
export function drag(el, { axis = "y", sign = 0, start, move: follow, end, over = el }) {
  let t = null;
  el.addEventListener("touchstart", (e) => { if (e.touches.length !== 1) { if (t?.on) finish(); t = null; return; } const p = e.touches[0]; t = start?.(e) === false ? null : { x: p.clientX, y: p.clientY, on: false, s: [[performance.now(), 0]], id: p.identifier }; }, { passive: true });
  el.addEventListener("touchmove", (e) => {
    if (!t) return; const p = e.touches[0], dx = p.clientX - t.x, dy = p.clientY - t.y, along = axis === "x" ? dx : dy, across = axis === "x" ? dy : dx;
    if (!t.on) { if (Math.hypot(dx, dy) < 7) return; if (Math.abs(along) < Math.abs(across) * 1.2 || (sign && Math.sign(along) !== sign)) { t = null; return; } t.on = true; t.off = along; over.classList.add("dragging"); up(); }
    if (e.cancelable) e.preventDefault(); const d = along - t.off, T = performance.now(); t.s.push([T, d]); while (t.s.length > 2 && T - t.s[0][0] > 90) t.s.shift(); t.d = d; follow(d, across);
  }, { passive: false });
  const finish = () => { const [a, b] = [t.s[0], t.s.at(-1)], dt = (b[0] - a[0]) / 1000, late = performance.now() - b[0] > 90; over.classList.remove("dragging"); end(t.d || 0, dt > .004 && !late ? (b[1] - a[1]) / dt : 0); };
  const done = () => { if (t?.on) finish(); t = null; }; el.addEventListener("touchend", done); el.addEventListener("touchcancel", done);
}
// a panel you can push away: follows the finger, resists the other way, and leaves with the speed you gave it
export function pushAway(el, { axis, dir = 1, start, close, dim, size = () => (axis === "x" ? el.offsetWidth : el.offsetHeight) }) {
  // opened again while it was still leaving
  const shut = () => el.matches(".hidden") || el.matches(".sidebar:not(.open)"); let was = shut(); new MutationObserver(() => { const s = shut(); if (was && !s) { stop(el); free(el); } was = s; }).observe(el, { attributeFilter: ["class"] });
  const k = axis, set = (d) => { put(el, { [k]: d }); dim?.(Math.max(0, 1 - Math.abs(d) / size())); }; let base = 0;
  drag(el, { axis, sign: 0, start: (e) => { if (start?.(e) === false) return false; const t = getComputedStyle(el).translate.split(" ").map(parseFloat); base = (axis === "x" ? t[0] : t[1]) || 0; if (!Number.isFinite(base)) base = 0; },
    move: (d) => { d += base; set(d * dir > 0 ? d : rubber(d, 240)); },
    end: (d, v) => {
      d += base; const out = d * dir > 0 && (d * dir > size() * .38 || v * dir > 550) && v * dir > -150;
      if (!(d * dir > 0)) d = rubber(d, 240);
      free(el); dim?.(null);
      if (out) { close(); move(el, { [k]: dir * (size() + 30) }, { preset: "screen", from: { [k]: d }, v: { [k]: v }, hold: true }).then(() => stop(el)); }
      else move(el, { [k]: 0 }, { preset: "screen", from: { [k]: d }, v: { [k]: v } });
    } });
}
