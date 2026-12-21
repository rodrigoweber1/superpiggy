/* Casos para as ações que mudam dados: sorteia sequências de ações (confirmar mês, comprar sonho, gasto, presente,
   tarefa, sonhos, virar o ano, filhos, Ajustes...) e as executa no app web de verdade (appdriver.mjs). Guarda, a cada
   passo, o que o app respondeu (avisos) e o estado que ficou. O teste repete os passos na versão em TypeScript. */

import { createApp } from "./appdriver.mjs";
import { makeGen, NOWS } from "./cases.mjs";

const j = (v) => JSON.parse(JSON.stringify(v, (k, x) => (typeof x === "number" && !Number.isFinite(x) ? String(x) : x)));
const ymAdd = (ym, add) => { const [y, m] = ym.split("-").map(Number); const d = new Date(y, m - 1 + add, 1); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0"); };

function pickSpec(g, S, have, prev) {
  const { pick, ri, rc, chance } = g;
  const N = Math.min(60, Math.max(12, Math.round((S.span || 12) / 12) * 12));
  const month = () => ri(0, N - 1);
  const idOr = (list, other = 987654) => (list.length ? pick(list).id : other);
  const idxOr = (list) => (list.length ? ri(0, list.length - 1) : 0);
  const doneMs = Object.keys(S.months).filter((k) => S.months[k] && S.months[k].done).map(Number);
  const types = [
    "confirm", "confirm", "confirm", "unconfirm", "field", "field", "field", "buygoal", "buygoal", "buygoal", "buygoal", "buygoal", "goal", "expense", "expense", "expense",
    "gift", "gift", "okgift", "delgift", "task", "tkdone", "tkundo", "deltask", "delex", "goal", "goal", "geditgoal", "okgoal",
    "goalup", "delgoal", "dsplit", "pcts", "newyear", "addkid", "switchkid", "rmkid", "renamekid", "syncplan",
    "settings", "settings", "settings", "resetmonths", "role", "role", "delgift", "unconfirm",
  ];
  let t = pick(types);
  /* logo depois de confirmar um mês, desfazer é comum */
  if (prev && prev.t === "confirm" && chance(0.5)) t = "unconfirm";
  switch (t) {
    case "confirm": return { t, i: month(), ...(chance(0.25) ? { typed: String(rc(0, Math.max(1, S.mesada) * 1.4)) } : chance(0.06) ? { typed: "" } : {}) };
    case "unconfirm": return { t, i: prev && prev.t === "confirm" && chance(0.8) ? prev.i : doneMs.length && chance(0.8) ? pick(doneMs) : month() };
    case "field": return { t, i: doneMs.length && chance(0.5) ? pick(doneMs) : month(), f: pick(["received", "saved"]), v: pick([String(rc(0, 60)), String(rc(0, 60)), "", "abc", "12,5", "-5"]) };
    case "buygoal": { const goal = S.goals.length ? pick(S.goals) : { id: 987654, price: 30 };
      const near = [Math.min(goal.price, have), have + 0.003, have + 0.2, have - 0.01, have].map((x) => Math.round(x * 1000) / 1000);
      return { t, id: goal.id, v: String(pick([goal.price, rc(1, goal.price), goal.price * 3, 0, ...near, ...near])) }; }
    case "expense": return { t, month: chance(0.4) ? month() : null, amount: String(pick([rc(0.5, 30), rc(0.5, 90), rc(100, 300), 0, have, have + 0.003, have + 0.2, have - 0.01].map((x) => Math.round(x * 1000) / 1000))), cat: pick(["toys", "food", "other"]), note: pick(["", "  cinema  ", "livro"]) };
    case "gift": return { t, month: month(), amount: String(pick([rc(1, 60), rc(1, 60), 0])), from: pick(["  vovó ", "tio", ""]), vault: chance(0.7) };
    case "okgift": { const p = S.gifts.filter((x) => x.pending); return { t, id: p.length ? pick(p).id : idOr(S.gifts) }; }
    case "delgift": { const ok = S.gifts.filter((x) => !x.pending); return { t, id: ok.length && chance(0.6) ? pick(ok).id : idOr(S.gifts) }; }
    case "task": return { t, name: pick(["Lavar o carro", "  ", "Regar"]), amount: String(pick([rc(1, 15), 0])) };
    case "tkdone": return { t, id: idOr(S.tasks), v: String(pick([rc(1, 20), 0])) };
    case "tkundo": case "deltask": return { t, id: idOr(S.tasks) };
    case "delex": return { t, id: idOr(S.expenses) };
    case "goal": return { t, name: pick(["Bike", "  ", "Livro novo"]), price: String(pick([rc(10, 300), rc(10, 300), 0])), by: pick(["", "", String(month())]) };
    case "geditgoal": return { t, k: idxOr(S.goals), name: pick(["Bicicleta", " ", "Patins"]), price: String(pick([rc(10, 300), 0])), by: pick(["", String(month())]) };
    case "okgoal": case "goalup": case "delgoal": return { t, k: idxOr(S.goals) };
    case "dsplit": return { t, v: pick(["one", "pct"]) };
    case "pcts": { const open = S.goals; const vals = open.map(() => ri(0, 100)); const sum = vals.reduce((a, x) => a + x, 0);
      if (vals.length && chance(0.6)) vals[0] += 100 - sum;
      return { t, entries: open.map((x, i) => ({ id: String(x.id), value: pick([String(vals[i]), String(vals[i]), "", "x", "50.5"]) })) }; }
    case "newyear": return { t };
    case "addkid": return { t, name: pick(["Pedro", "Lia", "  ", S.filha || "Ana", "Teo"]), sex: pick(["f", "m"]) };
    case "switchkid": return { t, i: ri(0, Math.max(0, S.children.length)) };
    case "rmkid": case "syncplan": case "resetmonths": return { t };
    case "renamekid": return { t, name: pick(["Maria", "  ", "Sofia", ...(S.children.length > 1 ? [S.children[0].filha] : [])]), sex: pick(["f", "m"]) };
    case "role": return { t, v: pick(["pai", "filha"]) };
    case "settings": {
      const num = (v, fn) => String(chance(0.55) ? v : fn());
      return { t, scope: pick([true, false, null]), vals: {
        mesada: num(S.mesada, () => pick([rc(5, 80), 0, "20,5"])), save: num(S.save, () => pick([rc(0, 60), 999])),
        bonusPct: num(S.bonusPct, () => pick([0, 5, 10, 150])), bonusCap: num(S.bonusCap, () => pick([0, 3, 100])),
        bonusGifts: chance(0.5) ? (S.bonusGifts ? "yes" : "no") : pick(["yes", "no"]), base: chance(0.5) ? S.base : pick(["acc", "month"]),
        tae: num(S.tae, () => pick([0, 3, 12])), initial: num(S.initial, () => pick([0, 50, rc(0, 300)])),
        ...(() => {
          /* às vezes mira a borda: um mês usado cai exatamente no último mês ou logo depois dele */
          const used = doneMs.concat(S.expenses.map((e) => e.i), S.gifts.map((x) => x.i)).filter((i) => i >= 0 && i < N);
          if (used.length && chance(0.5)) {
            const span = pick([12, 24, 36]), hi = Math.max(...used), lo = Math.min(...used);
            const shift = pick([hi - span + 1, hi - span + 2, lo, lo - 1, hi - span]);
            return { start: ymAdd(S.start, shift), span: String(span) };
          }
          return { start: chance(0.6) ? S.start : ymAdd(S.start, ri(-3, 3)), span: String(chance(0.6) ? S.span : pick([12, 24, 36])) };
        })(),
      } };
    }
  }
}

/** Executa um passo no app web. */
function runSpec(app, s) {
  switch (s.t) {
    case "confirm": return app.click({ act: "confirm", i: s.i }, s.typed);
    case "unconfirm": return app.click({ act: "unconfirm", i: s.i });
    case "field": return app.change({ f: s.f, i: s.i }, s.v);
    case "buygoal": app.field("buv" + s.id, { value: s.v }); return app.click({ act: "buygoal", id: s.id });
    case "expense": app.setSpMonth(s.month); app.field("eAmt", { value: s.amount }); app.field("eCat", { value: s.cat }); app.field("eNote", { value: s.note }); return app.submit("exForm");
    case "gift": app.field("gAmt", { value: s.amount }); app.field("gMonth", { value: String(s.month) }); app.field("gFrom", { value: s.from }); app.field("gVault", { checked: s.vault }); return app.submit("gfForm");
    case "okgift": case "delgift": case "delex": case "deltask": case "tkundo": return app.click({ act: { okgift: "okgift", delgift: "delgift", delex: "delex", deltask: "deltask", tkundo: "tkundo" }[s.t], id: s.id });
    case "task": app.field("tkName", { value: s.name }); app.field("tkAmt", { value: s.amount }); return app.submit("tkForm");
    case "tkdone": app.field("tkv" + s.id, { value: s.v }); return app.click({ act: "tkdone", id: s.id });
    case "goal": app.field("gName", { value: s.name }); app.field("gPrice", { value: s.price }); app.field("gBy", { value: s.by }); return app.submit("goalForm");
    case "geditgoal": app.setEditGoal(s.k); app.field("geName", { value: s.name }); app.field("gePrice", { value: s.price }); app.field("geBy", { value: s.by }); return app.submit("geditForm");
    case "okgoal": case "goalup": case "delgoal": return app.click({ act: s.t, k: s.k });
    case "dsplit": return app.click({ act: "dsplit", v: s.v });
    case "pcts": app.lists("pctForm", "[data-pct]", s.entries.map((e) => ({ value: e.value, dataset: { pct: e.id } }))); app.render(); return app.submit("pctForm");
    case "newyear": return app.click({ act: "newyear" });
    case "addkid": app.field("kidNew", { value: s.name }); app.field("kidSex", { value: s.sex }); return app.submit("kidForm");
    case "switchkid": return app.click({ act: "switchkid", i: s.i });
    case "rmkid": return app.click({ act: "rmkid" });
    case "syncplan": return app.click({ act: "syncplan" });
    case "renamekid": app.field("kidName", { value: s.name }); app.field("kidNameSex", { value: s.sex }); return app.submit("editKidForm");
    case "resetmonths": return app.click({ act: "resetmonths" });
    case "role": return app.role(s.v);
    case "settings": app.lists("setForm", "[id^=s_]", Object.entries(s.vals).map(([k, v]) => ({ id: "s_" + k, value: String(v) }))); app.scope(s.scope); return app.submit("setForm");
  }
}

export function buildActionCases() {
  const cases = [];
  let id = 0;
  NOWS.forEach((now, n) => {
    const g = makeGen(77100 + n);
    const app = createApp(now);
    for (let c = 0; c < 120; c++) {
      const input = g.rawState(now);
      input.role = g.pick(["pai", "pai", "pai", "filha"]);
      const caseId = ++id;
      app.setS(structuredClone(input));
      app.clearFields();
      const steps = [];
      const initial = j(app.getS());
      const n_steps = g.ri(1, 6);
      for (let k = 0; k < n_steps; k++) {
        const spec = pickSpec(g, app.getS(), app.peek().have, steps.length ? steps[steps.length - 1].spec : null);
        const seed = caseId * 100 + k;
        app.seed(seed);
        app.scope(null);
        runSpec(app, spec);
        const res = app.take();
        const asked = app.scopeAsked().length;
        steps.push({ spec, seed, res, asked, state: j(app.getS()) });
        app.clearFields();
      }
      cases.push({ id: caseId, now, input, initial, steps });
    }
  });
  return cases;
}
