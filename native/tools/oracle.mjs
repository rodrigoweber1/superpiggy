/* O «oráculo»: carrega as funções de cálculo do index.html tal como estão (sem copiar nada) dentro de um
   sandbox do Node, com a data fixada, e as expõe para gerar resultados de referência. */

import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
export const HTML_PATH = resolve(here, "..", "..", "index.html");

/* trechos do <script> usados (linhas 1-based, inclusive). Cada um confere o texto da primeira linha,
   para o gerador falhar alto se o index.html mudar de lugar. */
const SEGMENTS = [
  [826, 952, "/* ---------- estado ---------- */"],
  [972, 1085, "/* duração do plano em meses: 12, 24, 36, 48 ou 60 */"],
  [1129, 1129, "const kidRec ="],
  [1154, 1202, "const boughtGoal ="],
  [1225, 1239, "function status(){"],
  [1714, 1735, "const CAP_MONTH = 10;"],
  [2109, 2121, "function projectYears(p, kid){"],
  [2301, 2313, "function badges(){"],
  [2328, 2340, "function timeTo(price, bonusOn, st){"],
];

const API = `
globalThis.__api = {
  setS(o){ idSeq = 0; S = normalize(o); return S; },
  getS: () => S,
  calc: (s, f, e) => calc(s, f, e),
  status: () => status(),
  openMonth: () => { const c = calc(S); return openMonth(S, c); },
  vaultNow: () => vaultNow(S, calc(S)),
  ahead: last => ahead(last),
  shortOf: () => shortOf(S),
  dreamPcts: () => dreamPcts(S),
  dreamSplit: (now, mode, pcts) => dreamSplit(now, mode, pcts, S),
  badges: () => badges(),
  capFor: (m, p) => capFor(m, p),
  capSim: (m, p) => capSim(m, p),
  capMonth: (m, p, cap, initial, base) => capMonth(m, p, cap, initial, base),
  projectYears: (p, kid) => projectYears(p, kid),
  timeTo: (price, on, st) => timeTo(price, on, st),
  to100: w => to100(w),
  normalizeRaw: o => { idSeq = 0; return normalize(o); },
  currentIdx: () => currentIdx(),
  nextIdx: last => nextIdx(last),
};
`;

function sourceFromHtml() {
  const lines = readFileSync(HTML_PATH, "utf8").split(/\r?\n/);
  let src = "";
  for (const [from, to, expect] of SEGMENTS) {
    const first = lines[from - 1].trimStart();
    if (!first.startsWith(expect)) {
      throw new Error(`index.html mudou: linha ${from} devia começar com «${expect}», mas começa com «${first.slice(0, 60)}»`);
    }
    src += lines.slice(from - 1, to).join("\n") + "\n";
  }
  return src + API;
}

/** Cria um sandbox novo com a data «now» fixada (objeto Date ou milissegundos). */
export function createOracle(now) {
  const NOW = new Date(now).getTime();
  class FakeDate extends Date {
    constructor(...a) { if (a.length) super(...a); else super(NOW); }
    static now() { return NOW; }
  }
  const store = new Map();
  const sandbox = {
    Date: FakeDate, structuredClone, console,
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); },
    },
    alert() {}, document: {}, window: {},
  };
  vm.createContext(sandbox);
  vm.runInContext(sourceFromHtml(), sandbox, { filename: "index.html(extraído)" });
  return sandbox.__api;
}
