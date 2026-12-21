/* Estado salvo: valores iniciais, limpeza de dados vindos do armazenamento ou de arquivo, migração e normalização.
   Porte fiel de DEFAULTS, cleanKid, migrateWd, normalize e freezeDone do index.html. */

import { calc, ruleOf } from "./calc.ts";
import { idxOf, nowDate, todayYM } from "./clock.ts";
import type { AppState, CalcInput, Kid } from "./types.ts";

export const DEFAULT_C_PAI = "#1F5C5A";
export const DEFAULT_C_FILHA = "#E8735A";

/** Todo plano começa zerado. O mês inicial é o mês atual, por isso é calculado a cada chamada. */
export const makeDefaults = (): AppState => ({
  filha: "", pai: "",
  mesada: 0, save: 0, bonusPct: 0, bonusCap: 0, bonusGifts: true, base: "acc", tae: 0, initial: 0,
  sex: "f", start: todayYM(), span: 12, months: {}, goals: [], dsplit: "one", withdrawals: [], expenses: [], gifts: [], tasks: [],
  seen: null, years: [], raise: 0, cats: [], catNames: {}, kidId: "k1", children: [], cur: 0, lastBackup: null,
  cover: true, coverSound: true, coverReduce: false, btnPai: "", btnFilha: "", role: "pai",
  lang: "pt", theme: "classic", cPai: DEFAULT_C_PAI, cFilha: DEFAULT_C_FILHA,
});

export const CHILD_KEYS = [
  "kidId", "filha", "mesada", "save", "bonusPct", "bonusCap", "bonusGifts", "base", "tae", "initial", "sex", "start", "span",
  "months", "goals", "dsplit", "withdrawals", "expenses", "gifts", "tasks", "seen", "years", "raise", "cats", "catNames",
  "btnFilha", "cFilha",
] as const;

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;

export const pickKid = (o: Any): Kid => {
  const r: Any = {};
  CHILD_KEYS.forEach((k) => { r[k] = structuredClone(o[k]); });
  return r as Kid;
};

/* nada do que vem do armazenamento ou de um arquivo entra no app sem conferir o tipo */
const isObj = (x: unknown): x is Record<string, any> => !!x && typeof x === "object" && !Array.isArray(x);
const numOr = (v: any, d: any = 0): any => (v !== null && v !== "" && Number.isFinite(+v) ? +v : d);
const txt = (v: unknown): string => (v == null ? "" : String(v));
const idStr = (v: unknown): string => txt(v).replace(/[^\w-]/g, "");
const list = (v: unknown): Record<string, any>[] => (Array.isArray(v) ? v : []).filter(isObj);
const hex = (v: any, d: string): string => (/^#[0-9a-fA-F]{6}$/.test(v) ? v : d);
const ymOr = (v: any, d: string): string => (/^\d{4}-(0[1-9]|1[0-2])$/.test(v) ? v : d);

/* Identificador de itens novos (gasto, presente, sonho...). A fonte do acaso é trocável para os testes. */
let random: () => number = Math.random;
export const setRandom = (fn: () => number): void => { random = fn; };
export const newId = (): number => nowDate().getTime() * 1000 + Math.floor(random() * 1000);

let idSeq = 0;
/** Para testes: reinicia a sequência de ids gerados quando o dado não traz id. */
export const resetIdSeq = (): void => { idSeq = 0; };
const numId = (v: any): number => (Number.isFinite(+v) && +v ? +v : ++idSeq);
const money_ = (o: Any, keys: string[]): void => keys.forEach((k) => { o[k] = numOr(o[k]); });

export function cleanKid(c: Any): Kid {
  money_(c, ["mesada", "save", "bonusPct", "bonusCap", "tae", "initial", "raise"]);
  c.span = numOr(c.span, 12); c.start = ymOr(c.start, todayYM()); c.base = c.base === "month" ? "month" : "acc";
  c.sex = c.sex === "m" ? "m" : "f"; c.bonusGifts = c.bonusGifts !== false;
  c.kidId = idStr(c.kidId) || "k" + (++idSeq); c.filha = txt(c.filha); c.btnFilha = txt(c.btnFilha); c.cFilha = hex(c.cFilha, DEFAULT_C_FILHA);
  const ms: Any = isObj(c.months) ? c.months : {};
  Object.keys(ms).forEach((k) => {
    const m = ms[k]; if (!isObj(m)) { delete ms[k]; return; }
    ["received", "saved"].forEach((f) => { const v = numOr(m[f], null); if (v === null) delete m[f]; else m[f] = v; });
    if (m.rule) { if (!isObj(m.rule)) delete m.rule; else money_(m.rule, ["bonusPct", "bonusCap", "tae"]); }
  });
  c.months = ms;
  c.goals = list(c.goals).map((g) => ({
    ...g, id: numId(g.id), name: txt(g.name), price: numOr(g.price),
    ...(g.by === undefined ? {} : { by: g.by === null ? null : numOr(g.by, null) }),
    ...(g.pct === undefined ? {} : { pct: Math.max(0, Math.min(100, Math.round(numOr(g.pct)))) }),
  }));
  c.dsplit = c.dsplit === "pct" ? "pct" : "one";
  c.expenses = list(c.expenses).map((e) => ({
    ...e, id: numId(e.id), i: Math.trunc(numOr(e.i)), amount: numOr(e.amount), cat: idStr(e.cat) || "other", note: txt(e.note),
    goal: e.goal ? numId(e.goal) : null,
  }));
  c.gifts = list(c.gifts).map((g) => {
    const x: Any = { ...g, id: numId(g.id), i: Math.trunc(numOr(g.i)), amount: numOr(g.amount), from: txt(g.from) };
    if (x.note !== undefined) x.note = txt(x.note);
    if (x.task !== undefined) x.task = numId(x.task);
    return x;
  });
  c.tasks = list(c.tasks).map((k) => ({ ...k, id: numId(k.id), name: txt(k.name), amount: numOr(k.amount) }));
  c.cats = list(c.cats).map((k) => ({ ...k, id: idStr(k.id), name: txt(k.name) }));
  c.catNames = Object.fromEntries(Object.entries(isObj(c.catNames) ? c.catNames : {}).map(([k, v]) => [idStr(k), txt(v)]));
  c.years = list(c.years).map((y) => {
    const x: Any = {
      ...y, start: ymOr(y.start, todayYM()), span: numOr(y.span, 12),
      dreams: (Array.isArray(y.dreams) ? y.dreams : []).map(txt),
    };
    money_(x, ["final", "saved", "bonus", "interest", "withdrawn"]);
    return x;
  });
  c.seen = Array.isArray(c.seen) ? c.seen.map(txt) : null;
  return c as Kid;
}

/** As antigas «retiradas» viram gastos (com o sonho, se houver). */
export function migrateWd(r: Any): Any {
  if (Array.isArray(r.withdrawals) && r.withdrawals.length) {
    r.expenses = (r.expenses || []).concat(
      r.withdrawals.map((w: Any) => ({ id: w.id, i: w.i, amount: w.amount, cat: "other", note: w.note || "", goal: w.goal || null })),
    );
  }
  r.withdrawals = [];
  return r;
}

/** Meses confirmados guardam o que foi depositado, e todo mês encerrado guarda as regras de bônus e juros da época:
    mudar o plano nos Ajustes não reescreve o passado. Mês que voltou a ficar em aberto segue os Ajustes de novo.
    Sem nenhum mês confirmado, só há o que guardar quando o plano já tem Coins e bônus ou juros. */
export function freezeDone(r: Any): Any {
  const ms: Any = r.months || (r.months = {});
  const idx = Object.keys(ms).filter((k) => ms[k] && ms[k].done);
  const last = idx.length ? Math.max(...idx.map(Number)) : -1, now = idxOf(r.start);
  Object.keys(ms).forEach((k) => {
    const m = ms[k];
    if (!m || m.done || !m.rule || +k < now || +k < last) return;
    delete m.rule;
    if (!Object.keys(m).length) delete ms[k];
  });
  if (!idx.length && !(r.mesada > 0 && (r.bonusPct > 0 || r.tae > 0))) return r;
  const rows = calc(r as CalcInput).rows;
  idx.forEach((k) => {
    const m = ms[k], row = rows[Number(k)];
    if (!row) return;
    if (m.received == null) m.received = row.received;
    if (m.saved == null) m.saved = row.saved;
    if (!m.rule) m.rule = ruleOf(r);
  });
  rows.forEach((row) => {
    const i = row.i;
    if ((i < now || i < last) && !(ms[i] && ms[i].rule)) ms[i] = { ...ms[i], rule: ruleOf(r) };
  });
  return r;
}

export function normalize(o: unknown): AppState {
  const D = makeDefaults();
  const s: Any = Object.assign(structuredClone(D), o);
  migrateWd(s);
  if (!Array.isArray(s.children) || !s.children.length) { s.children = [pickKid(s)]; s.cur = 0; }
  s.cur = Math.min(Math.max(0, s.cur | 0), s.children.length - 1);
  const kd = pickKid(D);
  s.children = s.children.map((c: Any, i: number) =>
    freezeDone(cleanKid(migrateWd(Object.assign(structuredClone(kd), c, { kidId: (c && c.kidId) || "k" + (i + 1) })))));
  s.lang = ["pt", "en", "es"].includes(s.lang) ? s.lang : "pt";
  s.theme = idStr(s.theme) || "classic";
  s.role = s.role === "filha" ? "filha" : "pai";
  s.cPai = hex(s.cPai, D.cPai); s.pai = txt(s.pai); s.btnPai = txt(s.btnPai);
  Object.assign(s, structuredClone(s.children[s.cur]));
  return s as AppState;
}
