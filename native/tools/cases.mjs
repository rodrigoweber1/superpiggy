/* Gera os casos de referência: roda o código ORIGINAL do index.html (via oracle.mjs) sobre muitos planos sorteados
   (com semente fixa, então são sempre os mesmos) e devolve entradas e saídas. O teste confere se a versão em
   TypeScript dá exatamente os mesmos números. Nada é gravado em disco: se a regra do app web mudar, o teste acusa. */

import { createOracle } from "./oracle.mjs";

/* ---- sorteio com semente fixa: o mesmo arquivo sai sempre ---- */
function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const NOWS = ["2026-12-15T12:00:00", "2027-03-10T12:00:00", "2026-06-01T12:00:00"];
const ym = (d, add) => { const x = new Date(d.getFullYear(), d.getMonth() + add, 1); return x.getFullYear() + "-" + String(x.getMonth() + 1).padStart(2, "0"); };

export function makeGen(seed) {
  const rng = mulberry32(seed);
  const pick = (a) => a[Math.floor(rng() * a.length)];
  const ri = (a, b) => a + Math.floor(rng() * (b - a + 1));
  const rc = (a, b) => Math.round((a + rng() * (b - a)) * 100) / 100;
  const chance = (p) => rng() < p;

  let nextId = 1000;
  function rawKid(now, k) {
    const d = new Date(now);
    const span = pick([12, 12, 12, 24, 36, 60]);
    const back = pick([-2, 0, 0, 1, 2, 3, 5, 8, 11, 13, 20]);       /* quantos meses atrás o plano começou */
    const mesada = pick([0, rc(5, 60), rc(10, 120), 20, 50, 100]);
    const save = pick([0, rc(0, mesada), mesada, mesada * 1.5, 10]);
    const kid = {
      kidId: "k" + (k + 1), filha: pick(["Ana", "Maria Luiza", "Pedro", "Lia"]), sex: pick(["f", "m"]),
      mesada, save, bonusPct: pick([0, 1, 2.5, 5, 10, 20]), bonusCap: pick([0, 1, 3, 5, 100]),
      tae: pick([0, 1.5, 3, 4.5, 10]), base: pick(["acc", "month"]), bonusGifts: chance(0.7), initial: pick([0, 0, rc(0, 200)]),
      start: ym(d, -back), span, months: {}, goals: [], expenses: [], gifts: [], tasks: [], dsplit: pick(["one", "pct"]),
    };
    /* meses confirmados: um bloco contínuo, às vezes com buracos, às vezes com valores diferentes do sugerido */
    const upTo = Math.min(span - 1, Math.max(-1, back - pick([0, 0, 1, 2])));
    const gap = chance(0.25) ? ri(0, Math.max(0, upTo)) : -1;
    for (let i = 0; i <= upTo; i++) {
      if (i === gap) continue;
      const m = { done: true };
      if (chance(0.25)) m.received = rc(0, mesada * 1.3);
      if (chance(0.2)) m.saved = rc(0, mesada);
      if (chance(0.3)) m.rule = { bonusPct: pick([0, 2, 5]), bonusCap: pick([1, 3, 10]), base: pick(["acc", "month"]), bonusGifts: chance(0.5), tae: pick([0, 3]) };
      kid.months[i] = m;
    }
    if (chance(0.2)) kid.months[Math.min(span - 1, upTo + 2)] = { received: rc(0, mesada), saved: rc(0, mesada) };
    const ng = ri(0, 3);
    for (let g = 0; g < ng; g++) {
      const goal = { id: nextId++, name: "Sonho " + (g + 1), price: rc(15, 400) };
      if (chance(0.6)) goal.pct = ri(0, 100);
      if (chance(0.2)) goal.by = ri(0, span - 1);
      kid.goals.push(goal);
    }
    const ne = pick([0, 0, 1, 2, 4, 6, 11]);
    for (let e = 0; e < ne; e++) {
      kid.expenses.push({ id: nextId++, i: ri(0, Math.min(span - 1, Math.max(0, back + 1))), amount: rc(1, 80), cat: pick(["toys", "food", "other", "books"]),
        note: "", goal: kid.goals.length && chance(0.25) ? pick(kid.goals).id : null });
    }
    const nf = pick([0, 0, 1, 3]);
    for (let f = 0; f < nf; f++) {
      const g = { id: nextId++, i: ri(0, Math.min(span - 1, Math.max(0, back + 1))), amount: rc(2, 100), from: pick(["avó", "tio", "tarefa"]) };
      if (chance(0.3)) g.vault = false;
      if (chance(0.15)) g.pending = true;
      kid.gifts.push(g);
    }
    if (chance(0.3)) kid.tasks.push({ id: nextId++, name: "Lavar o carro", amount: rc(1, 15) });
    return kid;
  }

  function rawState(now) {
    const nk = pick([1, 1, 1, 2, 3]);
    const kids = Array.from({ length: nk }, (_, k) => rawKid(now, k));
    if (nk === 1 && chance(0.5)) return kids[0];                     /* formato antigo: um filho na raiz, sem lista */
    return { children: kids, cur: ri(0, nk - 1), lang: pick(["pt", "en", "es"]), pai: pick(["", "Papai"]) };
  }
  return { rng, pick, ri, rc, chance, rawState };
}

/* entradas hostis ou antigas: o app não pode quebrar nem inventar números */
const HOSTILE = [
  {}, null, [], "x", 42,
  { mesada: "abc", save: null, bonusPct: "5", tae: "3,5", start: "2026-13", span: "24" },
  { children: "x", cur: 99 }, { children: [], cur: -4 },
  { months: { 0: null, 1: "x", 2: { done: true }, 3: { received: "12", saved: "" } } },
  { goals: [{ price: "10", pct: 150 }, { price: 5, pct: -3 }, null, "x"], dsplit: "zzz" },
  { expenses: [{ i: "2", amount: "7.5" }, { amount: 3, goal: "55" }], gifts: [{ amount: "4", task: "9" }] },
  { withdrawals: [{ id: 5, i: 1, amount: 10, goal: 7 }, { id: 6, i: 2, amount: 3 }], mesada: 20 },
  { years: [{ start: "bad", span: "12", dreams: [1, null] }], seen: [1, 2], catNames: { "a b!": 5 }, cats: [{ id: "x y", name: 7 }] },
  { mesada: 20, bonusPct: 5, bonusCap: 3, tae: 4, start: "2025-01", span: 24, months: { 0: { done: true }, 1: { done: true } } },
  { mesada: 1e6, save: 1e6, bonusPct: 100, bonusCap: 1e9, tae: 50, span: 60 },
  { lang: "fr", theme: "a/b", role: "outro", cPai: "red", cFilha: "#12" },
];

const j = (v) => JSON.parse(JSON.stringify(v, (k, x) => (typeof x === "number" && !Number.isFinite(x) ? String(x) : x)));

function evaluate(o, input) {
  const S = o.setS(input);
  const st = o.status();
  const { c, ...stRest } = st;
  const mid = S.mesada > 0 ? S.mesada : 20, pct = S.bonusPct > 0 ? S.bonusPct : 5;
  const idx = Math.max(0, Math.min(S.span - 1, o.currentIdx()));
  const out = {
    state: S,
    currentIdx: o.currentIdx(),
    calc: o.calc(S),
    calcForce: o.calc(S, S.mesada),
    calcExtra: o.calc(S, null, [{ i: idx, amount: 15, vault: true }, { i: idx, amount: 4, vault: false }]),
    calcReal: o.calc({ ...S, realOnly: true }),
    status: stRest,
    vaultNow: o.vaultNow(),
    openMonth: o.openMonth(),
    ahead: o.ahead(st.last),
    nextIdx: o.nextIdx(st.last),
    shortOf: o.shortOf(),
    dreamPcts: o.dreamPcts(),
    dreamOne: o.dreamSplit(st.now, "one"),
    dreamPct: o.dreamSplit(st.now, "pct"),
    dreamPctRich: o.dreamSplit(st.now * 3 + 50, "pct"),
    dreamDefault: o.dreamSplit(st.now),
    badges: o.badges(),
    capFor: [[mid, pct], [mid * 2, pct * 2], [5, 1]].map(([m, p]) => o.capFor(m, p)),
    capSim: [[mid, pct], [mid * 2, pct * 2]].map(([m, p]) => o.capSim(m, p)),
    capMonth: [[mid, pct, 3, 0, "acc"], [mid, pct, 1, 50, "month"], [mid, pct, 1e6, 0, "acc"]].map((a) => o.capMonth(...a)),
    projection: (() => {
      const params = [1, 3, 5].map((years, k) => ({ years, raise: [0, 3, 10][k], mesada: mid, save: S.save, bonusPct: pct, bonusCap: S.bonusCap, tae: S.tae, initial: S.initial, base: S.base }));
      return { params, out: params.map((p) => o.projectYears(p, S)) };
    })(),
    timeTo: [10, 80, 400, 1e5].flatMap((price) => [true, false].map((on) => o.timeTo(price, on, st))),
    to100: [[1, 1, 1], [3, 2, 1], [0, 0], [5], [1, 2, 3, 4, 5, 6, 7]].map((w) => o.to100(w)),
  };
  return j(out);
}

export function buildCases() {
  const { rawState } = makeGen(20261221);
  const cases = [];
  let id = 0;
  for (const now of NOWS) {
    const o = createOracle(now);
    const inputs = [...HOSTILE.map((h) => structuredClone(h)), ...Array.from({ length: 45 }, () => rawState(now))];
    for (const input of inputs) {
      const before = structuredClone(input);   /* a entrada exata, antes de qualquer normalização */
      cases.push({ id: ++id, now, input: before, expect: evaluate(o, input) });
    }
  }
  return cases;
}
