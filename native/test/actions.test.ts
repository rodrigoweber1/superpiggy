/* Paridade das ações que mudam dados: cada passo sorteado é executado no app web de verdade (tools/appdriver.mjs)
   e repetido na versão em TypeScript. Comparam-se os avisos mostrados e o estado que ficou depois de cada passo. */

import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error módulo .mjs sem tipos
import { buildActionCases } from "../tools/actioncases.mjs";
import * as L from "../src/logic/index.ts";
import type { ActionResult, AppState } from "../src/logic/index.ts";

const j = (v: unknown) => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === "number" && !Number.isFinite(x) ? String(x) : x)));

function diff(a: unknown, b: unknown, path = "$"): string | null {
  if (typeof a === "number" && typeof b === "number") {
    return Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(a), Math.abs(b)) ? null : `${path}: ${a} ≠ ${b}`;
  }
  if (Array.isArray(a) && Array.isArray(b)) {
    if (a.length !== b.length) return `${path}: tamanho ${a.length} ≠ ${b.length}`;
    for (let i = 0; i < a.length; i++) { const d = diff(a[i], b[i], `${path}[${i}]`); if (d) return d; }
    return null;
  }
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a as object).sort(), kb = Object.keys(b as object).sort();
    if (ka.join() !== kb.join()) return `${path}: chaves {${ka}} ≠ {${kb}}`;
    for (const k of ka) { const d = diff((a as never)[k], (b as never)[k], `${path}.${k}`); if (d) return d; }
    return null;
  }
  return Object.is(a, b) ? null : `${path}: ${JSON.stringify(a)} ≠ ${JSON.stringify(b)}`;
}

function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const none = (): ActionResult => ({ toasts: [], alerts: [] });
const numOrNull = (s: string): number | null => (s === "" ? null : +s);

/** Executa um passo sorteado na versão em TypeScript. Devolve os avisos e, nos Ajustes, se a pergunta foi feita. */
function exec(S: AppState, s: any): { res: ActionResult; asked: number } {
  let res: ActionResult = none(), asked = 0;
  switch (s.t) {
    case "confirm": res = L.confirmMonth(S, s.i, s.typed); break;
    case "unconfirm": res = L.unconfirmMonth(S, s.i); break;
    case "field": res = L.setMonthField(S, s.i, s.f, s.v); break;
    case "buygoal": res = L.buyGoal(S, s.id, parseFloat(s.v)); break;
    case "expense": res = L.addExpense(S, { month: s.month, amount: parseFloat(s.amount), cat: s.cat, note: s.note }); break;
    case "gift": res = L.addGift(S, { month: +s.month, amount: parseFloat(s.amount), from: s.from, vault: s.vault }); break;
    case "okgift": res = L.approveGift(S, s.id); break;
    case "delgift": res = L.delGift(S, s.id); break;
    case "task": res = L.addTask(S, { name: s.name, amount: parseFloat(s.amount) }); break;
    case "tkdone": res = L.completeTask(S, s.id, parseFloat(s.v)); break;
    case "tkundo": res = L.undoTask(S, s.id); break;
    case "deltask": res = L.delTask(S, s.id); break;
    case "delex": res = L.delExpense(S, s.id); break;
    case "goal": res = L.addGoal(S, { name: s.name, price: parseFloat(s.price), by: numOrNull(s.by) }); break;
    case "geditgoal": res = L.editGoal(S, s.k, { name: s.name, price: parseFloat(s.price), by: numOrNull(s.by) }); break;
    case "okgoal": res = L.approveGoal(S, s.k); break;
    case "goalup": res = L.moveGoalUp(S, s.k); break;
    case "delgoal": res = L.delGoal(S, s.k); break;
    case "dsplit": res = L.setDreamSplit(S, s.v); break;
    case "pcts": res = L.setDreamPcts(S, s.entries); break;
    case "newyear": res = L.startNewYear(S); break;
    case "addkid": res = L.addKidChecked(S, s.name, s.sex); break;
    case "switchkid": res = L.switchKid(S, s.i); break;
    case "rmkid": res = L.removeCurKid(S); break;
    case "syncplan": res = L.syncPlanToKids(S); break;
    case "renamekid": res = L.renameKid(S, s.name, s.sex); break;
    case "resetmonths": res = L.resetMonths(S); break;
    case "role": S.role = s.v; break;
    case "settings": {
      const plan = L.planSettings(S, s.vals);
      if (!plan.ok) { res = plan.result; break; }
      if (plan.askMonths.length) { asked = 1; res = s.scope === null ? none() : plan.apply(s.scope); } else res = plan.apply(false);
      break;
    }
    default: throw new Error("passo desconhecido: " + s.t);
  }
  return { res: { toasts: res.toasts, alerts: res.alerts }, asked };
}

const cases = buildActionCases() as any[];

test("há casos suficientes", () => {
  assert.ok(cases.length >= 100);
  assert.ok(cases.reduce((a, c) => a + c.steps.length, 0) >= 300);
});

for (const c of cases) {
  test(`ações, caso ${c.id} (${c.now.slice(0, 10)})`, () => {
    L.setClock(() => new Date(c.now));
    L.resetIdSeq();
    const S = L.normalize(structuredClone(c.input));
    /* o app web redesenha ao abrir: confere conquistas e papel */
    L.afterRender(S); L.syncKid(S);
    assert.equal(diff(j(S), c.initial, "inicial"), null, "estado inicial");

    c.steps.forEach((st: any, k: number) => {
      L.setRandom(mulberry32(st.seed));
      const { res, asked } = exec(S, st.spec);
      /* salvar e redesenhar, como o app web faz depois de cada ação */
      L.syncKid(S); L.afterRender(S); L.syncKid(S);
      const where = `passo ${k + 1} ${JSON.stringify(st.spec)}`;
      assert.deepEqual(res.toasts, [...st.res.toasts], `${where}: avisos`);
      assert.deepEqual(res.alerts, [...st.res.alerts], `${where}: alertas`);
      assert.equal(asked, st.asked, `${where}: pergunta dos Ajustes`);
      const d = diff(j(S), st.state, "estado");
      assert.equal(d, null, `${where}: ${d}`);
    });
  });
}
