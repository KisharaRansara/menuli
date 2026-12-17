// Menuli games: two-player games played inside the chat.
// Each game is plain data + pure functions; app.js syncs the state (encrypted) through Firebase.
//
//   init(c)            → first state. c = { first, rnd }
//   view(s, c)         → HTML. Elements with data-mv="…" are moves; data-ui="key:value" only changes
//                        this screen; <form data-pform> sends its fields (and the button's name/value)
//   act(s, d, c)       → the new state after a move by c.me on their turn, or a string to show as an error
//   simul(s)           → true while both of you answer at the same time (rock paper scissors, quizzes…)
//   submit(s, d, c)    → { v: your secret answer for this round }, or an error string
//   resolve(s, p, c)   → when both answers for round s.r are in: the next state. Must not use randomness
//   moves(s)           → (board games) every legal move for whoever's turn it is, used by the tests
//
// State fields the app reads: turn ("a" | "b" | null), over, win ("a" | "b" | "draw"), r (round, for simul),
// score ({ a, b }), say (one line under the title, e.g. "Kish rolled a 5").

export const other = (p) => (p === "a" ? "b" : "a");
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const range = (n) => [...Array(n).keys()];
const end = (s, win) => { s.over = true; s.win = win; s.turn = null; return s; };
const pass = (s) => { s.turn = other(s.turn); return s; };
const shuffle = (a, rnd) => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const die = (rnd) => 1 + Math.floor(rnd() * 6);
const best = (sc) => (sc.a === sc.b ? "draw" : sc.a > sc.b ? "a" : "b");

// pieces
const disc = (p, x = "") => (p ? `<i class="pc pc-${p}${x ? " " + x : ""}"></i>` : "");
const XO = (p) => p === "a" ? `<svg class="xo" viewBox="0 0 24 24"><path d="M6 6l12 12M18 6 6 18"/></svg>` : p === "b" ? `<svg class="xo" viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/></svg>` : "";
const markOf = (v) => v === "x" ? XO("a").replace('class="xo"', 'class="xo n"') : v === "o" ? XO("b").replace('class="xo"', 'class="xo n"') : "";

// n-in-a-row on a w×h board (cached)
const LC = new Map();
function lines(w, h, n) {
  const k = `${w},${h},${n}`; if (LC.has(k)) return LC.get(k);
  const L = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1], [1, -1]]) {
    const ex = x + dx * (n - 1), ey = y + dy * (n - 1);
    if (ex < 0 || ex >= w || ey < 0 || ey >= h) continue;
    L.push(range(n).map((i) => (y + dy * i) * w + x + dx * i));
  }
  LC.set(k, L); return L;
}
const findLine = (b, w, h, n, ok = (v) => !!v) => { for (const l of lines(w, h, n)) { const v = b[l[0]]; if (ok(v) && l.every((i) => b[i] === v)) return { v, l }; } return null; };
const grid = (w, cells, cls = "") => `<div class="pg-grid ${cls}" style="--w:${w}">${cells.join("")}</div>`;
const cell = (i, inner, { mv, cls = "", ui } = {}) => mv != null ? `<button type="button" class="pg-cell ${cls}" data-mv="${mv}">${inner}</button>` : ui ? `<button type="button" class="pg-cell ${cls}" data-ui="${ui}">${inner}</button>` : `<span class="pg-cell ${cls}">${inner}</span>`;
const btns = (list) => `<div class="pg-btns">${list.map(([mv, label, cls = ""]) => `<button type="button" class="btn ${cls || "ghost"}" data-mv="${esc(mv)}">${label}</button>`).join("")}</div>`;
const note = (t) => `<p class="pg-note">${t}</p>`;

// ───────── place-a-piece, n in a row ─────────
function rowGame({ id, name, icon, w, h, n, gravity, misere, xo, cat = "Board", blurb, how }) {
  return {
    id, name, icon, cat, blurb, how,
    init: (c) => ({ b: Array(w * h).fill(""), turn: c.first, last: -1 }),
    moves: (s) => gravity ? range(w).filter((x) => !s.b[x]).map(String) : range(w * h).filter((i) => !s.b[i]).map(String),
    act(s, d) {
      let i = +d.mv;
      if (gravity) { const x = i % w; i = -1; for (let y = h - 1; y >= 0; y--) if (!s.b[y * w + x]) { i = y * w + x; break; } }
      if (!(i >= 0 && i < w * h) || s.b[i]) return "That spot is taken";
      s.b[i] = s.turn; s.last = i;
      const f = findLine(s.b, w, h, n);
      if (f) { s.line = f.l; return end(s, misere ? other(f.v) : f.v); }
      if (s.b.every(Boolean)) return end(s, "draw");
      return pass(s);
    },
    view(s, c) {
      const hot = new Set(s.line || []);
      return grid(w, s.b.map((v, i) => cell(i, xo ? XO(v) : disc(v, i === s.last ? "drop" : ""), {
        mv: !s.over && c.my && (gravity ? !s.b[i % w] : !v) ? (gravity ? i % w : i) : null,
        cls: `${hot.has(i) ? "hot" : ""} ${i === s.last ? "last" : ""} ${gravity ? "slot" : ""}`,
      })), `${xo ? "xo-board" : "discs"} ${w > 9 ? "tight" : ""}`) + (misere ? note(`Careful: whoever makes ${n} in a row loses.`) : "");
    },
  };
}

// ───────── tic-tac-toe family ─────────
const notakto = {
  id: "notakto", name: "All Crosses", icon: "x", cat: "Board", blurb: "Both play X. Don't be the one who makes three.",
  how: "You both place crosses on the same board. Whoever completes a line of three loses.",
  init: (c) => ({ b: Array(9).fill(""), turn: c.first }),
  moves: (s) => range(9).filter((i) => !s.b[i]).map(String),
  act(s, d) {
    const i = +d.mv; if (s.b[i]) return "That spot is taken";
    s.b[i] = "x"; s.by = s.b.map((v, j) => (j === i ? s.turn : s.by?.[j] || ""));
    const f = findLine(s.b, 3, 3, 3); if (f) { s.line = f.l; return end(s, other(s.turn)); }
    return pass(s);
  },
  view: (s, c) => grid(3, s.b.map((v, i) => cell(i, v ? XO("a") : "", { mv: !s.over && c.my && !v ? i : null, cls: (s.line || []).includes(i) ? "hot" : "" })), "xo-board"),
};
const wild = {
  id: "wild", name: "Pick Your Mark", icon: "x", cat: "Board", blurb: "Tic-tac-toe where each turn you choose X or O.",
  how: "On each turn place an X or an O, your choice. Whoever completes a line of three (of either mark) wins.",
  init: (c) => ({ b: Array(9).fill(""), turn: c.first }),
  moves: (s) => range(9).filter((i) => !s.b[i]).flatMap((i) => [`${i}:x`, `${i}:o`]),
  act(s, d) {
    const [i, m] = String(d.mv).split(":"); if (s.b[+i] || !/^[xo]$/.test(m)) return "Pick an empty square";
    s.b[+i] = m; const f = findLine(s.b, 3, 3, 3);
    if (f) { s.line = f.l; return end(s, s.turn); }
    if (s.b.every(Boolean)) return end(s, "draw");
    return pass(s);
  },
  view(s, c) {
    const m = c.ui.mark || "x";
    return `<div class="pg-seg">${["x", "o"].map((k) => `<button type="button" class="${m === k ? "on" : ""}" data-ui="mark:${k}">${markOf(k)} Place ${k.toUpperCase()}</button>`).join("")}</div>` +
      grid(3, s.b.map((v, i) => cell(i, markOf(v), { mv: !s.over && c.my && !v ? `${i}:${m}` : null, cls: (s.line || []).includes(i) ? "hot" : "" })), "xo-board");
  },
};
const ultimate = {
  id: "nine", name: "Nine Boards", icon: "grid", cat: "Board", blurb: "Tic-tac-toe inside tic-tac-toe.",
  how: "Win small boards to claim them on the big board; three big squares in a row wins. Where you play in a small board sends the other player to that board. If it's already decided, they can play anywhere.",
  init: (c) => ({ b: Array(81).fill(""), big: Array(9).fill(""), force: -1, turn: c.first, last: -1 }),
  moves: (s) => range(81).filter((i) => ok9(s, i)).map(String),
  act(s, d) {
    const i = +d.mv; if (!ok9(s, i)) return "You can't play there";
    const B = Math.floor(i / 9), k = i % 9; s.b[i] = s.turn; s.last = i;
    const small = s.b.slice(B * 9, B * 9 + 9);
    if (findLine(small, 3, 3, 3)) s.big[B] = s.turn; else if (small.every(Boolean)) s.big[B] = "d";
    s.force = s.big[k] ? -1 : k;
    const f = findLine(s.big, 3, 3, 3, (v) => v === "a" || v === "b");
    if (f) { s.line = f.l; return end(s, f.v); }
    if (s.big.every(Boolean)) { const n = { a: s.big.filter((v) => v === "a").length, b: s.big.filter((v) => v === "b").length }; return end(s, best(n)); }
    return pass(s);
  },
  view(s, c) {
    return `<div class="pg-nine">${range(9).map((B) => `<div class="nine-b ${s.big[B] ? "won w-" + s.big[B] : ""} ${!s.over && c.my && (s.force === -1 || s.force === B) && !s.big[B] ? "live" : ""}">${range(9).map((k) => { const i = B * 9 + k; return cell(i, XO(s.b[i]), { mv: !s.over && c.my && ok9(s, i) ? i : null, cls: i === s.last ? "last" : "" }); }).join("")}${s.big[B] && s.big[B] !== "d" ? `<span class="nine-won">${XO(s.big[B])}</span>` : ""}</div>`).join("")}</div>`;
  },
};
const ok9 = (s, i) => i >= 0 && i < 81 && !s.b[i] && !s.big[Math.floor(i / 9)] && (s.force === -1 || s.force === Math.floor(i / 9));
const orderChaos = {
  id: "orderchaos", name: "Order and Chaos", icon: "grid", cat: "Board", blurb: "One builds five in a row, the other stops it.",
  how: "6×6 board. Both of you can place X or O. Order wins with five of the same mark in a row (any direction). Chaos wins if the board fills up first. Whoever starts plays Order.",
  init: (c) => ({ b: Array(36).fill(""), turn: c.first, order: c.first, last: -1 }),
  moves: (s) => range(36).filter((i) => !s.b[i]).flatMap((i) => [`${i}:x`, `${i}:o`]),
  act(s, d) {
    const [i, m] = String(d.mv).split(":"); if (s.b[+i] || !/^[xo]$/.test(m)) return "Pick an empty square";
    s.b[+i] = m; s.last = +i;
    const f = findLine(s.b, 6, 6, 5); if (f) { s.line = f.l; return end(s, s.order); }
    if (s.b.every(Boolean)) return end(s, other(s.order));
    return pass(s);
  },
  view(s, c) {
    const m = c.ui.mark || "x";
    return note(`${c.you(s.order)} ${s.order === c.me ? "are" : "is"} Order, ${c.you(other(s.order))} ${s.order === c.me ? "is" : "are"} Chaos.`) +
      `<div class="pg-seg">${["x", "o"].map((k) => `<button type="button" class="${m === k ? "on" : ""}" data-ui="mark:${k}">${markOf(k)} Place ${k.toUpperCase()}</button>`).join("")}</div>` +
      grid(6, s.b.map((v, i) => cell(i, markOf(v), { mv: !s.over && c.my && !v ? `${i}:${m}` : null, cls: `${(s.line || []).includes(i) ? "hot" : ""} ${i === s.last ? "last" : ""}` })), "xo-board");
  },
};
// 3D: four levels of 4×4
const L3 = (() => {
  const L = [], idx = (x, y, z) => z * 16 + y * 4 + x, D = [];
  for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) if (dx || dy || dz) D.push([dx, dy, dz]);
  const seen = new Set();
  for (let z = 0; z < 4; z++) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) for (const [dx, dy, dz] of D) {
    const p = range(4).map((i) => [x + dx * i, y + dy * i, z + dz * i]);
    if (p.some(([a, b, c]) => a < 0 || a > 3 || b < 0 || b > 3 || c < 0 || c > 3)) continue;
    const l = p.map(([a, b, c]) => idx(a, b, c)), k = l.slice().sort((a, b) => a - b).join();
    if (!seen.has(k)) { seen.add(k); L.push(l); }
  }
  return L;
})();
const cube = {
  id: "cube", name: "Cube Four", icon: "cube", cat: "Board", blurb: "Four in a row, in 3D.",
  how: "Four stacked 4×4 boards make a cube. Get four in a row in any direction: across one board, straight down through the levels, or diagonally through the cube.",
  init: (c) => ({ b: Array(64).fill(""), turn: c.first, last: -1 }),
  moves: (s) => range(64).filter((i) => !s.b[i]).map(String),
  act(s, d) {
    const i = +d.mv; if (!(i >= 0 && i < 64) || s.b[i]) return "That spot is taken";
    s.b[i] = s.turn; s.last = i;
    const l = L3.find((l) => l.every((j) => s.b[j] === s.turn)); if (l) { s.line = l; return end(s, s.turn); }
    if (s.b.every(Boolean)) return end(s, "draw");
    return pass(s);
  },
  view: (s, c) => `<div class="pg-cube">${range(4).map((z) => `<div class="cube-l"><small>Level ${z + 1}</small>${grid(4, range(16).map((k) => { const i = z * 16 + k; return cell(i, disc(s.b[i]), { mv: !s.over && c.my && !s.b[i] ? i : null, cls: `${(s.line || []).includes(i) ? "hot" : ""} ${i === s.last ? "last" : ""}` }); }), "discs")}</div>`).join("")}</div>`,
};
const fifteen = {
  id: "fifteen", name: "Make Fifteen", icon: "hash", cat: "Board", blurb: "Tic-tac-toe with numbers that add up to 15.",
  how: "The starter uses odd numbers (1, 3, 5, 7, 9), the other even numbers (2, 4, 6, 8). Each number is used once. Complete any line of three numbers that adds up to exactly 15 to win, whoever's numbers they are.",
  init: (c) => ({ b: Array(9).fill(0), turn: c.first, odd: c.first, used: [] }),
  moves(s) { const nums = (s.turn === s.odd ? [1, 3, 5, 7, 9] : [2, 4, 6, 8]).filter((n) => !s.used.includes(n)); return range(9).filter((i) => !s.b[i]).flatMap((i) => nums.map((n) => `${i}:${n}`)); },
  act(s, d) {
    const [i, n] = String(d.mv).split(":").map(Number);
    const mine = s.turn === s.odd ? [1, 3, 5, 7, 9] : [2, 4, 6, 8];
    if (s.b[i] || !mine.includes(n) || s.used.includes(n)) return "Pick one of your numbers and an empty square";
    s.b[i] = n; s.used.push(n); s.last = i;
    const l = lines(3, 3, 3).find((l) => l.every((j) => s.b[j]) && l.reduce((t, j) => t + s.b[j], 0) === 15);
    if (l) { s.line = l; return end(s, s.turn); }
    if (s.b.every(Boolean) || !this.moves(pass({ ...s })).length) return end(s, "draw");
    return pass(s);
  },
  view(s, c) {
    const mine = (c.me === s.odd ? [1, 3, 5, 7, 9] : [2, 4, 6, 8]).filter((n) => !s.used.includes(n));
    const pick = mine.includes(+c.ui.n) ? +c.ui.n : mine[0];
    return note(`${c.you(s.odd)} ${s.odd === c.me ? "have" : "has"} the odd numbers.`) +
      (!s.over && c.my ? `<div class="pg-seg">${mine.map((n) => `<button type="button" class="${n === pick ? "on" : ""}" data-ui="n:${n}">${n}</button>`).join("")}</div>` : "") +
      grid(3, s.b.map((v, i) => cell(i, v ? `<b class="num ${v % 2 ? "odd" : "even"}">${v}</b>` : "", { mv: !s.over && c.my && !v && pick ? `${i}:${pick}` : null, cls: `${(s.line || []).includes(i) ? "hot" : ""} ${i === s.last ? "last" : ""}` })), "xo-board");
  },
};

// ───────── checkers ─────────
const CK = 8;
function ckMoves(s, from = null) {
  const out = [], caps = [], p = s.turn;
  const own = (v) => v && v.toLowerCase() === p, opp = (v) => v && v.toLowerCase() === other(p);
  const dirs = (v) => (v === v.toUpperCase() ? [-1, 1] : [p === "a" ? -1 : 1]);
  for (let i = 0; i < 64; i++) {
    if (from != null && i !== from) continue;
    const v = s.b[i]; if (!own(v)) continue;
    const x = i % CK, y = Math.floor(i / CK);
    for (const dy of dirs(v)) for (const dx of [-1, 1]) {
      const x1 = x + dx, y1 = y + dy, x2 = x + 2 * dx, y2 = y + 2 * dy;
      if (x1 < 0 || x1 > 7 || y1 < 0 || y1 > 7) continue;
      const m = y1 * CK + x1;
      if (!s.b[m]) out.push(`${i}-${m}`);
      else if (opp(s.b[m]) && x2 >= 0 && x2 <= 7 && y2 >= 0 && y2 <= 7 && !s.b[y2 * CK + x2]) caps.push(`${i}-${y2 * CK + x2}`);
    }
  }
  return caps.length ? caps : from != null ? [] : out;
}
const checkers = {
  id: "checkers", name: "Checkers", icon: "circle", cat: "Board", blurb: "Jump and capture on an 8×8 board.",
  how: "Move diagonally forward. Jump over a piece to capture it; if you can capture, you must, and keep jumping with the same piece while you can. Reach the far side to become a king, which moves both ways. Capture or block every piece to win.",
  init(c) { const b = Array(64).fill(""); for (let i = 0; i < 64; i++) { const x = i % 8, y = Math.floor(i / 8); if ((x + y) % 2) { if (y < 3) b[i] = "b"; else if (y > 4) b[i] = "a"; } } return { b, turn: c.first, chain: -1, last: [] }; },
  moves: (s) => ckMoves(s, s.chain >= 0 ? s.chain : null),
  act(s, d) {
    const legal = ckMoves(s, s.chain >= 0 ? s.chain : null);
    if (!legal.includes(d.mv)) return legal.some((m) => Math.abs(m.split("-")[0] - m.split("-")[1]) > 9) ? "You have to capture" : "You can't move there";
    const [f, t] = d.mv.split("-").map(Number), jump = Math.abs(Math.floor(f / 8) - Math.floor(t / 8)) === 2;
    let v = s.b[f]; s.b[f] = ""; if (jump) s.b[(f + t) / 2] = "";
    const ty = Math.floor(t / 8), crowned = v === v.toLowerCase() && ((v === "a" && ty === 0) || (v === "b" && ty === 7));
    if (crowned) v = v.toUpperCase();
    s.b[t] = v; s.last = s.chain >= 0 ? [...s.last, t] : [f, t];
    s.quiet = jump || crowned ? 0 : (s.quiet || 0) + 1;
    if (s.quiet >= 80) { s.say = "moved. 40 moves each without a capture: it's a draw"; return end(s, "draw"); }
    if (jump && !crowned && ckMoves(s, t).length) { s.chain = t; return s; }
    s.chain = -1; pass(s);
    if (!ckMoves(s).length) return end(s, other(s.turn));
    return s;
  },
  view(s, c) {
    const flip = c.me === "b", sel = s.chain >= 0 ? s.chain : (c.ui.sel != null ? +c.ui.sel : -1);
    const legal = !s.over && c.my ? ckMoves(s, s.chain >= 0 ? s.chain : null) : [];
    const from = new Set(legal.map((m) => +m.split("-")[0])), to = new Map(legal.filter((m) => +m.split("-")[0] === sel).map((m) => [+m.split("-")[1], m]));
    const order = range(64).map((i) => (flip ? 63 - i : i));
    return grid(8, order.map((i) => {
      const dark = (i % 8 + Math.floor(i / 8)) % 2, v = s.b[i];
      const inner = v ? `<i class="pc pc-${v.toLowerCase()} ${v === v.toUpperCase() ? "king" : ""}"></i>` : to.has(i) ? `<i class="dot"></i>` : "";
      const cls = `${dark ? "dk" : "lt"} ${i === sel ? "sel" : ""} ${s.last.includes(i) ? "last" : ""}`;
      if (to.has(i)) return cell(i, inner, { mv: to.get(i), cls });
      if (from.has(i)) return cell(i, inner, { ui: `sel:${i}`, cls: cls + " can" });
      return cell(i, inner, { cls });
    }), "checker");
  },
};

// ───────── reversi ─────────
const D8 = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];
function flips(b, n, i, p) {
  if (b[i]) return [];
  const x0 = i % n, y0 = Math.floor(i / n), out = [];
  for (const [dx, dy] of D8) {
    const run = []; let x = x0 + dx, y = y0 + dy;
    while (x >= 0 && x < n && y >= 0 && y < n && b[y * n + x] === other(p)) { run.push(y * n + x); x += dx; y += dy; }
    if (run.length && x >= 0 && x < n && y >= 0 && y < n && b[y * n + x] === p) out.push(...run);
  }
  return out;
}
function reversi({ id, name, n, blurb }) {
  const legal = (s, p) => range(n * n).filter((i) => flips(s.b, n, i, p).length);
  return {
    id, name, icon: "circle-half", cat: "Board", blurb,
    how: "Place a disc so that it traps a line of the other player's discs between it and one of yours; they all flip to your colour. If you can't move you pass. When neither can move, the most discs wins.",
    init(c) { const b = Array(n * n).fill(""), m = n / 2; b[(m - 1) * n + m - 1] = b[m * n + m] = other(c.first); b[(m - 1) * n + m] = b[m * n + m - 1] = c.first; return { b, turn: c.first, last: -1 }; },
    moves: (s) => legal(s, s.turn).map(String),
    act(s, d) {
      const i = +d.mv, f = flips(s.b, n, i, s.turn); if (!f.length) return "That move doesn't flip anything";
      s.b[i] = s.turn; f.forEach((j) => (s.b[j] = s.turn)); s.last = i; s.flip = f;
      const nx = other(s.turn);
      if (legal(s, nx).length) s.turn = nx;
      else if (legal(s, s.turn).length) s.say = "played; the other side has no moves, so it's their turn again";
      else { const cnt = { a: s.b.filter((v) => v === "a").length, b: s.b.filter((v) => v === "b").length }; s.score = cnt; return end(s, best(cnt)); }
      s.score = { a: s.b.filter((v) => v === "a").length, b: s.b.filter((v) => v === "b").length };
      return s;
    },
    view(s, c) {
      const ok = new Set(!s.over && c.my ? legal(s, c.me) : []), fl = new Set(s.flip || []);
      return grid(n, s.b.map((v, i) => cell(i, v ? disc(v, fl.has(i) ? "flip" : i === s.last ? "drop" : "") : ok.has(i) ? `<i class="dot"></i>` : "", { mv: ok.has(i) ? i : null, cls: `rv ${i === s.last ? "last" : ""}` })), "reversi");
    },
  };
}

// ───────── dots and boxes ─────────
const DB = 4; // boxes per side
const dots = {
  id: "dots", name: "Dots and Boxes", icon: "grid", cat: "Board", blurb: "Close boxes, then go again.",
  how: "Take turns drawing a line between two dots. Close the fourth side of a box to claim it and take another turn. Most boxes wins.",
  init: (c) => ({ h: Array((DB + 1) * DB).fill(""), v: Array(DB * (DB + 1)).fill(""), box: Array(DB * DB).fill(""), turn: c.first, score: { a: 0, b: 0 } }),
  moves: (s) => [...s.h.map((v, i) => (v ? null : "h" + i)), ...s.v.map((v, i) => (v ? null : "v" + i))].filter(Boolean),
  act(s, d) {
    const k = String(d.mv)[0], i = +String(d.mv).slice(1), arr = k === "h" ? s.h : k === "v" ? s.v : null;
    if (!arr || i < 0 || i >= arr.length || arr[i]) return "That line is already drawn";
    arr[i] = s.turn; s.lastE = d.mv;
    let got = 0;
    for (let b = 0; b < DB * DB; b++) {
      if (s.box[b]) continue;
      const x = b % DB, y = Math.floor(b / DB);
      if (s.h[y * DB + x] && s.h[(y + 1) * DB + x] && s.v[y * (DB + 1) + x] && s.v[y * (DB + 1) + x + 1]) { s.box[b] = s.turn; got++; }
    }
    s.score[s.turn] += got;
    if (s.box.every(Boolean)) return end(s, best(s.score));
    if (!got) pass(s); else s.say = got > 1 ? "closed two boxes: another go" : "closed a box: another go";
    return s;
  },
  view(s, c) {
    const live = !s.over && c.my, N = DB * 2 + 1, out = [];
    for (let r = 0; r < N; r++) for (let q = 0; q < N; q++) {
      if (r % 2 === 0 && q % 2 === 0) out.push(`<span class="db-dot"></span>`);
      else if (r % 2 === 0) { const i = (r / 2) * DB + (q - 1) / 2, v = s.h[i]; out.push(v ? `<span class="db-h on o-${v} ${s.lastE === "h" + i ? "last" : ""}"></span>` : live ? `<button type="button" class="db-h" data-mv="h${i}"></button>` : `<span class="db-h"></span>`); }
      else if (q % 2 === 0) { const i = ((r - 1) / 2) * (DB + 1) + q / 2, v = s.v[i]; out.push(v ? `<span class="db-v on o-${v} ${s.lastE === "v" + i ? "last" : ""}"></span>` : live ? `<button type="button" class="db-v" data-mv="v${i}"></button>` : `<span class="db-v"></span>`); }
      else { const b = ((r - 1) / 2) * DB + (q - 1) / 2; out.push(`<span class="db-box ${s.box[b] ? "o-" + s.box[b] : ""}">${s.box[b] ? (s.box[b] === c.me ? "You" : "") : ""}</span>`); }
    }
    return `<div class="pg-dots" style="--n:${DB}">${out.join("")}</div>`;
  },
};

// ───────── seed sowing (six pits each) ─────────
// pits 0-5 belong to a (store 6), 7-12 to b (store 13)
const sow = {
  id: "sow", name: "Seed Sow", icon: "circle", cat: "Board", blurb: "Sow seeds around the board and fill your store.",
  how: "Pick one of your pits and sow its seeds one by one to the right, into your store too (but not theirs). Land in your store: go again. Land in an empty pit on your side: capture that seed and the seeds opposite. When a side runs out, the rest go to their owner. Most seeds wins.",
  init: (c) => ({ p: [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0], turn: c.first, a0: c.first }),
  // a0 is the player who owns pits 0-5
  moves: (s) => { const base = s.turn === s.a0 ? 0 : 7; return range(6).map((k) => base + k).filter((i) => s.p[i]).map(String); },
  act(s, d) {
    const me0 = s.turn === s.a0, base = me0 ? 0 : 7, store = me0 ? 6 : 13, skip = me0 ? 13 : 6;
    let i = +d.mv; if (i < base || i > base + 5 || !s.p[i]) return "Pick one of your pits with seeds";
    let n = s.p[i]; s.p[i] = 0; s.lastPit = i;
    while (n) { i = (i + 1) % 14; if (i === skip) continue; s.p[i]++; n--; }
    let again = i === store;
    if (!again && i >= base && i <= base + 5 && s.p[i] === 1 && s.p[12 - i]) { s.p[store] += s.p[12 - i] + 1; s.p[i] = 0; s.p[12 - i] = 0; s.say = "captured seeds"; }
    const sideA = s.p.slice(0, 6).reduce((a, b) => a + b, 0), sideB = s.p.slice(7, 13).reduce((a, b) => a + b, 0);
    if (!sideA || !sideB) {
      s.p[6] += sideA; s.p[13] += sideB; for (const k of [0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11, 12]) s.p[k] = 0;
      const sc = { [s.a0]: s.p[6], [other(s.a0)]: s.p[13] }; s.score = sc; return end(s, best(sc));
    }
    s.score = { [s.a0]: s.p[6], [other(s.a0)]: s.p[13] };
    if (!again) pass(s); else s.say = "landed in their store: another go";
    return s;
  },
  view(s, c) {
    const mine0 = c.me === s.a0, myBase = mine0 ? 0 : 7, thBase = mine0 ? 7 : 0, myStore = mine0 ? 6 : 13, thStore = mine0 ? 13 : 6;
    const pit = (i, mineSide) => { const can = !s.over && c.my && mineSide && s.p[i]; const inner = `<b>${s.p[i]}</b><span class="seeds">${"<i></i>".repeat(Math.min(s.p[i], 12))}</span>`; return can ? `<button type="button" class="sow-pit ${i === s.lastPit ? "last" : ""}" data-mv="${i}">${inner}</button>` : `<span class="sow-pit ${i === s.lastPit ? "last" : ""}">${inner}</span>`; };
    return `<div class="pg-sow"><div class="sow-store o-${other(c.me)}"><b>${s.p[thStore]}</b><small>${c.you(other(c.me))}</small></div>
      <div class="sow-rows"><div class="sow-row">${range(6).map((k) => pit(thBase + 5 - k, false)).join("")}</div><div class="sow-row">${range(6).map((k) => pit(myBase + k, true)).join("")}</div></div>
      <div class="sow-store o-${c.me}"><b>${s.p[myStore]}</b><small>You</small></div></div>`;
  },
};

// ───────── take-away games ─────────
function nimGame({ id, name, heaps, misere, blurb }) {
  return {
    id, name, icon: "bars", cat: "Board", blurb,
    how: `On your turn take as many sticks as you like from one row (at least one). ${misere ? "Whoever takes the last stick loses." : "Whoever takes the last stick wins."} Tap a stick to take it and every stick to its right.`,
    init: (c) => ({ h: heaps.slice(), turn: c.first }),
    moves: (s) => s.h.flatMap((n, i) => range(n).map((k) => `${i}:${k + 1}`)),
    act(s, d) {
      const [i, k] = String(d.mv).split(":").map(Number); if (!(k >= 1 && k <= s.h[i])) return "Take at least one stick from a single row";
      s.h[i] -= k; s.say = `took ${k}`;
      if (s.h.every((n) => !n)) return end(s, misere ? other(s.turn) : s.turn);
      return pass(s);
    },
    view: (s, c) => `<div class="pg-nim">${s.h.map((n, i) => `<div class="nim-row">${range(n).map((j) => !s.over && c.my ? `<button type="button" class="stick" data-mv="${i}:${n - j}" title="Take ${n - j}"></button>` : `<span class="stick"></span>`).join("")}${!n ? `<span class="muted small">empty</span>` : ""}</div>`).join("")}</div>`,
  };
}
const twentyOne = {
  id: "21", name: "Don't Say 21", icon: "hash", cat: "Board", blurb: "Count up together. Whoever says 21 loses.",
  how: "Take turns counting up from 1, saying one, two or three numbers each turn. Whoever has to say 21 loses.",
  init: (c) => ({ n: 0, turn: c.first, said: [] }),
  moves: (s) => [1, 2, 3].filter((k) => s.n + k <= 21).map(String),
  act(s, d) {
    const k = +d.mv; if (![1, 2, 3].includes(k) || s.n + k > 21) return "Say 1, 2 or 3 numbers";
    const said = range(k).map((j) => s.n + j + 1); s.n += k; s.said = said; s.say = `said ${said.join(", ")}`;
    if (s.n >= 21) return end(s, other(s.turn));
    return pass(s);
  },
  view: (s, c) => `<div class="pg-count"><b>${Number(s.n)}</b><small>${s.said.length ? `last: ${s.said.map(Number).join(", ")}` : "start at 1"}</small></div>` +
    (!s.over && c.my ? btns([1, 2, 3].filter((k) => s.n + k <= 21).map((k) => [k, range(k).map((j) => s.n + j + 1).join(", "), "primary"])) : ""),
};

// ───────── connection and capture ─────────
const HX = 7;
function hexWin(b, p) {
  // a joins top to bottom, b joins left to right
  const start = range(HX).map((k) => (p === "a" ? k : k * HX)).filter((i) => b[i] === p), seen = new Set(start), q = start.slice();
  while (q.length) {
    const i = q.pop(), x = i % HX, y = Math.floor(i / HX);
    if ((p === "a" && y === HX - 1) || (p === "b" && x === HX - 1)) return true;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]]) {
      const nx = x + dx, ny = y + dy, j = ny * HX + nx;
      if (nx >= 0 && nx < HX && ny >= 0 && ny < HX && b[j] === p && !seen.has(j)) { seen.add(j); q.push(j); }
    }
  }
  return false;
}
const hex = {
  id: "hex", name: "Hex", icon: "hexagon", cat: "Board", blurb: "Build a bridge across the board.",
  how: "Take turns filling a hexagon. The starter connects top to bottom; the other player connects left to right. Draws can't happen: someone always gets through.",
  init: (c) => ({ b: Array(HX * HX).fill(""), turn: c.first, tb: c.first, last: -1 }),
  moves: (s) => range(HX * HX).filter((i) => !s.b[i]).map(String),
  act(s, d) {
    const i = +d.mv; if (!(i >= 0 && i < HX * HX) || s.b[i]) return "That hexagon is taken";
    s.b[i] = s.turn; s.last = i;
    // pieces are stored by player; the board itself is laid out for a (top→bottom), so map b's goal
    const asA = s.b.map((v) => (v === s.tb ? "a" : v ? "b" : ""));
    if (hexWin(asA, s.turn === s.tb ? "a" : "b")) return end(s, s.turn);
    return pass(s);
  },
  view: (s, c) => `<div class="pg-hex tb-${s.tb}" style="--n:${HX}">${range(HX).map((y) => `<div class="hx-row" style="--y:${y}">${range(HX).map((x) => { const i = y * HX + x, v = s.b[i]; return !s.over && c.my && !v ? `<button type="button" class="hx" data-mv="${i}"></button>` : `<span class="hx ${v ? "o-" + v : ""} ${i === s.last ? "last" : ""}"></span>`; }).join("")}</div>`).join("")}</div>` +
    note(`${c.you(s.tb)} ${s.tb === c.me ? "join" : "joins"} top and bottom; ${c.you(other(s.tb))} ${s.tb === c.me ? "joins" : "join"} left and right.`),
};
const GO = 7;
function groupAt(b, i) {
  const p = b[i], seen = new Set([i]), q = [i], libs = new Set();
  while (q.length) {
    const j = q.pop(), x = j % GO, y = Math.floor(j / GO);
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy; if (nx < 0 || nx >= GO || ny < 0 || ny >= GO) continue;
      const k = ny * GO + nx;
      if (!b[k]) libs.add(k); else if (b[k] === p && !seen.has(k)) { seen.add(k); q.push(k); }
    }
  }
  return { stones: [...seen], libs: libs.size };
}
const goCapture = {
  id: "capture", name: "First Capture", icon: "circle", cat: "Board", blurb: "Surround a stone to win.",
  how: "Place stones on the points. A group of stones with no empty points next to it is captured. Capture any stone to win. You can't place a stone where it would have no empty neighbours unless it captures.",
  init: (c) => ({ b: Array(GO * GO).fill(""), turn: c.first, last: -1 }),
  moves(s) { return range(GO * GO).filter((i) => !s.b[i] && this.legal(s, i)).map(String); },
  legal(s, i) { const b = s.b.slice(); b[i] = s.turn; if (capt(b, i).length) return true; return groupAt(b, i).libs > 0; },
  act(s, d) {
    const i = +d.mv; if (!(i >= 0 && i < GO * GO) || s.b[i]) return "That point is taken";
    if (!this.legal(s, i)) return "That stone would have no room to breathe";
    s.b[i] = s.turn; s.last = i;
    const cap = capt(s.b, i);
    if (cap.length) { s.cap = cap; cap.forEach((j) => (s.b[j] = "")); return end(s, s.turn); }
    pass(s);
    if (!this.moves(s).length) return end(s, "draw");
    return s;
  },
  view: (s, c) => grid(GO, s.b.map((v, i) => cell(i, v ? disc(v, i === s.last ? "drop" : "") : (s.cap || []).includes(i) ? `<i class="pc pc-${other(s.win || "a")} ghost"></i>` : "", { mv: !s.over && c.my && !v ? i : null, cls: "gopt" })), "go"),
};
const capt = (b, i) => { const out = []; const x = i % GO, y = Math.floor(i / GO); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = x + dx, ny = y + dy; if (nx < 0 || nx >= GO || ny < 0 || ny >= GO) continue; const k = ny * GO + nx; if (b[k] && b[k] !== b[i] && !out.includes(k)) { const g = groupAt(b, k); if (!g.libs) out.push(...g.stones); } } return [...new Set(out)]; };

// ───────── morris games ─────────
function morris({ id, name, pts, adj, mills, pieces, blurb, how, draw, fly = true }) {
  const millAt = (b, i) => mills.some((m) => m.includes(i) && m.every((j) => b[j] === b[i]));
  const canMove = (s, p) => {
    const left = s.hand[p] > 0; if (left) return pts.some((_, i) => !s.b[i]);
    const flying = fly && s.count[p] === 3;
    return pts.some((_, i) => s.b[i] === p && (flying ? s.b.some((v) => !v) : adj[i].some((j) => !s.b[j])));
  };
  return {
    id, name, icon: "grid", cat: "Board", blurb, how,
    init: (c) => ({ b: Array(pts.length).fill(""), hand: { a: pieces, b: pieces }, count: { a: 0, b: 0 }, turn: c.first, phase: "play", last: [] }),
    moves(s) {
      const p = s.turn, out = [];
      if (s.phase === "remove") { const theirs = pts.map((_, i) => i).filter((i) => s.b[i] === other(p)); const free = theirs.filter((i) => !millAt(s.b, i)); return (free.length ? free : theirs).map((i) => "x" + i); }
      if (s.hand[p] > 0) return pts.map((_, i) => i).filter((i) => !s.b[i]).map(String);
      const flying = fly && s.count[p] === 3;
      pts.forEach((_, i) => { if (s.b[i] !== p) return; (flying ? pts.map((_, j) => j) : adj[i]).forEach((j) => { if (!s.b[j]) out.push(`${i}-${j}`); }); });
      return out;
    },
    act(s, d) {
      if (!this.moves(s).includes(String(d.mv))) return s.phase === "remove" ? "Pick one of their pieces to take" : "You can't move there";
      const p = s.turn, mv = String(d.mv);
      s.quiet = (s.quiet || 0) + 1;
      if (mv[0] === "x") { const i = +mv.slice(1); s.b[i] = ""; s.count[other(p)]--; s.phase = "play"; s.last = [i]; s.say = "took a piece"; s.quiet = 0; }
      else {
        let to;
        if (mv.includes("-")) { const [f, t] = mv.split("-").map(Number); s.b[f] = ""; s.b[t] = p; to = t; s.last = [f, t]; }
        else { to = +mv; s.b[to] = p; s.hand[p]--; s.count[p]++; s.last = [to]; }
        if (millAt(s.b, to)) { s.phase = "remove"; s.say = "made a line and took a piece"; return s; }
      }
      const o = other(p);
      if (s.hand[o] === 0 && s.count[o] < 3) return end(s, p);
      if (s.quiet >= 120) { s.say = "moved. 60 moves each without taking a piece: it's a draw"; return end(s, "draw"); }
      s.turn = o;
      if (!canMove(s, o)) return end(s, p);
      return s;
    },
    view(s, c) {
      const mvs = !s.over && c.my ? this.moves(s) : [], sel = c.ui.sel != null ? +c.ui.sel : -1;
      const placing = s.phase === "play" && s.hand[c.me] > 0;
      const tgt = new Map(mvs.filter((m) => m.startsWith(sel + "-")).map((m) => [+m.split("-")[1], m]));
      const from = new Set(mvs.filter((m) => m.includes("-")).map((m) => +m.split("-")[0]));
      return `<div class="pg-morris"><svg viewBox="-8 -8 116 116" class="mo-lines">${draw}</svg>${pts.map(([x, y], i) => {
        const v = s.b[i], st = `left:${x}%;top:${y}%`, cls = `mo-pt ${v ? "o-" + v : ""} ${s.last.includes(i) ? "last" : ""} ${i === sel ? "sel" : ""}`;
        if (mvs.includes("x" + i)) return `<button type="button" class="${cls} take" style="${st}" data-mv="x${i}"></button>`;
        if (placing && mvs.includes(String(i))) return `<button type="button" class="${cls} open" style="${st}" data-mv="${i}"></button>`;
        if (tgt.has(i)) return `<button type="button" class="${cls} open" style="${st}" data-mv="${tgt.get(i)}"></button>`;
        if (from.has(i)) return `<button type="button" class="${cls} can" style="${st}" data-ui="sel:${i}"></button>`;
        return `<span class="${cls}" style="${st}"></span>`;
      }).join("")}</div>` + note(`In hand: you ${s.hand[c.me]}, ${esc(c.nick(other(c.me)))} ${s.hand[other(c.me)]}${s.phase === "remove" && c.my ? " · Take one of their pieces" : ""}`);
    },
  };
}
// three in a row on a 3×3 with diagonals through the middle
const P3 = [[0, 0], [50, 0], [100, 0], [0, 50], [50, 50], [100, 50], [0, 100], [50, 100], [100, 100]];
const A3 = [[1, 3, 4], [0, 2, 4], [1, 5, 4], [0, 6, 4], [0, 1, 2, 3, 5, 6, 7, 8], [2, 8, 4], [3, 7, 4], [6, 8, 4], [7, 5, 4]];
const M3 = lines(3, 3, 3);
const three = morris({ id: "threemen", name: "Three Stones", pts: P3, adj: A3, mills: M3, pieces: 3, fly: false, blurb: "Place three stones, then slide to make a line.",
  how: "Each of you places three stones, then slides one at a time along the lines to a free point next to it. Make three in a row (across, down or diagonal) to win.",
  draw: `<path d="M0 0H100V100H0Z M50 0V100 M0 50H100 M0 0L100 100 M100 0L0 100"/>` });
// in this one a line wins outright, so wrap act
const _threeAct = three.act;
three.act = function (s, d) { const r = _threeAct.call(this, s, d); if (typeof r === "object" && r.phase === "remove") { r.phase = "play"; return end(r, r.turn); } return r; };
// nine stones: three squares joined in the middle of each side
const P9 = [], A9 = [];
[[0, 100], [16.5, 83.5], [33, 67]].forEach(([lo, hi]) => { const m = 50; [[lo, lo], [m, lo], [hi, lo], [hi, m], [hi, hi], [m, hi], [lo, hi], [lo, m]].forEach((p) => P9.push(p)); });
for (let r = 0; r < 3; r++) for (let k = 0; k < 8; k++) { const i = r * 8 + k, a = [r * 8 + ((k + 1) % 8), r * 8 + ((k + 7) % 8)]; if (k % 2) { if (r > 0) a.push(i - 8); if (r < 2) a.push(i + 8); } A9[i] = a; }
const M9 = [];
for (let r = 0; r < 3; r++) for (const k of [0, 2, 4, 6]) M9.push([r * 8 + k, r * 8 + k + 1, r * 8 + ((k + 2) % 8)]);
for (const k of [1, 3, 5, 7]) M9.push([k, k + 8, k + 16]);
const nine = morris({ id: "ninemen", name: "Mill", pts: P9, adj: A9, mills: M9, pieces: 9, blurb: "Classic mill: make lines, take pieces.",
  how: "Place your nine pieces, then move them along the lines. Every time you make a line of three you take one of the other player's pieces (not from a line, unless that's all they have). With three pieces left you can jump anywhere. Leave them with two pieces or no moves to win.",
  draw: `<path d="M0 0H100V100H0Z M16.5 16.5H83.5V83.5H16.5Z M33 33H67V67H33Z M50 0V33 M50 67V100 M0 50H33 M67 50H100"/>` });

// ───────── pawn races ─────────
function pawnRace({ id, name, w, h, rows, blurb }) {
  const dir = (s, p) => (p === s.up ? -1 : 1);
  const legal = (s) => {
    const p = s.turn, dy = dir(s, p), out = [];
    s.b.forEach((v, i) => {
      if (v !== p) return; const x = i % w, y = Math.floor(i / w), ny = y + dy; if (ny < 0 || ny >= h) return;
      for (const dx of [-1, 0, 1]) { const nx = x + dx; if (nx < 0 || nx >= w) continue; const j = ny * w + nx; if (dx === 0 ? !s.b[j] : s.b[j] !== p && (id === "breakthrough" || s.b[j] === other(p))) out.push(`${i}-${j}`); }
    });
    return out;
  };
  return {
    id, name, icon: "pawn", cat: "Board", blurb,
    how: id === "breakthrough" ? "Move one pawn a step forward or diagonally forward. Capture only diagonally. Reach the far row, or capture every pawn, to win." : "Pawns step straight forward to an empty square or capture diagonally. Reach the far row, take all their pawns, or leave them without a move to win.",
    init(c) { const b = Array(w * h).fill(""); for (let y = 0; y < rows; y++) for (let x = 0; x < w; x++) { b[y * w + x] = other(c.first); b[(h - 1 - y) * w + x] = c.first; } return { b, turn: c.first, up: c.first, last: [] }; },
    moves: legal,
    act(s, d) {
      if (!legal(s).includes(String(d.mv))) return "You can't move there";
      const [f, t] = String(d.mv).split("-").map(Number), p = s.turn; s.b[t] = p; s.b[f] = ""; s.last = [f, t];
      const ty = Math.floor(t / w); if (ty === (p === s.up ? 0 : h - 1)) return end(s, p);
      if (!s.b.includes(other(p))) return end(s, p);
      pass(s); if (!legal(s).length) return end(s, p);
      return s;
    },
    view(s, c) {
      const flip = c.me !== s.up, mvs = !s.over && c.my ? legal(s) : [], sel = c.ui.sel != null ? +c.ui.sel : -1;
      const tgt = new Map(mvs.filter((m) => m.startsWith(sel + "-")).map((m) => [+m.split("-")[1], m])), from = new Set(mvs.map((m) => +m.split("-")[0]));
      const order = range(w * h).map((i) => (flip ? w * h - 1 - i : i));
      return grid(w, order.map((i) => { const v = s.b[i], cls = `${(i % w + Math.floor(i / w)) % 2 ? "dk" : "lt"} ${s.last.includes(i) ? "last" : ""} ${i === sel ? "sel" : ""}`, inner = v ? `<i class="pc pc-${v} pawn"></i>` : tgt.has(i) ? `<i class="dot"></i>` : "";
        return tgt.has(i) ? cell(i, inner, { mv: tgt.get(i), cls }) : from.has(i) ? cell(i, inner, { ui: `sel:${i}`, cls: cls + " can" }) : cell(i, inner, { cls }); }), "checker");
    },
  };
}

// ───────── more strategy ─────────
const DM = 6;
const domino = {
  id: "dominoes", name: "Domino Tiling", icon: "grid", cat: "Board", blurb: "Lay dominoes until someone runs out of room.",
  how: "The starter lays dominoes standing up (two squares tall); the other lays them flat (two squares wide). Tap the top or left square of where it should go. Whoever can't lay a domino loses.",
  init: (c) => ({ b: Array(DM * DM).fill(""), turn: c.first, vert: c.first, last: [] }),
  moves(s) { const v = s.turn === s.vert; return range(DM * DM).filter((i) => v ? i + DM < DM * DM && !s.b[i] && !s.b[i + DM] : i % DM < DM - 1 && !s.b[i] && !s.b[i + 1]).map(String); },
  act(s, d) {
    if (!this.moves(s).includes(String(d.mv))) return "There's no room for it there";
    const i = +d.mv, j = s.turn === s.vert ? i + DM : i + 1; s.b[i] = s.b[j] = s.turn; s.last = [i, j];
    pass(s); if (!this.moves(s).length) return end(s, other(s.turn));
    return s;
  },
  view(s, c) { const ok = new Set(!s.over && c.my ? this.moves(s).map(Number) : []); return note(`${c.you(s.vert)} ${s.vert === c.me ? "lay" : "lays"} dominoes standing up.`) + grid(DM, s.b.map((v, i) => cell(i, "", { mv: ok.has(i) ? i : null, cls: `dom ${v ? "o-" + v : ""} ${s.last.includes(i) ? "last" : ""}` })), "dom-board"); },
};
const SIM_P = range(6).map((k) => [50 + 44 * Math.cos((Math.PI / 3) * k - Math.PI / 2), 50 + 44 * Math.sin((Math.PI / 3) * k - Math.PI / 2)]);
const SIM_E = []; for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) SIM_E.push([i, j]);
const sim = {
  id: "sim", name: "No Triangles", icon: "hexagon", cat: "Board", blurb: "Colour lines; don't close a triangle.",
  how: "Six dots, fifteen lines. Take turns colouring a line. If three of your lines make a triangle between three dots, you lose.",
  init: (c) => ({ e: Array(15).fill(""), turn: c.first }),
  moves: (s) => range(15).filter((i) => !s.e[i]).map(String),
  act(s, d) {
    const i = +d.mv; if (!(i >= 0 && i < 15) || s.e[i]) return "That line is taken";
    s.e[i] = s.turn; s.last = i;
    const has = (a, b) => s.e[SIM_E.findIndex(([x, y]) => (x === Math.min(a, b) && y === Math.max(a, b)))] === s.turn;
    for (let a = 0; a < 6; a++) for (let b = a + 1; b < 6; b++) for (let k = b + 1; k < 6; k++) if (has(a, b) && has(b, k) && has(a, k)) { s.tri = [a, b, k]; return end(s, other(s.turn)); }
    return pass(s);
  },
  view: (s, c) => `<svg class="pg-sim" viewBox="0 0 100 100">${SIM_E.map(([a, b], i) => { const [x1, y1] = SIM_P[a], [x2, y2] = SIM_P[b], v = s.e[i]; return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="sl ${v ? "o-" + v : ""} ${i === s.last ? "last" : ""}"/>${!s.over && c.my && !v ? `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="hit" data-mv="${i}"/>` : ""}`; }).join("")}${SIM_P.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.4" class="sd"/>`).join("")}</svg>`,
};
// sixteen pieces, each tall/short, dark/light, round/square, solid/hollow
const traitsSvg = (k) => { const tall = k & 1, dark = k & 2, round = k & 4, hollow = k & 8, h = tall ? 30 : 18, y = 34 - h, fill = dark ? "var(--pdark)" : "var(--plight)";
  const shape = round ? `<rect x="7" y="${y}" width="22" height="${h}" rx="11"/>` : `<rect x="7" y="${y}" width="22" height="${h}" rx="3"/>`;
  return `<svg class="tr" viewBox="0 0 36 36"><g fill="${fill}" stroke="${dark ? "var(--plight)" : "var(--pdark)"}" stroke-width="1.5">${shape}</g>${hollow ? `<circle cx="18" cy="${y + 7}" r="4" fill="var(--pbg)"/>` : ""}</svg>`; };
const traits = {
  id: "traits", name: "Four Traits", icon: "cube", cat: "Board", blurb: "Give your rival the piece they must place.",
  how: "Sixteen pieces differ in four ways: tall or short, dark or light, round or square, hollow or solid. You choose the piece the other player must place. Place four in a row that share any one trait to win.",
  init: (c) => ({ b: Array(16).fill(-1), left: range(16), give: null, turn: c.first, phase: "give" }),
  moves: (s) => (s.phase === "give" ? s.left.map((k) => "g" + k) : range(16).filter((i) => s.b[i] < 0).map(String)),
  act(s, d) {
    const mv = String(d.mv);
    if (s.phase === "give") { const k = +mv.slice(1); if (mv[0] !== "g" || !s.left.includes(k)) return "Pick a piece to give"; s.give = k; s.left = s.left.filter((x) => x !== k); s.phase = "place"; return pass(s); }
    const i = +mv; if (s.b[i] >= 0) return "That square is taken";
    s.b[i] = s.give; s.give = null; s.last = i;
    for (const l of lines(4, 4, 4)) { if (l.some((j) => s.b[j] < 0)) continue; const v = l.map((j) => s.b[j]); if ([1, 2, 4, 8].some((bit) => v.every((x) => x & bit) || v.every((x) => !(x & bit)))) { s.line = l; return end(s, s.turn); } }
    if (!s.left.length) return end(s, "draw");
    s.phase = "give"; return s;
  },
  view(s, c) {
    const place = !s.over && c.my && s.phase === "place", give = !s.over && c.my && s.phase === "give";
    return `<div class="tr-give">${s.give != null ? `<span>${s.phase === "place" ? (c.my ? "Place this piece:" : `${esc(c.nick(s.turn))} is placing:`) : ""}</span>${traitsSvg(s.give)}` : `<span>${give ? "Pick the piece they have to place" : `${esc(c.nick(s.turn))} is choosing a piece for you`}</span>`}</div>` +
      grid(4, s.b.map((v, i) => cell(i, v >= 0 ? traitsSvg(v) : "", { mv: place && v < 0 ? i : null, cls: `trc ${(s.line || []).includes(i) ? "hot" : ""} ${i === s.last ? "last" : ""}` })), "traits-board") +
      `<div class="tr-pool">${s.left.map((k) => give ? `<button type="button" data-mv="g${k}">${traitsSvg(k)}</button>` : `<span>${traitsSvg(k)}</span>`).join("")}</div>`;
  },
};
const IS = 6;
const isolation = {
  id: "isolation", name: "Isolation", icon: "grid", cat: "Board", blurb: "Move, then knock out a square. Don't get boxed in.",
  how: "On your turn move your piece one step in any direction (diagonals too) to an open square, then knock out any open square. Whoever can't move loses.",
  init: (c) => ({ b: Array(IS * IS).fill(""), pos: { [c.first]: IS * IS - 1 - 2, [other(c.first)]: 2 }, turn: c.first, phase: "move", gone: [] }),
  steps(s, p) { const i = s.pos[p], x = i % IS, y = Math.floor(i / IS), out = []; for (const [dx, dy] of D8) { const nx = x + dx, ny = y + dy, j = ny * IS + nx; if (nx >= 0 && nx < IS && ny >= 0 && ny < IS && !s.gone.includes(j) && j !== s.pos.a && j !== s.pos.b) out.push(j); } return out; },
  moves(s) { if (s.phase === "move") return this.steps(s, s.turn).map((j) => "m" + j); return range(IS * IS).filter((j) => !s.gone.includes(j) && j !== s.pos.a && j !== s.pos.b).map((j) => "x" + j); },
  act(s, d) {
    if (!this.moves(s).includes(String(d.mv))) return s.phase === "move" ? "Move one step to an open square" : "Knock out an open square";
    const j = +String(d.mv).slice(1);
    if (s.phase === "move") { s.pos[s.turn] = j; s.phase = "remove"; return s; }
    s.gone.push(j); s.phase = "move"; pass(s);
    if (!this.steps(s, s.turn).length) return end(s, other(s.turn));
    return s;
  },
  view(s, c) {
    const mvs = !s.over && c.my ? new Set(this.moves(s)) : new Set();
    return note(!s.over && c.my ? (s.phase === "move" ? "Step to a glowing square" : "Now knock out a square") : "") + grid(IS, range(IS * IS).map((i) => {
      const who = s.pos.a === i ? "a" : s.pos.b === i ? "b" : "", gone = s.gone.includes(i);
      return cell(i, who ? disc(who) : "", { mv: mvs.has("m" + i) ? "m" + i : mvs.has("x" + i) ? "x" + i : null, cls: `${gone ? "gone" : ""} ${mvs.has("m" + i) ? "step" : ""}` });
    }), "iso");
  },
};

// ───────── chance boards ─────────
const SNL = { 3: 22, 8: 30, 17: 4, 20: 41, 28: 76, 32: 10, 36: 57, 48: 26, 51: 67, 62: 19, 64: 60, 71: 92, 80: 99, 88: 24, 93: 73, 95: 75, 98: 79 };
const ladders = {
  id: "ladders", name: "Snakes and Ladders", icon: "dice", cat: "Dice & cards", blurb: "Roll, climb, slide. First to 100.",
  how: "Roll the die and move. Land at the foot of a ladder to climb it; land on a snake's head to slide down. You need the exact roll to land on 100; too much and you bounce back.",
  init: (c) => ({ pos: { a: 0, b: 0 }, turn: c.first, roll: 0 }),
  moves: () => ["roll"],
  act(s, d, c) {
    if (d.mv !== "roll") return "Roll the die";
    const r = die(c.rnd), p = s.turn; let n = s.pos[p] + r; if (n > 100) n = 200 - n;
    let jump = ""; if (SNL[n]) { jump = SNL[n] > n ? ` and climbed to ${SNL[n]}` : ` and slid down to ${SNL[n]}`; n = SNL[n]; }
    s.pos[p] = n; s.roll = r; s.say = `rolled a ${r}${jump}`;
    if (n === 100) return end(s, p);
    if (r !== 6) pass(s); else s.say += ": another roll";
    return s;
  },
  view(s, c) {
    const cells = [];
    for (let row = 9; row >= 0; row--) for (let k = 0; k < 10; k++) { const n = row * 10 + (row % 2 ? 10 - k : k + 1), t = SNL[n];
      cells.push(`<span class="sl-c ${t ? (t > n ? "up" : "down") : ""}"><small>${n}</small>${t ? `<em>${t > n ? "↑" : "↓"}${t}</em>` : ""}${s.pos.a === n ? disc("a") : ""}${s.pos.b === n ? disc("b") : ""}</span>`); }
    return `<div class="pg-snl">${cells.join("")}</div>${s.roll ? `<div class="pg-dice">${dieFace(s.roll)}</div>` : ""}` + (!s.over && c.my ? btns([["roll", "Roll the die", "primary"]]) : "") + note(`Start: ${["a", "b"].filter((p) => !s.pos[p]).map(c.you).join(" and ") || "everyone's on the board"}`);
  },
};
const dieFace = (n, held, mv) => { const P = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] }[n] || []; const inner = range(9).map((i) => `<i class="${P.includes(i) ? "on" : ""}"></i>`).join(""); return mv ? `<button type="button" class="die ${held ? "held" : ""}" data-mv="${mv}">${inner}</button>` : `<span class="die ${held ? "held" : ""}">${inner}</span>`; };

// ───────── sea battle (fleets are hidden on screen, not cryptographically) ─────────
const SB = 8, FLEET = [4, 3, 3, 2, 2];
function randomFleet(rnd) {
  for (;;) {
    const b = Array(SB * SB).fill(0), ships = []; let ok = true;
    for (const len of FLEET) {
      let placed = false;
      for (let t = 0; t < 200 && !placed; t++) {
        const v = rnd() < 0.5, x = Math.floor(rnd() * (v ? SB : SB - len + 1)), y = Math.floor(rnd() * (v ? SB - len + 1 : SB));
        const cells = range(len).map((k) => (v ? (y + k) * SB + x : y * SB + x + k));
        if (cells.every((i) => !b[i])) { cells.forEach((i) => (b[i] = 1)); ships.push(cells); placed = true; }
      }
      if (!placed) { ok = false; break; }
    }
    if (ok) return ships;
  }
}
const seaBattle = {
  id: "sea", name: "Sea Battle", icon: "anchor", cat: "Board", blurb: "Hide your fleet, hunt theirs.",
  how: "Each of you gets a fleet of five ships (shuffle until you like it), then you take turns firing at the other's waters. A hit lets you fire again. Sink every ship to win. (Fleets are hidden on screen, so no peeking.)",
  init: (c) => ({ setup: true, r: 1, fleet: {}, shots: { a: [], b: [] }, turn: null, first: c.first }),
  simul: (s) => !!s.setup,
  submit(s, d, c) { if (d.mv !== "ready") return "Shuffle your fleet, then press Ready"; return { v: c.ui.fleet || randomFleet(c.rnd) }; },
  resolve(s, p) { s.fleet = { a: p.a, b: p.b }; s.setup = false; s.turn = s.first; s.r = 2; return s; },
  moves: (s) => (s.setup ? [] : range(SB * SB).filter((i) => !s.shots[s.turn].includes(i)).map(String)),
  act(s, d) {
    const i = +d.mv, p = s.turn, o = other(p); if (!(i >= 0 && i < SB * SB) || s.shots[p].includes(i)) return "Fire at a square you haven't tried";
    s.shots[p].push(i);
    const hit = s.fleet[o].some((sh) => sh.includes(i));
    if (hit) {
      const ship = s.fleet[o].find((sh) => sh.includes(i)), sunk = ship.every((k) => s.shots[p].includes(k));
      s.say = sunk ? "sank a ship: another shot" : "hit! Another shot";
      if (s.fleet[o].every((sh) => sh.every((k) => s.shots[p].includes(k)))) return end(s, p);
      return s;
    }
    s.say = "missed"; return pass(s);
  },
  view(s, c) {
    if (s.setup) {
      const f = c.ui.fleet || (c.ui.fleet = randomFleet(c.rnd)), mine = new Set(f.flat());
      return c.mine ? note(`Ready. Waiting for ${esc(c.nick(c.other))} to place their fleet…`) + grid(SB, range(SB * SB).map((i) => cell(i, "", { cls: `sea ${mine.has(i) ? "ship" : ""}` })), "sea-board small") :
        note("Your fleet. Shuffle until you like it, then press Ready.") + grid(SB, range(SB * SB).map((i) => cell(i, "", { cls: `sea ${mine.has(i) ? "ship" : ""}` })), "sea-board") +
        `<div class="pg-btns"><button type="button" class="btn ghost" data-ui="fleet:">Shuffle</button><button type="button" class="btn primary" data-mv="ready">Ready</button></div>`;
    }
    const me = c.me, o = c.other, theirShips = new Set(s.fleet[o].flat()), myShips = new Set(s.fleet[me].flat());
    const sunkCells = (p, q) => s.fleet[q].filter((sh) => sh.every((k) => s.shots[p].includes(k))).flat();
    const theirSunk = new Set(sunkCells(me, o));
    return `<small class="pg-label">Their waters</small>` + grid(SB, range(SB * SB).map((i) => { const shot = s.shots[me].includes(i), hit = shot && theirShips.has(i);
      return cell(i, shot ? `<i class="${hit ? "hit" : "miss"}"></i>` : "", { mv: !s.over && c.my && !shot ? i : null, cls: `sea ${theirSunk.has(i) ? "sunk" : ""} ${s.over && theirShips.has(i) ? "ship" : ""}` }); }), "sea-board") +
      `<small class="pg-label">Your fleet</small>` + grid(SB, range(SB * SB).map((i) => { const shot = s.shots[o].includes(i); return cell(i, shot ? `<i class="${myShips.has(i) ? "hit" : "miss"}"></i>` : "", { cls: `sea ${myShips.has(i) ? "ship" : ""}` }); }), "sea-board small");
  },
};
const MN = 8, MINES = 10;
const mines = {
  id: "mines", name: "Mine Field", icon: "flag", cat: "Board", blurb: "Take turns uncovering squares. Hit a mine, you lose.",
  how: "Ten mines hide in the field. Take turns uncovering a square; numbers tell you how many mines touch it. Uncover a mine and you lose. If every safe square is uncovered, it's a draw.",
  init(c) { const m = shuffle(range(MN * MN), c.rnd).slice(0, MINES); return { m, open: [], turn: c.first }; },
  moves: (s) => range(MN * MN).filter((i) => !s.open.includes(i)).map(String),
  act(s, d) {
    const i = +d.mv; if (!(i >= 0 && i < MN * MN) || s.open.includes(i)) return "Pick a covered square";
    if (s.m.includes(i)) { s.open.push(i); s.boom = i; return end(s, other(s.turn)); }
    const q = [i];
    while (q.length) { const j = q.pop(); if (s.open.includes(j)) continue; s.open.push(j); if (!nearMines(s, j)) nbrs(j).forEach((k) => { if (!s.open.includes(k) && !s.m.includes(k)) q.push(k); }); }
    if (s.open.length >= MN * MN - MINES) return end(s, "draw");
    return pass(s);
  },
  view: (s, c) => grid(MN, range(MN * MN).map((i) => { const op = s.open.includes(i) || (s.over && s.m.includes(i)), n = nearMines(s, i);
    return cell(i, op ? (s.m.includes(i) ? `<i class="mine ${i === s.boom ? "boom" : ""}"></i>` : n ? `<b class="n${n}">${n}</b>` : "") : "", { mv: !s.over && c.my && !op ? i : null, cls: `mf ${op ? "open" : ""}` }); }), "mine-board"),
};
const nbrs = (i) => { const x = i % MN, y = Math.floor(i / MN), out = []; for (const [dx, dy] of D8) { const nx = x + dx, ny = y + dy; if (nx >= 0 && nx < MN && ny >= 0 && ny < MN) out.push(ny * MN + nx); } return out; };
const nearMines = (s, i) => nbrs(i).filter((k) => s.m.includes(k)).length;

export const BOARD = [
  rowGame({ id: "ttt", name: "Tic-Tac-Toe", icon: "x", w: 3, h: 3, n: 3, xo: true, blurb: "The classic. Three in a row.", how: "Take turns marking squares. Three in a row (across, down or diagonal) wins." }),
  rowGame({ id: "four", name: "Four in a Row", icon: "circle", w: 7, h: 6, n: 4, gravity: true, blurb: "Drop discs, connect four.", how: "Drop a disc into a column; it falls to the lowest free space. Four of yours in a row (across, down or diagonal) wins." }),
  rowGame({ id: "five", name: "Five in a Row", icon: "circle", w: 13, h: 13, n: 5, blurb: "Big board, five in a line.", how: "Take turns placing stones anywhere. The first to get five in a row in any direction wins." }),
  rowGame({ id: "sixsix", name: "Six by Six", icon: "x", w: 6, h: 6, n: 4, xo: true, blurb: "Tic-tac-toe on a bigger board: four to win.", how: "Like tic-tac-toe on a 6×6 board, but you need four in a row." }),
  rowGame({ id: "avoid", name: "Avoid Three", icon: "x", w: 4, h: 4, n: 3, xo: true, misere: true, blurb: "Backwards tic-tac-toe: three in a row loses.", how: "Take turns marking squares on a 4×4 board. Whoever makes three in a row (any direction) loses." }),
  rowGame({ id: "dropfive", name: "Drop Five", icon: "circle", w: 9, h: 7, n: 5, gravity: true, blurb: "Like four in a row, but wider and five to win.", how: "Drop discs into a 9-column board. Five in a row in any direction wins." }),
  notakto, wild, ultimate, orderChaos, cube, fifteen,
  checkers,
  reversi({ id: "reversi", name: "Reversi", n: 8, blurb: "Trap and flip their discs." }),
  reversi({ id: "minirev", name: "Mini Reversi", n: 6, blurb: "Reversi on a quick 6×6 board." }),
  dots, sow,
  nimGame({ id: "nim", name: "Sticks", heaps: [3, 5, 7], blurb: "Take sticks. Take the last one to win." }),
  nimGame({ id: "lastloses", name: "Last Stick Loses", heaps: [1, 3, 5, 7], misere: true, blurb: "Take sticks, but don't take the last one." }),
  twentyOne, hex, goCapture, three, nine,
  pawnRace({ id: "breakthrough", name: "Breakthrough", w: 6, h: 6, rows: 2, blurb: "A race of pawns to the far side." }),
  pawnRace({ id: "hexapawn", name: "Three Pawns", w: 3, h: 3, rows: 1, blurb: "Tiny pawn duel on a 3×3 board." }),
  domino, sim, traits, isolation, seaBattle, mines, ladders,
];
export { esc, range, shuffle, die, best, end, pass, btns, note, grid, cell, disc, dieFace };
