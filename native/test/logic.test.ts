/* Prova de paridade: a lógica em TypeScript tem de dar os mesmos números que o código do index.html.
   Os casos vêm de tools/cases.mjs, que roda o app web de verdade (sandbox do Node, data fixada). */

import assert from "node:assert/strict";
import { test } from "node:test";
// @ts-expect-error módulo .mjs sem tipos
import { buildCases } from "../tools/cases.mjs";
import {
  ahead, badges, calc, capFor, capMonth, capSim, currentIdx, dreamPcts, dreamSplit, nextIdx, normalize, openMonth,
  projectYears, resetIdSeq, setClock, shortOf, status, timeTo, to100, vaultNow,
} from "../src/logic/index.ts";
import type { CalcInput } from "../src/logic/index.ts";

/* mesma serialização do gabarito: Infinity vira texto, undefined some */
const j = (v: unknown) => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === "number" && !Number.isFinite(x) ? String(x) : x)));

/* igualdade com tolerância de 1e-9 nos números; devolve o caminho da primeira diferença, ou null */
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

const cases = buildCases() as { id: number; now: string; input: unknown; expect: Record<string, any> }[];

test("há casos suficientes", () => { assert.ok(cases.length >= 150, `só ${cases.length} casos`); });

for (const c of cases) {
  test(`caso ${c.id} (${c.now.slice(0, 10)})`, () => {
    setClock(() => new Date(c.now));
    resetIdSeq();
    const S = normalize(structuredClone(c.input));
    const e = c.expect;
    const check = (name: string, got: unknown) => {
      const d = diff(j(got), e[name], name);
      assert.equal(d, null, `${name}: ${d}`);
    };

    check("state", S);
    check("currentIdx", currentIdx(S));
    check("calc", calc(S));
    check("calcForce", calc(S, S.mesada));
    const idx = Math.max(0, Math.min(S.span - 1, currentIdx(S)));
    check("calcExtra", calc(S, null, [{ i: idx, amount: 15, vault: true }, { i: idx, amount: 4, vault: false }]));
    check("calcReal", calc({ ...S, realOnly: true } as CalcInput));

    const st = status(S);
    const { c: _c, ...stRest } = st;
    check("status", stRest);
    check("vaultNow", vaultNow(S, calc(S)));
    check("openMonth", openMonth(S, calc(S)));
    check("ahead", ahead(S, st.last));
    check("nextIdx", nextIdx(S, st.last));
    check("shortOf", shortOf(S));

    check("dreamPcts", dreamPcts(S));
    check("dreamOne", dreamSplit(st.now, "one", undefined, S));
    check("dreamPct", dreamSplit(st.now, "pct", undefined, S));
    check("dreamPctRich", dreamSplit(st.now * 3 + 50, "pct", undefined, S));
    check("dreamDefault", dreamSplit(st.now, undefined, undefined, S));
    check("badges", badges(S));

    const mid = S.mesada > 0 ? S.mesada : 20, pct = S.bonusPct > 0 ? S.bonusPct : 5;
    check("capFor", ([[mid, pct], [mid * 2, pct * 2], [5, 1]] as [number, number][]).map(([m, p]) => capFor(S.tae, m, p)));
    check("capSim", ([[mid, pct], [mid * 2, pct * 2]] as [number, number][]).map(([m, p]) => capSim(S.tae, m, p)));
    check("capMonth", [
      capMonth(S.tae, mid, pct, 3, 0, "acc"), capMonth(S.tae, mid, pct, 1, 50, "month"), capMonth(S.tae, mid, pct, 1e6, 0, "acc"),
    ]);

    const proj = e.projection as { params: Parameters<typeof projectYears>[0][]; out: unknown };
    check("projection", { params: proj.params, out: proj.params.map((p) => projectYears(p, S)) });
    /* os parâmetros vêm do gabarito; só a saída precisa bater */
    assert.equal(diff(j(proj.params.map((p) => projectYears(p, S))), proj.out, "projection.out"), null);

    check("timeTo", [10, 80, 400, 1e5].flatMap((price) => [true, false].map((on) => timeTo(S, price, on, st))));
    check("to100", [[1, 1, 1], [3, 2, 1], [0, 0], [5], [1, 2, 3, 4, 5, 6, 7]].map((w) => to100(w)));
  });
}
