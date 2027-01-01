// The app's motion presets. This is the only place where they are set: the CSS gets each one as a curve and a
// duration (--m-press, --m-press-t, …), motion.js uses the same numbers for everything that follows a finger.
//   d = how quick it feels, in seconds; b = bounce (0 none … 1 endless), as in Apple's Spring(duration:bounce:)
// A plain script in the head, so the very first animation already has them.
(() => {
  const P = {
    press: { d: .2, b: 0 },      // the instant something is touched
    pop: { d: .35, b: .25 },     // letting go, small controls, menus
    screen: { d: .45, b: .15 },  // screens, sheets, panels, lists
    joy: { d: .6, b: .35 },      // the few moments worth celebrating
  };
  // a real damped spring: where it is, and how fast it moves, t seconds after starting at distance x0 with speed v0
  function spring({ d, b }, x0, v0 = 0) {
    const z = Math.min(1, 1 - b), w = 2 * Math.PI / d;
    if (z > .999) { const c = v0 + w * x0; return { at: (t) => (x0 + c * t) * Math.exp(-w * t), v: (t) => (c - w * (x0 + c * t)) * Math.exp(-w * t), decay: w * .72 }; }
    const q = w * Math.sqrt(1 - z * z), a = x0, c = (v0 + z * w * x0) / q;
    return { decay: z * w, at: (t) => Math.exp(-z * w * t) * (a * Math.cos(q * t) + c * Math.sin(q * t)), v: (t) => Math.exp(-z * w * t) * ((c * q - z * w * a) * Math.cos(q * t) - (a * q + z * w * c) * Math.sin(q * t)) };
  }
  // how long until the eye can't tell any more
  const settle = (s, size, eps) => Math.min(1.6, Math.max(.12, Math.log(Math.max(2, size / eps)) / s.decay));
  const css = document.documentElement.style, can = window.CSS?.supports?.("transition-timing-function", "linear(0, 1)");
  const old = { press: "cubic-bezier(.2, 0, 0, 1)", pop: "cubic-bezier(.34, 1.4, .64, 1)", screen: "cubic-bezier(.25, 1.1, .4, 1)", joy: "cubic-bezier(.34, 1.56, .64, 1)" };
  for (const [k, p] of Object.entries(P)) {
    // as few points as give the same curve to within half a percent: the browser reads this list again for every element that uses it
    const s = spring(p, 1), T = settle(s, 1, .002), f = (x) => 1 - s.at(T * x), pts = [[0, 0]];
    const split = (a, b) => { let far = 0, at = 0; for (let i = 1; i < 24; i++) { const x = a + (b - a) * i / 24, d = Math.abs(f(x) - (f(a) + (f(b) - f(a)) * i / 24)); if (d > far) { far = d; at = x; } } if (far > .005) { split(a, at); split(at, b); } else pts.push([b, b === 1 ? 1 : f(b)]); };
    split(0, 1);
    css.setProperty(`--m-${k}`, can ? `linear(${pts.map(([x, y]) => `${+y.toFixed(3)} ${+(x * 100).toFixed(1)}%`).join(", ")})` : old[k]); css.setProperty(`--m-${k}-t`, `${Math.round(T * 1000)}ms`);
  }
  window.springs = { P, spring, settle };
})();
