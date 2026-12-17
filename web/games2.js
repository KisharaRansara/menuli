// Menuli games, part 2: dice and cards, word games, and party games. Same shape as games.js.
import { other, esc, range, shuffle, die, best, end, pass, btns, note, grid, cell, dieFace } from "./games.js";

const norm = (t) => String(t || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
function close(a, b) { // equal, or one typo away on longer answers
  a = norm(a); b = norm(b); if (!a || !b) return false; if (a === b) return true; if (Math.min(a.length, b.length) < 5 || Math.abs(a.length - b.length) > 1) return false;
  const d = range(b.length + 1); for (let i = 1; i <= a.length; i++) { let prev = d[0]; d[0] = i; for (let j = 1; j <= b.length; j++) { const t = d[j]; d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1)); prev = t; } }
  return d[b.length] <= 1;
}
const form = (fields, button, extra = "") => `<form class="pg-form" data-pform>${fields}<button class="btn primary">${button}</button>${extra}</form>`;
const input = (name, ph, attrs = "") => `<input name="${name}" placeholder="${esc(ph)}" autocomplete="off" ${attrs} />`;
const scoreLine = (s, c, label = "") => `<div class="pg-score"><span class="o-${c.me}">You ${s.score[c.me]}</span><span class="o-${c.other}">${esc(c.nick(c.other))} ${s.score[c.other]}</span>${label ? `<small>${label}</small>` : ""}</div>`;
const waiting = (c) => note(c.mine != null ? `Locked in. Waiting for ${esc(c.nick(c.other))}…` : c.theirsIn ? `${esc(c.nick(c.other))} has answered. Your turn to pick.` : "Pick your answer; you'll both see them at once.");

// ───────── dice & cards ─────────
const pig = {
  id: "pig", name: "Pig", icon: "dice", cat: "Dice & cards", blurb: "Push your luck with one die. First to 50.",
  how: "Roll as many times as you like, adding up the points. Hold to bank them and pass the die. Roll a 1 and you lose everything from this turn. First to 50 banked points wins.",
  init: (c) => ({ score: { a: 0, b: 0 }, pot: 0, roll: 0, turn: c.first }),
  moves: (s) => (s.pot ? ["roll", "hold"] : ["roll"]),
  act(s, d, c) {
    if (d.mv === "roll") { const r = die(c.rnd); s.roll = r; if (r === 1) { s.say = `rolled a 1 and lost ${s.pot} points`; s.pot = 0; return pass(s); } s.pot += r; s.say = `rolled a ${r}`; return s; }
    if (d.mv === "hold" && s.pot) { s.score[s.turn] += s.pot; s.say = `banked ${s.pot}`; s.pot = 0; if (s.score[s.turn] >= 50) return end(s, s.turn); return pass(s); }
    return "Roll or hold";
  },
  view: (s, c) => scoreLine(s, c, "first to 50") + `<div class="pg-dice">${s.roll ? dieFace(s.roll) : ""}<div class="pg-pot"><b>${s.pot}</b><small>this turn</small></div></div>` +
    (!s.over && c.my ? btns([["roll", "Roll", "primary"], ...(s.pot ? [["hold", `Hold ${s.pot}`]] : [])]) : ""),
};
const CATS = [["1", "Ones"], ["2", "Twos"], ["3", "Threes"], ["4", "Fours"], ["5", "Fives"], ["6", "Sixes"], ["k3", "Three alike"], ["k4", "Four alike"], ["fh", "Full house"], ["ss", "Small run"], ["ls", "Big run"], ["y", "Five alike"], ["ch", "Anything"]];
function catScore(k, dice) {
  const cnt = range(7).map((v) => dice.filter((x) => x === v).length), sum = dice.reduce((a, b) => a + b, 0), max = Math.max(...cnt), has = (r) => r.every((v) => cnt[v]);
  if (/^[1-6]$/.test(k)) return cnt[+k] * +k;
  return { k3: max >= 3 ? sum : 0, k4: max >= 4 ? sum : 0, fh: cnt.includes(3) && cnt.includes(2) ? 25 : 0, ss: has([1, 2, 3, 4]) || has([2, 3, 4, 5]) || has([3, 4, 5, 6]) ? 30 : 0, ls: has([1, 2, 3, 4, 5]) || has([2, 3, 4, 5, 6]) ? 40 : 0, y: max === 5 ? 50 : 0, ch: sum }[k];
}
const total = (card) => { const up = range(6).reduce((t, i) => t + (card[String(i + 1)] || 0), 0); return Object.values(card).reduce((a, b) => a + b, 0) + (up >= 63 ? 35 : 0); };
const fiveDice = {
  id: "fivedice", name: "Five Dice", icon: "dice", cat: "Dice & cards", blurb: "Roll five dice up to three times and fill your score card.",
  how: "Each turn roll up to three times; tap dice between rolls to keep them. Then pick a box on your card to score. Upper boxes count that number; runs, full house and five alike score fixed points. 63 or more in the upper boxes adds 35. Highest total after 13 turns each wins.",
  init: (c) => ({ dice: [0, 0, 0, 0, 0], held: [false, false, false, false, false], rolls: 0, card: { a: {}, b: {} }, turn: c.first }),
  moves(s) { const out = []; if (s.rolls < 3) out.push("roll"); if (s.rolls) { CATS.forEach(([k]) => { if (s.card[s.turn][k] == null) out.push("score:" + k); }); if (s.rolls < 3) range(5).forEach((i) => out.push("hold:" + i)); } return out; },
  act(s, d, c) {
    const [a, b] = String(d.mv).split(":");
    if (a === "roll") { if (s.rolls >= 3) return "No rolls left: pick a box"; s.dice = s.dice.map((v, i) => (s.held[i] && s.rolls ? v : die(c.rnd))); s.rolls++; return s; }
    if (a === "hold") { if (!s.rolls || s.rolls >= 3) return "Roll first"; s.held[+b] = !s.held[+b]; return s; }
    if (a === "score") {
      if (!s.rolls || s.card[s.turn][b] != null || !CATS.some(([k]) => k === b)) return "Pick an empty box";
      const v = catScore(b, s.dice); s.card[s.turn][b] = v; s.say = `scored ${v} for ${CATS.find(([k]) => k === b)[1]}`;
      s.dice = [0, 0, 0, 0, 0]; s.held = [false, false, false, false, false]; s.rolls = 0;
      if (["a", "b"].every((p) => Object.keys(s.card[p]).length === CATS.length)) { s.score = { a: total(s.card.a), b: total(s.card.b) }; return end(s, best(s.score)); }
      s.score = { a: total(s.card.a), b: total(s.card.b) };
      return pass(s);
    }
    return "Roll the dice";
  },
  view(s, c) {
    const live = !s.over && c.my, me = c.me, o = c.other;
    const dice = `<div class="pg-dice">${s.dice.map((v, i) => v ? dieFace(v, s.held[i], live && s.rolls && s.rolls < 3 ? "hold:" + i : null) : `<span class="die blank"></span>`).join("")}</div>`;
    const card = `<table class="pg-card"><tr><th></th><th>You</th><th>${esc(c.nick(o))}</th></tr>${CATS.map(([k, l]) => { const mine = s.card[me][k], can = live && s.rolls && mine == null;
      return `<tr><td>${l}</td><td>${can ? `<button type="button" data-mv="score:${k}">${catScore(k, s.dice)}</button>` : mine ?? ""}</td><td>${s.card[o][k] ?? ""}</td></tr>`; }).join("")}<tr class="tot"><td>Total</td><td>${total(s.card[me])}</td><td>${total(s.card[o])}</td></tr></table>`;
    return dice + (live && s.rolls < 3 ? btns([["roll", s.rolls ? `Roll again (${3 - s.rolls} left)` : "Roll", "primary"]]) : "") + (live && s.rolls ? note(s.rolls < 3 ? "Tap dice to keep them, or pick a box" : "Pick a box to score") : "") + card;
  },
};
const SUITS = ["♠", "♥", "♦", "♣"], RANKS = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const deck = (rnd) => shuffle(range(52), rnd);
const rank = (card) => (card % 13) + 1, suit = (card) => SUITS[Math.floor(card / 13)];
const cardHtml = (card, hidden) => hidden ? `<span class="pcard back"></span>` : `<span class="pcard ${suit(card) === "♥" || suit(card) === "♦" ? "red" : ""}"><b>${RANKS[rank(card)]}</b><i>${suit(card)}</i></span>`;
const highLow = {
  id: "highlow", name: "Higher or Lower", icon: "cards", cat: "Dice & cards", blurb: "Guess the next card. First to 7.",
  how: "Guess whether the next card is higher or lower (aces are low). Right: a point and guess again. Wrong: your turn ends. The same rank again is a free pass. First to 7 points wins.",
  init: (c) => { const d = deck(c.rnd); return { deck: d, i: 1, cur: d[0], score: { a: 0, b: 0 }, turn: c.first }; },
  moves: () => ["hi", "lo"],
  act(s, d, c) {
    if (!["hi", "lo"].includes(d.mv)) return "Higher or lower?";
    if (s.i >= s.deck.length) { s.deck = shuffle(s.deck, c.rnd); s.i = 0; }
    const nx = s.deck[s.i++], a = rank(s.cur), b = rank(nx); s.prev = s.cur; s.cur = nx;
    if (a === b) { s.say = "got the same rank: free pass"; return s; }
    if ((b > a) === (d.mv === "hi")) { s.score[s.turn]++; s.say = "guessed right"; if (s.score[s.turn] >= 7) return end(s, s.turn); return s; }
    s.say = "guessed wrong"; return pass(s);
  },
  view: (s, c) => scoreLine(s, c, "first to 7") + `<div class="pg-cards">${s.prev != null ? `<span class="was">${cardHtml(s.prev)}</span>` : ""}${cardHtml(s.cur)}</div>` + (!s.over && c.my ? btns([["hi", "Higher", "primary"], ["lo", "Lower", "primary"]]) : ""),
};
const handVal = (h) => { let t = 0, aces = 0; for (const k of h) { const r = rank(k); t += r === 1 ? 11 : Math.min(r, 10); if (r === 1) aces++; } while (t > 21 && aces--) t -= 10; return t; };
const duel21 = {
  id: "duel21", name: "Twenty-One Duel", icon: "cards", cat: "Dice & cards", blurb: "Get closer to 21 than they do, without going over.",
  how: "You each get two cards. On your turn take another card or stand. Go over 21 and you're out. When you've both stood, closer to 21 wins. Face cards count 10, aces 1 or 11.",
  init(c) { const d = deck(c.rnd); return { deck: d.slice(4), hand: { [c.first]: [d[0], d[2]], [other(c.first)]: [d[1], d[3]] }, done: {}, turn: c.first }; },
  moves: () => ["hit", "stand"],
  act(s, d) {
    const p = s.turn;
    if (d.mv === "hit") { s.hand[p].push(s.deck.shift()); const v = handVal(s.hand[p]); s.say = v > 21 ? "went over 21" : "took a card"; if (v > 21) s.done[p] = "bust"; else if (v === 21) s.done[p] = "stand"; else return s; }
    else if (d.mv === "stand") { s.done[p] = "stand"; s.say = "stood"; } else return "Card or stand?";
    const o = other(p);
    if (!s.done[o]) { s.turn = o; return s; }
    const va = handVal(s.hand.a), vb = handVal(s.hand.b), ba = va > 21, bb = vb > 21;
    s.score = { a: va, b: vb };
    return end(s, ba && bb ? "draw" : ba ? "b" : bb ? "a" : va === vb ? "draw" : va > vb ? "a" : "b");
  },
  view(s, c) {
    const me = c.me, o = c.other;
    return `<small class="pg-label">${esc(c.nick(o))}${s.over ? ` · ${handVal(s.hand[o])}` : ""}${s.done[o] === "bust" ? " · over" : s.done[o] ? " · stands" : ""}</small><div class="pg-cards">${s.hand[o].map((k, i) => cardHtml(k, !s.over && i > 0)).join("")}</div>
      <small class="pg-label">You · ${handVal(s.hand[me])}${s.done[me] === "bust" ? " · over" : s.done[me] ? " · standing" : ""}</small><div class="pg-cards">${s.hand[me].map((k) => cardHtml(k)).join("")}</div>` +
      (!s.over && c.my ? btns([["hit", "Another card", "primary"], ["stand", "Stand"]]) : "");
  },
};
const FACES = ["🍓", "🌙", "🐢", "🎈", "🍩", "🌵", "⚡", "🐙", "🎧", "🍉", "🦊", "🌻"];
const memory = {
  id: "memory", name: "Memory Match", icon: "cards", cat: "Dice & cards", blurb: "Flip two cards, find the pairs.",
  how: "Flip two cards. A pair stays yours and you go again; no pair and they flip back for the other player. Most pairs wins.",
  init: (c) => ({ cards: shuffle([...range(10), ...range(10)], c.rnd), gone: Array(20).fill(""), up: [], peek: [], score: { a: 0, b: 0 }, turn: c.first }),
  moves: (s) => range(20).filter((i) => !s.gone[i] && !s.up.includes(i)).map(String),
  act(s, d) {
    const i = +d.mv; if (s.gone[i] || s.up.includes(i)) return "Pick a face-down card";
    s.peek = []; s.up.push(i);
    if (s.up.length < 2) return s;
    const [x, y] = s.up; s.up = [];
    if (s.cards[x] === s.cards[y]) { s.gone[x] = s.gone[y] = s.turn; s.score[s.turn]++; s.say = "found a pair"; if (s.gone.every(Boolean)) return end(s, best(s.score)); return s; }
    s.peek = [x, y]; s.say = "missed"; return pass(s);
  },
  view: (s, c) => scoreLine(s, c) + grid(5, s.cards.map((f, i) => { const open = s.gone[i] || s.up.includes(i) || s.peek.includes(i);
    return cell(i, open ? `<span class="face">${FACES[f]}</span>` : "", { mv: !s.over && c.my && !s.gone[i] && !s.up.includes(i) ? i : null, cls: `mm ${open ? "open" : ""} ${s.gone[i] ? "o-" + s.gone[i] : ""} ${s.peek.includes(i) ? "peek" : ""}` }); }), "mem-board"),
};
const RPS = { rock: "✊", paper: "✋", scissors: "✌️" }, BEATS = { rock: "scissors", paper: "rock", scissors: "paper" };
const rps = {
  id: "rps", name: "Rock Paper Scissors", icon: "hand", cat: "Dice & cards", blurb: "Pick at the same time. First to 3.",
  how: "You both pick rock, paper or scissors without seeing each other's. Rock beats scissors, scissors beats paper, paper beats rock. First to 3 wins.",
  init: () => ({ r: 1, score: { a: 0, b: 0 }, hist: [], turn: null }),
  simul: () => true, simMoves: () => Object.keys(RPS),
  submit: (s, d) => (RPS[d.mv] ? { v: d.mv } : "Pick one"),
  resolve(s, p) {
    const w = p.a === p.b ? null : BEATS[p.a] === p.b ? "a" : "b"; if (w) s.score[w]++;
    s.hist.unshift({ a: p.a, b: p.b, w }); s.hist = s.hist.slice(0, 5); s.r++;
    if (w && s.score[w] >= 3) return end(s, w); return s;
  },
  view(s, c) {
    const h = s.hist[0];
    return scoreLine(s, c, "first to 3") + (h ? `<div class="rps-last"><span>${RPS[h[c.me]]}<small>You</small></span><b>${h.w ? (h.w === c.me ? "You win the round" : `${esc(c.nick(c.other))} wins it`) : "Same! No point"}</b><span>${RPS[h[c.other]]}<small>${esc(c.nick(c.other))}</small></span></div>` : "") +
      (!s.over ? waiting(c) + `<div class="pg-btns big">${Object.entries(RPS).map(([k, e]) => `<button type="button" class="btn ${c.mine === k ? "primary" : "ghost"}" data-mv="${k}" ${c.mine ? "disabled" : ""}>${e}<small>${k}</small></button>`).join("")}</div>` : "");
  },
};
const oddsEvens = {
  id: "oddsevens", name: "Odds and Evens", icon: "hand", cat: "Dice & cards", blurb: "Show 1 to 5 fingers. Odd or even total?",
  how: "The starter is Odd, the other is Even. You both secretly pick 1 to 5 fingers. If the total is odd, Odd scores; if even, Even scores. First to 5 wins.",
  init: (c) => ({ r: 1, odd: c.first, score: { a: 0, b: 0 }, last: null, turn: null }),
  simul: () => true, simMoves: () => ["1", "2", "3", "4", "5"],
  submit: (s, d) => (/^[1-5]$/.test(d.mv) ? { v: +d.mv } : "Pick 1 to 5"),
  resolve(s, p) { const t = p.a + p.b, w = t % 2 ? s.odd : other(s.odd); s.score[w]++; s.last = { a: p.a, b: p.b, t, w }; s.r++; if (s.score[w] >= 5) return end(s, w); return s; },
  view: (s, c) => scoreLine(s, c, `${c.you(s.odd)} ${s.odd === c.me ? "are" : "is"} Odd`) + (s.last ? `<div class="rps-last"><span>${Number(s.last[c.me])}<small>You</small></span><b>${Number(s.last.t)}: ${s.last.t % 2 ? "odd" : "even"}</b><span>${Number(s.last[c.other])}<small>${esc(c.nick(c.other))}</small></span></div>` : "") +
    (!s.over ? waiting(c) + `<div class="pg-btns big">${range(5).map((k) => `<button type="button" class="btn ${c.mine === k + 1 ? "primary" : "ghost"}" data-mv="${k + 1}" ${c.mine ? "disabled" : ""}>${k + 1}</button>`).join("")}</div>` : ""),
};

// ───────── word games ─────────
const LETTERS = "QWERTYUIOPASDFGHJKLZXCVBNM".split("");
const wordGuess = {
  id: "wordguess", name: "Guess the Word", icon: "type", cat: "Word", blurb: "One picks a secret word, the other guesses letters.",
  how: "Whoever starts picks a secret word (or two). The other guesses one letter at a time and has 7 lives; each wrong letter costs one. Reveal the whole word to win.",
  init: (c) => ({ setter: c.first, word: "", guessed: [], miss: 0, turn: c.first }),
  moves: (s) => (!s.word ? [{ mv: "set", word: "lantern" }] : LETTERS.filter((l) => !s.guessed.includes(l))),
  act(s, d) {
    if (!s.word) { const w = String(d.word || "").trim().toUpperCase().replace(/\s+/g, " "); if (!/^[A-Z ]{3,24}$/.test(w) || !/[A-Z]{2}/.test(w)) return "Use 3 to 24 letters"; s.word = w; s.say = "picked a word"; return pass(s); }
    const l = String(d.mv); if (!LETTERS.includes(l) || s.guessed.includes(l)) return "Pick a new letter";
    s.guessed.push(l); if (!s.word.includes(l)) { s.miss++; s.say = `guessed ${l}: not in it`; } else s.say = `guessed ${l}`;
    if ([...s.word].every((ch) => ch === " " || s.guessed.includes(ch))) return end(s, s.turn);
    if (s.miss >= 7) return end(s, s.setter);
    return s;
  },
  view(s, c) {
    if (!s.word) return s.setter === c.me ? form(input("word", "Your secret word", 'maxlength="24"'), "Set the word") : note(`${esc(c.nick(s.setter))} is picking a word…`);
    const shown = [...s.word].map((ch) => ch === " " ? `<i class="gap"></i>` : `<b class="${s.guessed.includes(ch) || s.over || c.me === s.setter ? "on" : ""}">${s.guessed.includes(ch) || s.over || c.me === s.setter ? ch : ""}</b>`).join("");
    return `<div class="pg-lives">${range(7).map((i) => `<i class="${i < 7 - s.miss ? "on" : ""}"></i>`).join("")}</div><div class="pg-word">${shown}</div>` +
      `<div class="pg-keys">${LETTERS.map((l) => { const used = s.guessed.includes(l), hit = used && s.word.includes(l); return !s.over && c.my && !used ? `<button type="button" data-mv="${l}">${l}</button>` : `<span class="${used ? (hit ? "hit" : "miss") : ""}">${l}</span>`; }).join("")}</div>`;
  },
};
const COLORS = ["#ef4444", "#f59e0b", "#22c55e", "#3b82f6", "#a855f7", "#ec4899"];
const peg = (k, x = "") => `<i class="peg ${x}" style="${k >= 0 ? `background:${COLORS[k]}` : ""}"></i>`;
const codeFeedback = (code, g) => { let exact = 0, near = 0; const cc = [0, 0, 0, 0, 0, 0], gc = [0, 0, 0, 0, 0, 0]; for (let i = 0; i < 4; i++) { if (code[i] === g[i]) exact++; else { cc[code[i]]++; gc[g[i]]++; } } for (let k = 0; k < 6; k++) near += Math.min(cc[k], gc[k]); return { exact, near }; };
const codeBreaker = {
  id: "code", name: "Code Breaker", icon: "lock", cat: "Word", blurb: "Crack a secret four-colour code.",
  how: "The starter sets a code of four colours (repeats allowed). The other has 8 tries. After each guess: a dark pin for each right colour in the right place, a light pin for a right colour in the wrong place.",
  init: (c) => ({ setter: c.first, code: null, guesses: [], turn: c.first }),
  moves: (s) => [{ mv: (s.code ? "guess:" : "set:") + range(4).map(() => Math.floor(Math.random() * 6)).join("") }],
  act(s, d) {
    const [k, v] = String(d.mv).split(":"); if (!/^[0-5]{4}$/.test(v || "")) return "Fill all four slots";
    const arr = [...v].map(Number);
    if (!s.code) { if (k !== "set") return "Set the code first"; s.code = arr; s.say = "set the code"; return pass(s); }
    if (k !== "guess") return "Make a guess"; const fb = codeFeedback(s.code, arr); s.guesses.push({ g: arr, ...fb });
    if (fb.exact === 4) return end(s, s.turn); if (s.guesses.length >= 8) return end(s, s.setter);
    s.say = `guessed: ${fb.exact} right place, ${fb.near} right colour`; return s;
  },
  view(s, c) {
    const building = !s.over && c.my, cur = String(c.ui.code || "");
    const picker = building ? `<div class="code-cur">${range(4).map((i) => peg(i < cur.length ? +cur[i] : -1, "big")).join("")}</div><div class="code-pal">${COLORS.map((_, k) => `<button type="button" data-ui="code:${(cur + k).slice(0, 4)}">${peg(k, "big")}</button>`).join("")}<button type="button" class="btn ghost small" data-ui="code:${cur.slice(0, -1)}">Undo</button></div>${cur.length === 4 ? btns([[`${s.code ? "guess" : "set"}:${cur}`, s.code ? "Guess" : "Set this code", "primary"]]) : ""}` : "";
    if (!s.code) return s.setter === c.me ? note("Pick four colours for your secret code") + picker : note(`${esc(c.nick(s.setter))} is setting the code…`);
    return (c.me === s.setter || s.over ? `<div class="code-secret"><small>Code</small>${s.code.map((k) => peg(k)).join("")}</div>` : "") +
      `<div class="code-rows">${s.guesses.map((g) => `<div class="code-row">${g.g.map((k) => peg(k)).join("")}<span class="pins">${"<i class='x'></i>".repeat(g.exact)}${"<i class='n'></i>".repeat(g.near)}</span></div>`).join("")}${range(8 - s.guesses.length).map(() => `<div class="code-row empty">${range(4).map(() => peg(-1)).join("")}</div>`).join("")}</div>` + (s.code && c.me !== s.setter ? picker : "");
  },
};
const numGuess = {
  id: "numguess", name: "Number Hunt", icon: "hash", cat: "Word", blurb: "Find the secret number from 1 to 100 in 7 tries.",
  how: "The starter picks a number from 1 to 100. The other has 7 guesses and hears 'higher' or 'lower' after each.",
  init: (c) => ({ setter: c.first, n: 0, tries: [], turn: c.first, lo: 1, hi: 100 }),
  moves: (s) => [{ mv: s.n ? "guess" : "set", num: String(s.n ? s.lo + Math.floor(Math.random() * (s.hi - s.lo + 1)) : 1 + Math.floor(Math.random() * 100)) }],
  act(s, d) {
    const n = Math.round(Number(d.num)); if (!(n >= 1 && n <= 100)) return "Pick a number from 1 to 100";
    if (!s.n) { s.n = n; s.say = "picked a number"; return pass(s); }
    s.tries.push(n);
    if (n === s.n) return end(s, s.turn);
    if (n < s.n) s.lo = Math.max(s.lo, n + 1); else s.hi = Math.min(s.hi, n - 1);
    s.say = `guessed ${n}: ${n < s.n ? "higher" : "lower"}`;
    if (s.tries.length >= 7) return end(s, s.setter);
    return s;
  },
  view(s, c) {
    if (!s.n) return s.setter === c.me ? form(input("num", "1 to 100", 'type="number" min="1" max="100" inputmode="numeric"'), "Set the number", `<input type="hidden" name="mv" value="set">`) : note(`${esc(c.nick(s.setter))} is picking a number…`);
    return `<div class="pg-count"><b>${c.me === s.setter || s.over ? s.n : "?"}</b><small>${s.lo} to ${s.hi} · ${7 - s.tries.length} tries left</small></div><div class="pg-chips">${s.tries.map((t) => `<span class="${t < s.n ? "lo" : t > s.n ? "hi" : "ok"}">${t}${t < s.n ? " ↑" : t > s.n ? " ↓" : " ✓"}</span>`).join("")}</div>` +
      (!s.over && c.my ? form(input("num", "Your guess", 'type="number" min="1" max="100" inputmode="numeric"'), "Guess", `<input type="hidden" name="mv" value="guess">`) : "");
  },
};
const fiveLetter = {
  id: "fiveletter", name: "Five-Letter Duel", icon: "type", cat: "Word", blurb: "Guess their five-letter word in six tries.",
  how: "The starter picks a five-letter word. The other has six guesses. After each: green is the right letter in the right spot, yellow is in the word but somewhere else, grey is not in it.",
  init: (c) => ({ setter: c.first, word: "", rows: [], turn: c.first }),
  moves: (s) => [{ w: s.word ? "abcde".split("").sort(() => Math.random() - 0.5).join("") : "plant" }],
  act(s, d) {
    const w = String(d.w || "").trim().toUpperCase(); if (!/^[A-Z]{5}$/.test(w)) return "Use exactly five letters";
    if (!s.word) { s.word = w; s.say = "picked a word"; return pass(s); }
    const res = Array(5).fill("x"), left = {};
    for (let i = 0; i < 5; i++) if (w[i] === s.word[i]) res[i] = "g"; else left[s.word[i]] = (left[s.word[i]] || 0) + 1;
    for (let i = 0; i < 5; i++) if (res[i] !== "g" && left[w[i]]) { res[i] = "y"; left[w[i]]--; }
    s.rows.push({ w, res: res.join("") });
    if (w === s.word) return end(s, s.turn); if (s.rows.length >= 6) return end(s, s.setter);
    return s;
  },
  view(s, c) {
    if (!s.word) return s.setter === c.me ? form(input("w", "Five-letter word", 'maxlength="5"'), "Set the word") : note(`${esc(c.nick(s.setter))} is picking a word…`);
    return (c.me === s.setter || s.over ? note(`The word: <b>${s.word}</b>`) : "") + `<div class="fl-rows">${range(6).map((i) => { const r = s.rows[i]; return `<div class="fl-row">${range(5).map((k) => `<span class="${r ? r.res[k] : ""}">${r ? r.w[k] : ""}</span>`).join("")}</div>`; }).join("")}</div>` +
      (!s.over && c.my ? form(input("w", "Your guess", 'maxlength="5"'), "Guess") : "");
  },
};
const wordChain = {
  id: "chain", name: "Word Chain", icon: "link", cat: "Word", blurb: "Each word starts with the last letter of the one before.",
  how: "Take turns saying a word that starts with the last letter of the previous word. No repeats. Stuck? Give up and the other player wins. Longest chains are the best.",
  init: (c) => ({ words: [], turn: c.first }),
  moves: (s) => { const l = s.words.length ? s.words.at(-1).slice(-1) : "a"; return [{ w: l + Math.random().toString(36).replace(/[^a-z]/g, "").slice(0, 5) + "x" }, ...(s.words.length > 20 ? [{ mv: "stuck" }] : [])]; },
  act(s, d) {
    if (d.mv === "stuck") { s.say = "gave up"; return end(s, other(s.turn)); }
    const w = String(d.w || "").trim().toLowerCase(); if (!/^[a-z]{2,24}$/.test(w)) return "One word, letters only";
    const need = s.words.length ? s.words.at(-1).slice(-1) : ""; if (need && w[0] !== need) return `It has to start with "${need.toUpperCase()}"`;
    if (s.words.includes(w)) return "That word's been used";
    s.words.push(w); s.say = `said "${w}"`; return pass(s);
  },
  view(s, c) {
    const need = s.words.length ? s.words.at(-1).slice(-1).toUpperCase() : "";
    return `<div class="pg-count"><b>${s.words.length}</b><small>words in the chain</small></div><div class="pg-chips">${s.words.slice(-14).map((w, i, a) => `<span class="${i === a.length - 1 ? "ok" : ""}">${esc(w)}</span>`).join("")}</div>` +
      (!s.over && c.my ? form(input("w", need ? `A word starting with ${need}` : "Any word to start"), "Say it", `<button type="button" class="btn ghost" data-mv="stuck">I'm stuck</button>`) : "");
  },
};
const emoji = {
  id: "emoji", name: "Emoji Riddles", icon: "smile", cat: "Word", blurb: "Describe a film, song or thing in emoji. They guess.",
  how: "Take turns: write a clue in emoji and the secret answer. The other has three guesses (small typos are fine). Guess it for a point; miss and the clue-giver scores. Six rounds.",
  init: (c) => ({ setter: c.first, clue: "", ans: "", tries: [], round: 1, score: { a: 0, b: 0 }, turn: c.first, log: [] }),
  moves: (s) => (!s.clue ? [{ clue: "🎈🏠", ans: "up" }] : [{ g: Math.random() < 0.3 ? s.ans : "nope" }, { mv: "giveup" }]),
  act(s, d) {
    if (!s.clue) { const cl = String(d.clue || "").trim().slice(0, 60), a = String(d.ans || "").trim().slice(0, 60); if (!cl || !norm(a)) return "Add a clue and the answer"; s.clue = cl; s.ans = a; s.tries = []; s.say = "set a clue"; return pass(s); }
    const g = d.mv === "giveup" ? null : String(d.g || "").trim().slice(0, 60);
    if (g !== null && !norm(g)) return "Type a guess";
    if (g !== null) s.tries.push(g);
    const got = g !== null && close(g, s.ans);
    if (got || g === null || s.tries.length >= 3) {
      const w = got ? s.turn : s.setter; s.score[w]++; s.log.unshift({ clue: s.clue, ans: s.ans, got }); s.say = got ? "got it!" : g === null ? "gave up" : "ran out of guesses";
      if (s.round >= 6) return end(s, best(s.score));
      s.round++; s.setter = s.turn; s.clue = ""; s.ans = ""; s.tries = []; return s; // the guesser writes the next clue
    }
    s.say = `guessed "${g}": not it`; return s;
  },
  view(s, c) {
    const last = s.log[0];
    const head = scoreLine(s, c, `round ${s.round} of 6`) + (last ? note(`Last one: ${esc(last.clue)} = <b>${esc(last.ans)}</b> ${last.got ? "(got it)" : "(missed)"}`) : "");
    if (!s.clue) return head + (s.setter === c.me ? form(input("clue", "Emoji clue, like 🦁👑", 'maxlength="60"') + input("ans", "The answer (The Lion King)", 'maxlength="60"'), "Send the clue") : note(`${esc(c.nick(s.setter))} is writing a clue…`));
    return head + `<div class="pg-clue">${esc(s.clue)}</div>` + (s.tries.length ? `<div class="pg-chips">${s.tries.map((t) => `<span class="hi">${esc(t)}</span>`).join("")}</div>` : "") +
      (c.me === s.setter ? note(`Answer: <b>${esc(s.ans)}</b> · ${3 - s.tries.length} guesses left for ${esc(c.nick(c.other))}`) : !s.over && c.my ? form(input("g", `Your guess (${3 - s.tries.length} left)`), "Guess", `<button type="button" class="btn ghost" data-mv="giveup">Give up</button>`) : "");
  },
};
const twentyQ = {
  id: "20q", name: "Twenty Questions", icon: "help", cat: "Word", blurb: "Yes-or-no questions until you guess it.",
  how: "The starter thinks of something and writes it down secretly. The other asks up to 20 yes-or-no questions and can make a guess at any time. Guess it right to win; run out and the thinker wins.",
  init: (c) => ({ thinker: c.first, secret: "", qs: [], phase: "set", turn: c.first }),
  moves(s) {
    if (s.phase === "set") return [{ secret: "a teapot" }];
    if (s.phase === "ask") return [{ q: "Is it big?" }, { guess: "a teapot" }];
    if (s.phase === "answer") return ["yes", "no", "maybe"];
    return ["right", "wrong"];
  },
  act(s, d) {
    const p = s.turn;
    if (s.phase === "set") { const t = String(d.secret || "").trim().slice(0, 60); if (!t) return "Write what you're thinking of"; s.secret = t; s.phase = "ask"; s.say = "picked something to guess"; return pass(s); }
    if (s.phase === "ask") {
      if (d.guess != null && String(d.guess).trim()) { s.guess = String(d.guess).trim().slice(0, 60); s.phase = "judge"; s.say = `guessed "${s.guess}"`; return pass(s); }
      const q = String(d.q || "").trim().slice(0, 120); if (!q) return "Ask a question";
      s.qs.push({ q, a: "" }); s.phase = "answer"; s.say = "asked a question"; return pass(s);
    }
    if (s.phase === "answer") { if (!["yes", "no", "maybe"].includes(d.mv)) return "Answer yes, no or maybe"; s.qs.at(-1).a = d.mv; s.say = `answered ${d.mv}`; if (s.qs.length >= 20) { s.say += ", and that was question 20"; return end(s, p); } s.phase = "ask"; return pass(s); }
    if (s.phase === "judge") { if (d.mv === "right") return end(s, other(p)); if (d.mv !== "wrong") return "Right or wrong?"; s.qs.push({ q: `Is it ${s.guess}?`, a: "no" }); s.guess = ""; if (s.qs.length >= 20) return end(s, p); s.phase = "ask"; s.say = "said that's not it"; return pass(s); }
    return "Not now";
  },
  view(s, c) {
    if (s.phase === "set") return s.thinker === c.me ? form(input("secret", "Something to guess: a thing, place, person…", 'maxlength="60"'), "I'm thinking of it") : note(`${esc(c.nick(s.thinker))} is thinking of something…`);
    const list = `<div class="q-list">${s.qs.map((q, i) => `<div><span>${i + 1}. ${esc(q.q)}</span><b class="${q.a}">${q.a || "…"}</b></div>`).join("")}</div>`;
    const top = (c.me === s.thinker || s.over ? note(`The answer: <b>${esc(s.secret)}</b>`) : "") + `<div class="pg-count"><b>${20 - s.qs.length}</b><small>questions left</small></div>`;
    let act = "";
    if (!s.over && c.my) {
      if (s.phase === "ask") act = form(input("q", "Ask a yes-or-no question", 'maxlength="120"'), "Ask") + form(input("guess", "Or make your guess", 'maxlength="60"'), "Guess it");
      if (s.phase === "answer") act = btns([["yes", "Yes", "primary"], ["no", "No", "primary"], ["maybe", "Sort of"]]);
      if (s.phase === "judge") act = note(`They guessed: <b>${esc(s.guess)}</b>`) + btns([["right", "That's it!", "primary"], ["wrong", "Not it"]]);
    }
    return top + list + act;
  },
};
const DRAW_WORDS = ["bicycle", "rainbow", "pizza", "lighthouse", "cactus", "snowman", "volcano", "guitar", "penguin", "umbrella", "rocket", "sandwich", "octopus", "castle", "camera", "dragon", "island", "headphones", "ice cream", "spider", "tornado", "teapot", "skateboard", "mermaid", "robot", "sunflower", "windmill", "giraffe", "backpack", "campfire", "hamburger", "telescope", "kite", "train", "lemon", "butterfly", "moon", "bridge", "clock", "whale", "tent", "crown", "cupcake", "ghost", "anchor", "sloth", "tree house", "hot air balloon", "piano", "dinosaur"];
const drawGuess = {
  id: "draw", name: "Draw and Guess", icon: "pencil", cat: "Word", coop: true, blurb: "One draws a secret word, the other guesses.",
  how: "Take turns drawing the word you're given (no letters!). Send the drawing; the other has three guesses. A right guess scores for both of you. Six rounds.",
  init: (c) => ({ drawer: c.first, word: DRAW_WORDS[Math.floor(c.rnd() * DRAW_WORDS.length)], pic: "", tries: [], round: 1, score: { a: 0, b: 0 }, turn: c.first, log: [] }),
  moves: (s) => (!s.pic ? [{ mv: "send", pic: "10,10,40,40;50,50,90,20" }, { mv: "skip" }] : [{ g: Math.random() < 0.3 ? s.word : "blob" }, { mv: "giveup" }]),
  act(s, d, c) {
    const nextRound = (got) => {
      if (got) { s.score.a++; s.score.b++; } s.log.unshift({ word: s.word, got });
      if (s.round >= 6) return end(s, "draw");
      s.round++; s.drawer = other(s.drawer); s.turn = s.drawer; s.pic = ""; s.tries = []; s.word = DRAW_WORDS[Math.floor(c.rnd() * DRAW_WORDS.length)]; return s;
    };
    if (!s.pic) {
      if (d.mv === "skip") { s.word = DRAW_WORDS[Math.floor(c.rnd() * DRAW_WORDS.length)]; s.say = "picked a different word"; return s; }
      const pic = String(d.pic || ""); if (!/^[\d,;]{3,14000}$/.test(pic)) return "Draw something first";
      s.pic = pic; s.say = "sent a drawing"; return pass(s);
    }
    if (d.mv === "giveup") { s.say = `gave up: it was "${s.word}"`; return nextRound(false); }
    const g = String(d.g || "").trim().slice(0, 40); if (!norm(g)) return "Type a guess";
    s.tries.push(g);
    if (close(g, s.word)) { s.say = `guessed it: "${s.word}"`; return nextRound(true); }
    if (s.tries.length >= 3) { s.say = `ran out of guesses: it was "${s.word}"`; return nextRound(false); }
    s.say = `guessed "${g}"`; return s;
  },
  view(s, c) {
    const head = `<div class="pg-score"><span>Round ${s.round} of 6</span><span>Guessed together: ${s.score.a}</span></div>` + (s.log[0] ? note(`Last: <b>${esc(s.log[0].word)}</b> ${s.log[0].got ? "(guessed!)" : "(missed)"}`) : "");
    if (!s.pic) return head + (s.drawer === c.me ? note(`Draw: <b>${esc(s.word)}</b>`) + `<canvas class="pg-canvas" data-draw width="600" height="450"></canvas><div class="pg-btns"><button type="button" class="btn ghost" data-ui="clear:1">Clear</button><button type="button" class="btn ghost" data-mv="skip">New word</button><button type="button" class="btn primary" data-mv="send" data-with="pic">Send drawing</button></div>` : note(`${esc(c.nick(s.drawer))} is drawing…`));
    return head + `<canvas class="pg-canvas" data-show="${esc(s.pic)}" width="600" height="450"></canvas>` + (s.tries.length ? `<div class="pg-chips">${s.tries.map((t) => `<span class="hi">${esc(t)}</span>`).join("")}</div>` : "") +
      (c.me === s.drawer ? note(`You drew <b>${esc(s.word)}</b>. ${3 - s.tries.length} guesses left for ${esc(c.nick(c.other))}.`) : !s.over && c.my ? form(input("g", `What is it? (${3 - s.tries.length} guesses left)`), "Guess", `<button type="button" class="btn ghost" data-mv="giveup">Give up</button>`) : "");
  },
};

// ───────── party games (no winner; answer together) ─────────
function pickDeck({ id, name, icon, blurb, how, cards, opts, label }) {
  return {
    id, name, icon, cat: "Party", blurb, how, endless: true,
    init: (c) => ({ r: 1, order: shuffle(range(cards.length), c.rnd), i: 0, same: 0, hist: [], turn: null }),
    simul: () => true, simMoves: (s) => opts(cards[s.order[s.i % s.order.length]]).map(([k]) => k),
    submit: (s, d) => (opts(cards[s.order[s.i % s.order.length]]).some(([k]) => k === d.mv) ? { v: d.mv } : "Pick one"),
    resolve(s, p) {
      const same = label ? label(p.a, "a") === label(p.b, "b") : p.a === p.b; if (same) s.same++;
      s.hist.unshift({ card: s.order[s.i % s.order.length], a: p.a, b: p.b, same }); s.hist = s.hist.slice(0, 3); s.i++; s.r++; return s;
    },
    view(s, c) {
      const card = cards[s.order[s.i % s.order.length]], h = s.hist[0];
      const show = (v, who) => { if (label) { const p = label(v, who); return p === c.me ? "you" : esc(c.nick(p)); } const o = opts(cards[h.card]).find(([k]) => k === v); return o ? o[1] : ""; };
      return `<div class="pg-score"><span>${s.i} answered</span><span>${s.same} in common</span></div>` +
        (h ? `<div class="pd-last"><small>${esc(cardText(cards[h.card]))}</small><div><span>You: <b>${show(h[c.me], c.me)}</b></span><span>${esc(c.nick(c.other))}: <b>${show(h[c.other], c.other)}</b></span></div><em>${h.same ? "Same answer" : "Different answers"}</em></div>` : "") +
        `<div class="pd-card">${esc(cardText(card))}</div>` + waiting(c) +
        `<div class="pg-btns col">${opts(card).map(([k, t]) => `<button type="button" class="btn ${c.mine === k ? "primary" : "ghost"}" data-mv="${esc(k)}" ${c.mine != null ? "disabled" : ""}>${t.replace("{me}", "Me").replace("{them}", esc(c.nick(c.other)))}</button>`).join("")}</div>`;
    },
  };
}
const cardText = (card) => (Array.isArray(card) ? (card[2] || "Would you rather…") : card);
const WYR = [
  ["be able to fly", "be able to breathe underwater"], ["live by the beach", "live in the mountains"], ["always be 10 minutes early", "always be 10 minutes late"],
  ["have unlimited snacks", "unlimited phone battery"], ["time travel to the past", "time travel to the future"], ["never use social media again", "never watch a film again"],
  ["speak every language", "play every instrument"], ["be famous", "be rich and unknown"], ["have a pet dragon", "have a pet unicorn"],
  ["only eat sweet food", "only eat salty food"], ["read minds", "be invisible"], ["explore space", "explore the deep sea"],
  ["have a rewind button", "a pause button for life"], ["live without music", "live without films"], ["be a famous singer", "a famous athlete"],
  ["give up chocolate", "give up crisps"], ["sleep in a treehouse", "sleep in a castle"], ["always say what you think", "never speak again"],
  ["have a personal chef", "a personal driver"], ["be the funniest person in the room", "the smartest"], ["visit Japan", "visit Italy"],
  ["know how you'll die", "know when"], ["win the lottery", "live twice as long"], ["be a kid again for a day", "be 80 for a day"],
  ["fight one horse-sized duck", "a hundred duck-sized horses"], ["have hiccups forever", "feel like sneezing forever"], ["only whisper", "only shout"],
  ["live in a world without rain", "a world without sun"], ["control fire", "control water"], ["be stuck in a lift with a comedian", "with a famous chef"],
  ["have a photographic memory", "be able to forget anything you want"], ["teleport", "stop time"], ["eat pizza every day", "never eat pizza again"],
  ["go on a road trip", "a beach holiday"], ["have no internet for a month", "no friends for a month"], ["be a wizard", "a superhero"],
  ["sing every time you talk", "dance every time you walk"], ["live in a big city", "a tiny village"], ["have super speed", "super strength"],
  ["always know the right thing to say", "always know the right thing to do"], ["meet your favourite celebrity", "go to your dream concert"], ["be the oldest sibling", "the youngest"],
];
const TOT = [["Tea", "Coffee"], ["Cats", "Dogs"], ["Beach", "Mountains"], ["Sunrise", "Sunset"], ["Books", "Films"], ["Summer", "Winter"], ["Pizza", "Burgers"], ["Texting", "Calling"], ["Morning person", "Night owl"],
  ["Sweet", "Salty"], ["Netflix", "YouTube"], ["City", "Countryside"], ["Rain", "Sunshine"], ["Chocolate", "Vanilla"], ["Stay in", "Go out"], ["Plane", "Train"], ["Pancakes", "Waffles"], ["Instagram", "TikTok"],
  ["Hoodie", "Jacket"], ["Sneakers", "Sandals"], ["Spicy", "Mild"], ["Plan everything", "Go with the flow"], ["Ice cream", "Cake"], ["Music on", "Silence"], ["Horror", "Comedy"], ["Sea", "Pool"],
  ["Breakfast", "Dinner"], ["Phone call", "Voice note"], ["Board games", "Video games"], ["Rice", "Noodles"], ["Window seat", "Aisle seat"], ["Early bird", "Snooze button"], ["Fries", "Onion rings"],
  ["Paper book", "E-book"], ["Road trip", "Flight"], ["Hot chocolate", "Milkshake"], ["Camping", "Hotel"], ["Stars", "Moon"], ["Roller coaster", "Ferris wheel"], ["Sing", "Dance"], ["Big party", "Small group"],
  ["Mango", "Pineapple"], ["Short hair", "Long hair"], ["Comedy", "Drama"], ["Sunglasses", "Hat"], ["Cook", "Order in"], ["Bubble tea", "Iced coffee"], ["Texts with emojis", "Texts without"]];
const LIKELY = ["fall asleep during a film", "become famous", "forget a birthday", "cry at a sad advert", "get lost with a map in their hand", "eat the last slice without asking",
  "laugh at the wrong moment", "start a business", "win an argument", "be late to their own party", "adopt ten cats", "go viral online", "spend all their money on food", "travel the world",
  "binge a whole series in one day", "trip over nothing", "talk to animals", "become a teacher", "send a text to the wrong person", "survive a zombie film", "sing in the shower loudly",
  "keep a secret", "get a tattoo", "move to another country", "take a hundred selfies", "forget where they parked", "say yes to a dare", "win a reality show", "become a millionaire",
  "stay up all night", "lose their phone", "start a dance in public", "remember every song lyric", "write a book", "cook something amazing", "get scared in a haunted house", "plan the perfect trip",
  "reply to a message a week late", "befriend a stranger", "be the first to say sorry"].map((t) => `Who's more likely to ${t}?`);
const NEVER = ["stayed up all night", "eaten something off the floor", "sung karaoke", "pretended to be sick to skip something", "laughed so hard I cried", "broken a bone", "forgotten someone's name right after hearing it",
  "been on TV", "fallen asleep in class", "sent a message to the wrong chat", "cried at a film", "lied about my age", "gone a whole day without my phone", "dyed my hair a wild colour",
  "eaten a whole pizza by myself", "been on a plane", "talked to myself out loud", "re-gifted a present", "got lost in my own city", "watched a film more than ten times", "tripped in public",
  "pretended to know a song", "walked into a glass door", "scrolled years back on someone's profile", "eaten breakfast for dinner", "cheated at a board game", "screamed on a roller coaster", "been stung by a bee",
  "slept through an alarm", "laughed at a joke I didn't get", "danced in the rain", "made a prank call", "ridden a horse", "met a celebrity", "lost a game on purpose", "cooked a full meal",
  "stayed in my pyjamas all day", "wished I could live inside a cartoon", "pretended to be on a call to avoid someone", "climbed a tree"].map((t) => `Never have I ever ${t}.`);
const wyr = pickDeck({ id: "wyr", name: "Would You Rather", icon: "help", blurb: "Two choices, no in-between.", how: "You both pick an option for the same question at the same time, then see each other's answer. Count how often you think alike.", cards: WYR, opts: (c) => [["0", c[0][0].toUpperCase() + c[0].slice(1)], ["1", c[1][0].toUpperCase() + c[1].slice(1)]] });
const tot = pickDeck({ id: "tot", name: "This or That", icon: "help", blurb: "Quick-fire choices. How alike are you?", how: "Quick pairs: tap your pick. You both answer at once, then see if you matched.", cards: TOT.map((p) => [...p, "This or that?"]), opts: (c) => [["0", c[0]], ["1", c[1]]] });
const likely = pickDeck({ id: "likely", name: "Who's More Likely", icon: "users", blurb: "Point at each other. Do you agree?", how: "For each question, pick who's more likely: you or them. Then see if you agree.", cards: LIKELY, opts: () => [["me", "{me}"], ["them", "{them}"]], label: (v, who) => (v === "me" ? who : other(who)) });
const never = pickDeck({ id: "never", name: "Never Have I Ever", icon: "hand", blurb: "Confess, together.", how: "Read the line and answer honestly: I have, or I never have. You both see each other's answers.", cards: NEVER, opts: () => [["have", "I have"], ["never", "Never"]] });

const TRUTHS = ["What's the most embarrassing thing on your phone right now?", "What's a habit you're secretly proud of?", "What's the last thing you searched online?", "What's your most-used emoji and why?",
  "What's one thing you'd change about your week?", "What's a food you pretend to like?", "What's the best compliment you've ever had?", "Which song do you skip every time?",
  "What's a small thing that always makes you happy?", "What's your guilty-pleasure show?", "When did you last cry laughing?", "What's something you've never told anyone here?",
  "Which celebrity would you most like to meet?", "What's your weirdest fear?", "What's the worst haircut you've had?", "What's a goal you haven't told anyone?", "What's the silliest thing you've bought?",
  "What's your most-played song this month?", "What would your perfect day look like?", "What's a story your family loves telling about you?", "What's the strangest dream you remember?",
  "What's one thing that annoys you a little too much?", "What talent do you wish you had?", "Which app do you spend the most time on?", "What's your go-to excuse to leave a party?"];
const DARES = ["Send the last photo in your gallery (or describe it).", "Do your best impression of a famous person and send a voice note.", "Text someone 'I just remembered something hilarious about you'.",
  "Speak in a robot voice for the next three messages.", "Sing the chorus of the last song you listened to in a voice note.", "Send a selfie with the silliest face you can make.",
  "Write a two-line poem about the other person, right now.", "Show your current phone wallpaper.", "Do ten jumping jacks and report back.", "Talk in rhymes until your next turn.",
  "Send the third photo from your camera roll.", "Describe your day using only emojis.", "Change your nickname in the app to something they choose.", "Send a voice note of your best evil laugh.",
  "Hold your breath for 20 seconds while sending a voice note.", "Use a fake accent for your next voice note.", "Tell a joke. If they don't laugh, tell another.", "Send a photo of whatever is to your left.",
  "Compliment them in the most dramatic way you can.", "Draw them a picture and send it (Draw and Guess counts).", "Send a voice note reading your last message dramatically.", "Let them pick your next profile photo.",
  "Tell them three things you like about them.", "Do your best dance move on video call.", "Write a fake film title about your week."];
const truthDare = {
  id: "truthdare", name: "Truth or Dare", icon: "help", cat: "Party", blurb: "Pick truth or dare, then take turns.", endless: true,
  how: "On your turn pick Truth or Dare and get a card. Answer it (you can type your answer here), then it's their turn. Skip if a card isn't for you.",
  init: (c) => ({ turn: c.first, card: null, kind: "", ans: "", log: [], tOrder: shuffle(range(TRUTHS.length), c.rnd), dOrder: shuffle(range(DARES.length), c.rnd), ti: 0, di: 0 }),
  moves: (s) => (!s.card && s.card !== 0 ? ["truth", "dare"] : [{ mv: "done", ans: "ok" }, { mv: "skip" }]),
  act(s, d) {
    if (s.card == null) {
      if (d.mv === "truth") { s.card = s.tOrder[s.ti++ % TRUTHS.length]; s.kind = "truth"; } else if (d.mv === "dare") { s.card = s.dOrder[s.di++ % DARES.length]; s.kind = "dare"; } else return "Truth or dare?";
      s.say = `picked ${s.kind}`; return s;
    }
    if (d.mv === "skip") { s.say = `skipped a ${s.kind}`; s.card = null; return pass(s); }
    const text = (s.kind === "truth" ? TRUTHS : DARES)[s.card];
    s.log.unshift({ who: s.turn, kind: s.kind, text, ans: String(d.ans || "").trim().slice(0, 300) }); s.log = s.log.slice(0, 6);
    s.say = `finished a ${s.kind}`; s.card = null; return pass(s);
  },
  view(s, c) {
    const last = s.log[0];
    const hist = last ? `<div class="pd-last"><small>${last.who === c.me ? "You" : esc(c.nick(last.who))} · ${last.kind}</small><div><span>${esc(last.text)}</span></div>${last.ans ? `<em>“${esc(last.ans)}”</em>` : ""}</div>` : "";
    if (s.card == null) return hist + (c.my ? `<div class="pg-btns big"><button type="button" class="btn primary" data-mv="truth">Truth</button><button type="button" class="btn primary" data-mv="dare">Dare</button></div>` : note(`${esc(c.nick(s.turn))} is choosing truth or dare…`));
    const text = (s.kind === "truth" ? TRUTHS : DARES)[s.card];
    return hist + `<div class="pd-card"><small>${s.kind}</small>${esc(text)}</div>` + (c.my ? form(`<textarea name="ans" rows="2" maxlength="300" placeholder="${s.kind === "truth" ? "Your answer" : "Done? Add a note (optional)"}"></textarea><input type="hidden" name="mv" value="done">`, "Done", `<button type="button" class="btn ghost" data-mv="skip">Skip</button>`) : note(`Waiting for ${esc(c.nick(s.turn))}…`));
  },
};
const KNOW = [["Favourite time of day?", ["Morning", "Afternoon", "Evening", "Late night"]], ["Best way to spend a free day?", ["Sleeping in", "Going out", "Gaming or films", "Seeing friends"]],
  ["Favourite season?", ["Spring", "Summer", "Autumn", "Winter"]], ["Go-to comfort food?", ["Something sweet", "Something spicy", "Something cheesy", "Rice and curry"]],
  ["Dream holiday?", ["Beach", "Big city", "Mountains", "Road trip"]], ["Most used app?", ["WhatsApp/Menuli", "Instagram", "TikTok", "YouTube"]],
  ["Biggest fear?", ["Spiders", "Heights", "The dark", "Being alone"]], ["Superpower of choice?", ["Flying", "Invisibility", "Teleporting", "Mind reading"]],
  ["Ideal pet?", ["Dog", "Cat", "Something unusual", "No pets"]], ["How do they handle stress?", ["Music", "Sleep", "Food", "Talking it out"]],
  ["Favourite kind of film?", ["Comedy", "Horror", "Romance", "Action"]], ["Morning drink?", ["Tea", "Coffee", "Juice", "Water"]],
  ["What would they do with a surprise $1,000?", ["Save it", "Travel", "Shop", "Treat friends"]], ["Party style?", ["Life of the party", "Small chats", "Leave early", "Stay home"]],
  ["Favourite subject at school?", ["Maths", "Science", "Languages", "Art or music"]], ["Phone battery right now is usually…", ["Almost full", "About half", "In the red", "Always charging"]],
  ["Which would they rather lose?", ["Their phone", "Their wallet", "Their keys", "Their headphones"]], ["How do they text?", ["Long paragraphs", "Lots of short ones", "Voice notes", "Mostly emojis"]],
  ["Best gift for them?", ["Something handmade", "Food", "Clothes", "An experience"]], ["Sleep schedule?", ["Early to bed", "Midnight-ish", "2 a.m. regular", "Chaos"]],
  ["Favourite way to travel?", ["Car", "Train", "Plane", "On foot"]], ["Which pizza topping?", ["Cheese only", "Chicken", "Veggie", "Pineapple"]],
  ["When they're bored they…", ["Scroll", "Snack", "Nap", "Text someone"]], ["Their dream job sounds like…", ["Creative", "Helping people", "Business", "Science or tech"]]];
const knowMe = {
  id: "knowme", name: "How Well Do You Know Me", icon: "users", cat: "Party", blurb: "Answer about yourself; they guess your answer.",
  how: "Each round one of you is the subject. The subject picks their real answer while the other guesses it, both at the same time. A right guess scores a point for the guesser. Ten rounds, taking turns.",
  init: (c) => ({ r: 1, subj: c.first, order: shuffle(range(KNOW.length), c.rnd), i: 0, score: { a: 0, b: 0 }, hist: [], turn: null }),
  simul: () => true, simMoves: () => ["0", "1", "2", "3"],
  submit: (s, d) => (/^[0-3]$/.test(d.mv) ? { v: +d.mv } : "Pick one"),
  resolve(s, p) {
    const q = s.order[s.i % s.order.length], g = other(s.subj), right = p[s.subj] === p[g]; if (right) s.score[g]++;
    s.hist.unshift({ q, subj: s.subj, ans: p[s.subj], guess: p[g], right }); s.hist = s.hist.slice(0, 3);
    s.i++; s.r++; s.subj = other(s.subj); if (s.i >= 10) return end(s, best(s.score)); return s;
  },
  view(s, c) {
    const h = s.hist[0], q = KNOW[s.order[s.i % s.order.length]], isSubj = s.subj === c.me;
    return scoreLine(s, c, `round ${Math.min(s.i + 1, 10)} of 10`) +
      (h ? `<div class="pd-last"><small>${esc(KNOW[h.q][0])} (about ${h.subj === c.me ? "you" : esc(c.nick(h.subj))})</small><div><span>Real answer: <b>${esc(KNOW[h.q][1][h.ans])}</b></span><span>Guess: <b>${esc(KNOW[h.q][1][h.guess])}</b></span></div><em>${h.right ? "Got it!" : "Not quite"}</em></div>` : "") +
      (s.over ? "" : `<div class="pd-card"><small>${isSubj ? "About you: answer honestly" : `Guess ${esc(c.nick(s.subj))}'s answer`}</small>${esc(q[0])}</div>` + waiting(c) +
        `<div class="pg-btns col">${q[1].map((t, k) => `<button type="button" class="btn ${c.mine === k ? "primary" : "ghost"}" data-mv="${k}" ${c.mine != null ? "disabled" : ""}>${esc(t)}</button>`).join("")}</div>`);
  },
};
const TRIVIA = [
  ["Which planet is known as the Red Planet?", ["Mars", "Venus", "Jupiter", "Mercury"]], ["How many continents are there?", ["7", "5", "6", "8"]],
  ["What is the largest ocean on Earth?", ["Pacific", "Atlantic", "Indian", "Arctic"]], ["What gas do plants take in from the air?", ["Carbon dioxide", "Oxygen", "Nitrogen", "Helium"]],
  ["How many legs does a spider have?", ["8", "6", "10", "12"]], ["What is the capital of Japan?", ["Tokyo", "Kyoto", "Osaka", "Seoul"]],
  ["Which is the tallest animal?", ["Giraffe", "Elephant", "Camel", "Ostrich"]], ["What is the freezing point of water in Celsius?", ["0°", "32°", "10°", "-10°"]],
  ["Who painted the Mona Lisa?", ["Leonardo da Vinci", "Michelangelo", "Van Gogh", "Picasso"]], ["What is the hardest natural substance?", ["Diamond", "Gold", "Iron", "Quartz"]],
  ["How many sides does a hexagon have?", ["6", "5", "7", "8"]], ["Which country gave the world sushi?", ["Japan", "China", "Thailand", "Korea"]],
  ["What is the largest planet in our solar system?", ["Jupiter", "Saturn", "Neptune", "Earth"]], ["Which bird is known for copying sounds?", ["Parrot", "Owl", "Pigeon", "Eagle"]],
  ["What do bees make?", ["Honey", "Milk", "Silk", "Wax only"]], ["How many minutes are in an hour?", ["60", "100", "30", "90"]],
  ["What is the capital of France?", ["Paris", "Lyon", "Marseille", "Nice"]], ["Which instrument has 88 keys?", ["Piano", "Guitar", "Violin", "Flute"]],
  ["What is H2O better known as?", ["Water", "Salt", "Hydrogen", "Oxygen"]], ["Which is the longest river in Africa?", ["Nile", "Congo", "Niger", "Zambezi"]],
  ["How many players are on a football (soccer) team on the field?", ["11", "9", "10", "12"]], ["Which shape has three sides?", ["Triangle", "Square", "Circle", "Pentagon"]],
  ["What is the smallest prime number?", ["2", "1", "3", "0"]], ["Which country is home to the kangaroo?", ["Australia", "Brazil", "South Africa", "India"]],
  ["What colour do you get by mixing blue and yellow?", ["Green", "Purple", "Orange", "Brown"]], ["Which city is home to Sri Lanka's parliament?", ["Sri Jayawardenepura Kotte", "Kandy", "Galle", "Jaffna"]],
  ["Which is the closest star to Earth?", ["The Sun", "Sirius", "Polaris", "Alpha Centauri"]], ["How many days are in a leap year?", ["366", "365", "364", "367"]],
  ["What is the main language spoken in Brazil?", ["Portuguese", "Spanish", "English", "French"]], ["Which organ pumps blood through the body?", ["Heart", "Lungs", "Liver", "Kidneys"]],
  ["What is 12 × 12?", ["144", "124", "132", "154"]], ["Which ocean lies to the south of Sri Lanka?", ["Indian Ocean", "Pacific Ocean", "Atlantic Ocean", "Southern Ocean"]],
  ["Which animal is called the King of the Jungle?", ["Lion", "Tiger", "Elephant", "Gorilla"]], ["Who wrote 'Romeo and Juliet'?", ["William Shakespeare", "Charles Dickens", "Jane Austen", "Mark Twain"]],
  ["What is the largest desert in the world (hot)?", ["Sahara", "Gobi", "Kalahari", "Arabian"]], ["Which metal is liquid at room temperature?", ["Mercury", "Iron", "Silver", "Lead"]],
  ["How many hearts does an octopus have?", ["3", "1", "2", "4"]], ["What's the tallest mountain above sea level?", ["Everest", "K2", "Kilimanjaro", "Denali"]],
  ["Which country is famous for the Eiffel Tower?", ["France", "Italy", "Spain", "Belgium"]], ["What do caterpillars turn into?", ["Butterflies or moths", "Beetles", "Bees", "Spiders"]],
  ["How many strings does a standard guitar have?", ["6", "4", "5", "7"]], ["What is the boiling point of water at sea level in Celsius?", ["100°", "90°", "80°", "120°"]],
  ["Which planet has the most famous rings?", ["Saturn", "Uranus", "Mars", "Venus"]], ["The Kandy Perahera is held in which month?", ["Esala", "Vesak", "Poson", "Duruthu"]],
  ["In which sport would you hit a shuttlecock?", ["Badminton", "Tennis", "Squash", "Volleyball"]], ["Which is the fastest land animal?", ["Cheetah", "Lion", "Horse", "Greyhound"]],
  ["What is the square root of 81?", ["9", "8", "7", "11"]], ["Which continent is Egypt in?", ["Africa", "Asia", "Europe", "Middle East"]],
  ["What does a thermometer measure?", ["Temperature", "Pressure", "Rain", "Wind"]], ["Which vegetable is famous for making you cry when you cut it?", ["Onion", "Carrot", "Potato", "Garlic"]],
];
const trivia = {
  id: "trivia", name: "Trivia Duel", icon: "trophy", cat: "Party", blurb: "Ten questions, answered at the same time.",
  how: "Ten general-knowledge questions. You both answer each one at the same time; every right answer is a point. Most points wins.",
  init: (c) => ({ r: 1, qs: shuffle(range(TRIVIA.length), c.rnd).slice(0, 10).map((q) => ({ q, o: shuffle(range(4), c.rnd) })), i: 0, score: { a: 0, b: 0 }, last: null, turn: null }),
  simul: () => true, simMoves: () => ["0", "1", "2", "3"],
  submit: (s, d) => (/^[0-3]$/.test(d.mv) ? { v: +d.mv } : "Pick an answer"),
  resolve(s, p) {
    const { q, o } = s.qs[s.i], right = { a: o[p.a] === 0, b: o[p.b] === 0 }; if (right.a) s.score.a++; if (right.b) s.score.b++;
    s.last = { q, a: p.a, b: p.b, o, right }; s.i++; s.r++; if (s.i >= s.qs.length) return end(s, best(s.score)); return s;
  },
  view(s, c) {
    const L = s.last, head = scoreLine(s, c, `question ${Math.min(s.i + 1, 10)} of 10`);
    const lastHtml = L ? `<div class="pd-last"><small>${esc(TRIVIA[L.q][0])}</small><div><span>Answer: <b>${esc(TRIVIA[L.q][1][0])}</b></span></div><em>You ${L.right[c.me] ? "got it" : "missed"} · ${esc(c.nick(c.other))} ${L.right[c.other] ? "got it" : "missed"}</em></div>` : "";
    if (s.over) return head + lastHtml;
    const { q, o } = s.qs[s.i];
    return head + lastHtml + `<div class="pd-card">${esc(TRIVIA[q][0])}</div>` + waiting(c) + `<div class="pg-btns col">${o.map((k, j) => `<button type="button" class="btn ${c.mine === j ? "primary" : "ghost"}" data-mv="${j}" ${c.mine != null ? "disabled" : ""}>${esc(TRIVIA[q][1][k])}</button>`).join("")}</div>`;
  },
};
const story = {
  id: "story", name: "Story Chain", icon: "pencil", cat: "Party", blurb: "Write a story together, one line each.", endless: true,
  how: "Take turns adding a sentence to a shared story. Keep it going as long as you like, then press The End.",
  init: (c) => ({ lines: [], turn: c.first, opener: ["On the night the power went out,", "Nobody expected the cat to talk, but", "The map had one place circled in red:", "It started with a wrong number.", "The last train of the night stopped somewhere new."][Math.floor(c.rnd() * 5)] }),
  moves: (s) => [{ line: "and then something happened." }, ...(s.lines.length > 6 ? [{ mv: "end" }] : [])],
  act(s, d) {
    if (d.mv === "end") { s.say = "wrote The End"; return end(s, "draw"); }
    const t = String(d.line || "").trim().slice(0, 200); if (!t) return "Write a line";
    s.lines.push({ by: s.turn, t }); s.say = "added a line"; return pass(s);
  },
  view: (s, c) => `<div class="story"><p class="opener">${esc(s.opener)}</p>${s.lines.map((l) => `<p class="o-${l.by}">${esc(l.t)}</p>`).join("")}${s.over ? `<p class="the-end">The End</p>` : ""}</div>` +
    (!s.over && c.my ? form(`<textarea name="line" rows="2" maxlength="200" placeholder="Your next sentence"></textarea>`, "Add it", s.lines.length > 1 ? `<button type="button" class="btn ghost" data-mv="end">The End</button>` : "") : ""),
};
const twoTruths = {
  id: "twotruths", name: "Spot the Lie", icon: "help", cat: "Party", blurb: "Two truths and a lie about yourself.",
  how: "Write three things about yourself: two true, one made up, and mark which is the lie. The other picks the lie. Right: a point for them; fooled: a point for you. Then swap. Six rounds.",
  init: (c) => ({ teller: c.first, st: null, lie: -1, round: 1, score: { a: 0, b: 0 }, last: null, turn: c.first }),
  moves: (s) => (!s.st ? [{ s1: "I can juggle", s2: "I have been to Kandy", s3: "I hate rain", lie: String(Math.floor(Math.random() * 3)) }] : ["0", "1", "2"]),
  act(s, d) {
    if (!s.st) {
      const st = [d.s1, d.s2, d.s3].map((x) => String(x || "").trim().slice(0, 140)), lie = +d.lie;
      if (st.some((x) => !x) || ![0, 1, 2].includes(lie)) return "Write all three and mark the lie";
      s.st = st; s.lie = lie; s.say = "wrote three things"; return pass(s);
    }
    const g = +d.mv; if (![0, 1, 2].includes(g)) return "Which one is the lie?";
    const right = g === s.lie; s.score[right ? s.turn : s.teller]++; s.last = { st: s.st, lie: s.lie, g, right, teller: s.teller };
    s.say = right ? "spotted the lie" : "got fooled";
    if (s.round >= 6) return end(s, best(s.score));
    s.round++; s.teller = s.turn; s.st = null; s.lie = -1; return s;
  },
  view(s, c) {
    const L = s.last;
    const head = scoreLine(s, c, `round ${s.round} of 6`) + (L ? `<div class="pd-last"><small>${L.teller === c.me ? "Your" : esc(c.nick(L.teller)) + "'s"} lie was:</small><div><span><b>${esc(L.st[L.lie])}</b></span></div><em>${L.right ? "Spotted!" : "Fooled!"}</em></div>` : "");
    if (!s.st) return head + (s.teller === c.me ? form(`${[1, 2, 3].map((k) => `<label class="tt"><input type="radio" name="lie" value="${k - 1}" ${k === 3 ? "checked" : ""}/><input name="s${k}" maxlength="140" placeholder="Thing ${k} about you" autocomplete="off"/></label>`).join("")}<small class="muted">Tick the one that's the lie.</small>`, "Send") : note(`${esc(c.nick(s.teller))} is writing…`));
    return head + (c.me === s.teller ? note(`Waiting for ${esc(c.nick(c.other))} to pick…`) + s.st.map((t, i) => `<div class="pd-opt ${i === s.lie ? "lie" : ""}">${esc(t)}</div>`).join("") :
      note("Which one is the lie?") + `<div class="pg-btns col">${s.st.map((t, i) => `<button type="button" class="btn ghost" data-mv="${i}">${esc(t)}</button>`).join("")}</div>`);
  },
};

export const MORE = [pig, fiveDice, highLow, duel21, memory, rps, oddsEvens, wordGuess, codeBreaker, numGuess, fiveLetter, wordChain, emoji, twentyQ, drawGuess, wyr, tot, likely, never, truthDare, knowMe, trivia, story, twoTruths];
