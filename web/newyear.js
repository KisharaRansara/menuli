// Happy New Year 2027: fireworks at midnight on this device's own clock. If the app is opened
// later on January 1st, they play then. Once per device, and never on top of a call.
const YEAR = 2027, START = new Date(YEAR, 0, 1).getTime(), END = new Date(YEAR, 0, 2).getTime(), KEY = "menuli.newyear";
const seen = () => { try { return localStorage.getItem(KEY) === String(YEAR); } catch { return false; } };
const busy = () => ["callScreen", "ringBar", "camScreen"].some((id) => { const e = document.getElementById(id); return e && !e.classList.contains("hidden"); });
let timer = 0, playing = false;

function check() {
  clearTimeout(timer);
  const left = START - Date.now();
  if (playing || seen() || Date.now() >= END) return;
  if (left > 0) { timer = setTimeout(check, Math.min(left, 3600e3)); return; } // phones pause timers, so look again now and then
  if (document.visibilityState !== "visible") return; // plays when they come back
  if (busy()) { timer = setTimeout(check, 5000); return; }
  play();
}
document.addEventListener("visibilitychange", check);
window.addEventListener("focus", check);
check();

function play() {
  playing = true; try { localStorage.setItem(KEY, String(YEAR)); } catch {}
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const el = document.createElement("div"); el.className = "ny"; el.setAttribute("role", "status");
  el.innerHTML = `<canvas aria-hidden="true"></canvas><div class="ny-text"><div class="ny-year" aria-hidden="true">${[..."2026"].map((c, i) => `<span>${i === 3 ? "<i>6</i><b>7</b>" : c}</span>`).join("")}</div><p>Happy New Year${calm ? "" : "!"}</p><small>Tap to close</small></div>`;
  document.body.append(el);
  let raf = 0, over = false;
  const close = () => { if (over) return; over = true; el.classList.add("bye"); removeEventListener("keydown", key, true); clearInterval(guard); setTimeout(() => { cancelAnimationFrame(raf); el.remove(); playing = false; }, 500); };
  const key = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); } };
  el.addEventListener("click", close); addEventListener("keydown", key, true);
  const guard = setInterval(() => busy() && close(), 300); // someone is calling
  setTimeout(close, 12_000);
  if (!calm) raf = fireworks(el.querySelector("canvas"), (id) => { raf = id; });
}

function fireworks(cv, keep) {
  const c = cv.getContext("2d"), dpr = Math.min(devicePixelRatio || 1, 1.5), W = innerWidth, H = innerHeight, big = !!window.desktop;
  // the Windows app gets the big show; quality steps down by itself if the computer can't keep up
  let MAX = big ? 4200 : W < 600 ? 380 : 900, PER = big ? 260 : W < 600 ? 60 : 100, slow = 0;
  cv.width = W * dpr; cv.height = H * dpr; c.scale(dpr, dpr); c.lineCap = "round";
  const hues = [44, 338, 206, 276, 158, 18], rockets = [], sparks = [], flashes = [], t0 = performance.now();
  let last = t0, next = t0 + 500, n = 0;
  const burst = (x, y, hue) => {
    const count = Math.min(PER, MAX - sparks.length), ring = n % 3 === 1, size = Math.min(W, H) * (.55 + Math.random() * .35);
    for (let i = 0; i < count; i++) { const a = i / count * Math.PI * 2 + Math.random() * .1, v = size * (ring ? .8 + Math.random() * .06 : Math.sqrt(Math.random())); sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 1.3 + Math.random() * .8, hue: hue + (Math.random() - .5) * 24, l: Math.random() < .15 ? 92 : 66, crack: big && Math.random() < .16 }); }
    if (big) { flashes.push({ x, y, hue, life: 0, size: size * 1.1 }); for (let i = 0; i < 40; i++) { const a = Math.random() * 6.283, v = size * .28 * Math.random(); sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 0, max: 1.1, hue: hue + 180, l: 82 }); } }
  };
  const step = (now) => {
    const dt = Math.min((now - last) / 1000, .1), t = (now - t0) / 1000; last = now;
    if (big && t > .6) { slow = slow * .9 + (dt > .024 ? .1 : 0); if (slow > .5 && PER > 60) { PER *= .6; MAX *= .6; slow = 0; } }
    if (now > next && t < 9.5) {
      for (let k = big ? (t > 7 ? 4 : n % 4 === 3 ? 5 : 2) : n && n % 5 === 0 ? 3 : 1; k--;) { const y = H * (.12 + Math.random() * .3); rockets.push({ x: W * (.12 + Math.random() * .76), y: H, vy: -Math.sqrt(2 * 520 * (H - y)), hue: hues[(n + k) % hues.length] }); }
      n++; next = now + (t > 7 ? 220 : 480 + Math.random() * 350);
    }
    // fade the old picture instead of clearing it: that leaves the trails
    c.globalCompositeOperation = "destination-out"; c.fillStyle = `rgba(0,0,0,${1 - Math.pow(.0009, dt)})`; c.fillRect(0, 0, W, H);
    c.globalCompositeOperation = "lighter";
    for (let i = rockets.length; i--;) {
      const r = rockets[i], y = r.y; r.vy += 520 * dt; r.y += r.vy * dt;
      c.strokeStyle = `hsl(${r.hue} 90% 78%)`; c.lineWidth = 2.5; c.beginPath(); c.moveTo(r.x, y); c.lineTo(r.x, r.y); c.stroke();
      if (r.vy > -60) { rockets.splice(i, 1); burst(r.x, r.y, r.hue); }
    }
    for (let i = flashes.length; i--;) { // the sky lights up for a moment
      const f = flashes[i]; f.life += dt / .45; if (f.life >= 1) { flashes.splice(i, 1); continue; }
      const g = c.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.size); g.addColorStop(0, `hsl(${f.hue} 95% 75% / ${.16 * (1 - f.life)})`); g.addColorStop(1, "transparent"); c.fillStyle = g; c.fillRect(f.x - f.size, f.y - f.size, f.size * 2, f.size * 2);
    }
    const drag = Math.pow(.16, dt);
    for (let i = sparks.length; i--;) {
      const s = sparks[i], x = s.x, y = s.y; s.life += dt; if (s.life > s.max) { if (s.crack && sparks.length < MAX) for (let j = 0; j < 7; j++) sparks.push({ x, y, vx: (Math.random() - .5) * 260, vy: (Math.random() - .5) * 260, life: 0, max: .35 + Math.random() * .3, hue: 48, l: 88 }); sparks[i] = sparks[sparks.length - 1]; sparks.pop(); continue; }
      s.vx *= drag; s.vy = s.vy * drag + 90 * dt; s.x += s.vx * dt; s.y += s.vy * dt;
      const k = 1 - s.life / s.max; c.strokeStyle = `hsl(${s.hue} 95% ${s.l}% / ${k})`; c.lineWidth = 1 + 1.8 * k; c.beginPath(); c.moveTo(x, y); c.lineTo(s.x, s.y); c.stroke();
    }
    keep(requestAnimationFrame(step));
  };
  return requestAnimationFrame(step);
}
