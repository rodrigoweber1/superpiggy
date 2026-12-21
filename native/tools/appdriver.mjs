/* Dirige o app web de verdade: roda o <script> inteiro do index.html num sandbox do Node, com um DOM de mentira
   (qualquer coisa que o app peça à página responde sem fazer nada) e a data fixada. Os cliques e envios de
   formulário chegam aos mesmos manipuladores que o navegador usaria, então o estado que sai é o do app real. */

import { readFileSync } from "node:fs";
import vm from "node:vm";
import { HTML_PATH } from "./oracle.mjs";

/* qualquer propriedade existe, qualquer chamada devolve outro objeto igual: serve de «página» */
const mk = (name = "x") => new Proxy(function () {}, {
  get: (t, k) => (k === Symbol.toPrimitive ? () => "" : k === "then" ? undefined : k === "length" ? 0 : (k in t ? t[k] : mk(name + "." + String(k)))),
  set: () => true, apply: () => mk(name + "()"), construct: () => mk(name + "new"), has: () => true,
});

const API = `
(function(){
  const mulberry = a => () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const log = { toasts: [], alerts: [] }, keyOf = {};
  const _t = t;
  t = function(k, ...a){ const s = _t(k, ...a); keyOf[s] = k; return s; };
  toast = function(x){ __h.toastShown = true; log.toasts.push(keyOf[x] ?? x); };
  toastUndo = function(x, snap){ undoSnap = snap; __h.toastShown = true; log.toasts.push(keyOf[x] ?? x); };
  askScope = function(months, done){ __h.scopeAsked.push(months); if(__h.scopeAnswer !== null) done(__h.scopeAnswer); };
  const _bind = bind;
  bind = function(){ for(const k of Object.keys(__h.L)) delete __h.L[k]; _bind(); };
  /* animações do porquinho: só desenho e som, nada de dados */
  ["spit", "spitFamily", "pigSpeak", "oinkTo"].forEach(n => { if (typeof globalThis[n] === "function") globalThis[n] = () => {}; });
  globalThis.alert = x => { log.alerts.push(keyOf[x] ?? x); };
  globalThis.confirm = () => true;
  globalThis.__api = {
    setS(o){ __h.toastShown = false; idSeq = 0; S = normalize(o); sim = null; inv = null; spMonth = null; editGoal = null; editCat = null; editKid = false; undoSnap = null; __h.reset(); render(); log.toasts.length = 0; log.alerts.length = 0; },
    getS(){ syncKid(); return S; },
    seed(n){ Math.random = mulberry(n); },
    setSpMonth(m){ spMonth = m; },
    setEditGoal(k){ editGoal = k; },
    scope(answer){ __h.scopeAnswer = answer; __h.scopeAsked.length = 0; },
    scopeAsked: () => __h.scopeAsked.slice(),
    field(id, props){ __h.fields[id] = Object.assign(__h.fields[id] || {}, props); },
    lists(id, sel, arr){ __h.lists[id + "|" + sel] = arr; },
    clearFields(){ __h.fields = {}; __h.lists = {}; },
    render(){ render(); },
    click(dataset, typed){ __h.click(dataset, typed); __h.flush(); },
    change(dataset, value){ __h.change(dataset, value); __h.flush(); },
    submit(id){ (__h.L[id] && __h.L[id].submit || []).slice().forEach(fn => fn({ preventDefault(){} })); __h.flush(); },
    take(){ __h.toastShown = false; const r = { toasts: log.toasts.slice(), alerts: log.alerts.slice() }; log.toasts.length = 0; log.alerts.length = 0; return r; },
    peek: () => ({ have: noKid() ? 0 : status().now }),
    undo(){ doUndo(); },
    role(v){ S.role = v; save(); render(); __h.flush(); },
  };
  render();
  log.toasts.length = 0; log.alerts.length = 0;
})();
`;

export function createApp(now) {
  const html = readFileSync(HTML_PATH, "utf8");
  const src = html.slice(html.indexOf("<script>") + 8, html.lastIndexOf("</script>"));
  const NOW = new Date(now).getTime();
  class FakeDate extends Date {
    constructor(...a) { if (a.length) super(...a); else super(NOW); }
    static now() { return NOW; }
  }
  const store = new Map();
  const h = {
    L: {}, docL: {}, fields: {}, lists: {}, scopeAsked: [], scopeAnswer: null, timers: [], toastShown: false,
    flush() { while (h.timers.length) h.timers.shift()(); },
    reset() { h.fields = {}; h.lists = {}; h.scopeAsked.length = 0; h.scopeAnswer = null; },
    click(dataset, typed) {
      const row = typed === undefined ? null : { querySelector: () => ({ value: typed, defaultValue: "\u0000", focus() {} }) };
      const el = { dataset: Object.fromEntries(Object.entries(dataset).map(([k, v]) => [k, String(v)])), closest: () => row };
      (h.docL.click || []).forEach((fn) => fn({ target: { closest: () => el } }));
    },
    change(dataset, value) {
      const d = Object.fromEntries(Object.entries(dataset).map(([k, v]) => [k, String(v)]));
      (h.docL.change || []).forEach((fn) => fn({ target: { dataset: d, value: String(value), checked: false } }));
    },
  };
  const el = (id) => {
    const base = {
      id,
      get value() { return h.fields[id]?.value ?? ""; },
      get checked() { return !!h.fields[id]?.checked; },
      set value(_v) {}, set checked(_v) {},
      dataset: {},
      addEventListener(ev, fn) { ((h.L[id] ||= {})[ev] ||= []).push(fn); },
      classList: { contains: () => (id === "toast" ? h.toastShown : false), add() {}, remove() {}, toggle() {} },
      querySelectorAll: (sel) => h.lists[id + "|" + sel] || [],
    };
    return new Proxy(base, { get: (t, k) => (k in t ? t[k] : mk(id + "." + String(k))), set: (t, k, v) => { if (!(k in t)) return true; t[k] = v; return true; } });
  };
  const doc = new Proxy({}, {
    get: (t, k) => {
      if (k === "addEventListener") return (ev, fn) => { (h.docL[ev] ||= []).push(fn); };
      if (k === "getElementById") return (id) => el(id);
      return mk("document." + String(k));
    },
  });
  const sb = {
    Date: FakeDate, structuredClone, console, Intl, document: doc, window: mk("window"), navigator: mk("navigator"),
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => { store.set(k, String(v)); }, removeItem: (k) => { store.delete(k); } },
    sessionStorage: { getItem: () => "1", setItem() {} },
    setTimeout: (fn, ms) => { if (!ms) h.timers.push(fn); return 0; }, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, queueMicrotask() {},
    alert() {}, confirm: () => true, indexedDB: mk("idb"), AudioContext: mk("AC"), requestAnimationFrame: () => 0,
    matchMedia: () => ({ matches: false, addEventListener() {} }), Blob: mk("Blob"), URL: mk("URL"),
    fetch: () => new Promise(() => {}), location: mk("location"), __h: h,
  };
  vm.createContext(sb);
  vm.runInContext(src + "\n" + API, sb, { filename: "index.html(app)" });
  return sb.__api;
}
