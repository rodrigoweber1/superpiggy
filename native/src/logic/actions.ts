/* Ações que mudam os dados da família. Portes fiéis das regras que, no index.html, viviam dentro dos manipuladores
   de clique e de formulário, misturadas com a tela.

   Cada ação recebe o estado (AppState, que o chamador guarda e salva), altera-o no lugar e devolve quais mensagens
   a tela deve mostrar. As mensagens são chaves do dicionário de textos («toasts» = avisos que somem; «alerts» =
   avisos que pedem OK). Quem pergunta «tem certeza?» (apagar filho, virar o ano...) é a tela: estas funções fazem
   o que acontece depois do «sim». Salvar, redesenhar e desfazer também são da tela (veja snapshot/restoreSnapshot). */

import { calc, RULE_KEYS, ruleOf, spanOf } from "./calc.ts";
import { todayYM } from "./clock.ts";
import { checkBadges } from "./badges.ts";
import { boughtGoal, dreamPcts } from "./dreams.ts";
import { freezeDone, makeDefaults, newId, normalize, pickKid } from "./state.ts";
import type { AppState, CalcInput, Kid } from "./types.ts";
import { currentIdx, openMonth, shortOf, status } from "./vault.ts";

export interface ActionResult {
  toasts: string[];
  alerts: string[];
}
const none = (): ActionResult => ({ toasts: [], alerts: [] });
const toast = (k: string): ActionResult => ({ toasts: [k], alerts: [] });
const alertk = (k: string): ActionResult => ({ toasts: [], alerts: [k] });

const isPai = (S: AppState): boolean => S.role === "pai";
const NM = (S: Kid): number => spanOf(S);
const clampMonth = (S: Kid): number => Math.max(0, Math.min(NM(S) - 1, currentIdx(S)));
const taskGift = (rec: Kid, id: number) => (rec.gifts || []).find((g) => g.task === id);

/** Pontos do filho atual voltam para a lista de filhos (o app guarda o filho atual espalhado na raiz). */
export function syncKid(S: AppState): void {
  if (Array.isArray(S.children) && S.children[S.cur]) S.children[S.cur] = pickKid(S);
}

/** Cópia do estado para o «desfazer». */
export function snapshot(S: AppState): string {
  syncKid(S);
  return JSON.stringify(S);
}
/** Estado de volta de uma cópia; null se a cópia estiver estragada. */
export function restoreSnapshot(snap: string): AppState | null {
  try { return normalize(JSON.parse(snap)); } catch { return null; }
}

/** Dinheiro que faltaria atrás dos gastos já anotados se a mudança «change» fosse feita; 0 = pode fazer. */
export function breaksSpent(S: AppState, change: (trial: Kid) => void): number {
  const trial = pickKid(S);
  change(trial);
  const miss = shortOf(trial) - shortOf(S);
  return miss <= 0.005 ? 0 : miss;
}
const blocked = (miss: number): ActionResult & { amount: number } => ({ ...alertk("dep_block"), amount: miss });

/* ---------------- meses ---------------- */

/** Confirmar o pagamento do mês: o dinheiro entra no cofre. «typedReceived» é o texto do campo, se foi editado. */
export function confirmMonth(S: AppState, i: number, typedReceived?: string): ActionResult & { saved?: number } {
  const m0 = Object.assign({}, S.months[i]);
  if (typedReceived !== undefined) {
    if (typedReceived.trim() === "") delete m0.received;
    else m0.received = Math.max(0, parseFloat(typedReceived) || 0);
  }
  if (!((m0.received ?? S.mesada) > 0)) return toast("need_value");
  /* auto = veio da sugestão dos Ajustes; ao desfazer, volta a seguir a sugestão */
  m0.auto = { received: m0.received == null, saved: m0.saved == null };
  S.months[i] = Object.assign(m0, { done: true });
  freezeDone(S);
  return { ...toast("toast_deposit"), saved: calc(S as CalcInput).rows[i].saved };
}

export function unconfirmMonth(S: AppState, i: number): ActionResult {
  const m = Object.assign({}, S.months[i], { done: false });
  Object.keys(m.auto || {}).forEach((k) => { if ((m.auto as Record<string, boolean>)[k]) delete (m as unknown as Record<string, unknown>)[k]; });
  delete m.auto;
  const miss = breaksSpent(S, (x) => { x.months[i] = { ...m }; freezeDone(x); });
  if (miss) return blocked(miss);
  S.months[i] = m;
  freezeDone(S);
  return toast("toast_unconfirmed");
}

/** Edição de um campo do mês (recebido ou poupado), digitado na tabela. */
export function setMonthField(S: AppState, i: number, field: "received" | "saved", text: string): ActionResult {
  const old = S.months[i] || {};
  if (old.done && text.trim() === "") return none();                 /* mês pago não volta à sugestão */
  if (old.done) {
    const miss = breaksSpent(S, (x) => { x.months[i] = { ...x.months[i], [field]: Math.max(0, parseFloat(text) || 0) }; });
    if (miss) return blocked(miss);
  }
  if (old.auto && field in old.auto) old.auto[field] = false;        /* digitado pelo pai */
  if (text.trim() === "") {                                          /* campo apagado: volta ao valor padrão do plano */
    const m = Object.assign({}, S.months[i]);
    delete m[field];
    S.months[i] = m;
    return none();
  }
  const v = Math.max(0, parseFloat(text) || 0);
  S.months[i] = Object.assign({}, S.months[i], { [field]: v });
  return none();
}

/** Zera as digitações de meses que ainda não foram pagos (mantém as regras guardadas). */
export function resetMonths(S: AppState): ActionResult {
  Object.keys(S.months).forEach((k) => {
    const m = S.months[k];
    if (m.done) return;
    if (m.rule) S.months[k] = { rule: m.rule }; else delete S.months[k];
  });
  return toast("rs_done");
}

/* ---------------- gastos, presentes e tarefas ---------------- */

/** Gasto digitado. «month» vazio = mês atual. */
export function addExpense(S: AppState, e: { month?: number | null; amount: number; cat: string; note: string }): ActionResult {
  const amt = e.amount;
  if (!(amt > 0)) return none();
  const mi = e.month ?? clampMonth(S);
  /* o gasto precisa caber no cofre de hoje e no que havia no mês escolhido: nada pode sumir na conta */
  const st = status(S), have = st.now;
  if (mi > Math.max(0, st.last, Math.min(NM(S) - 1, currentIdx(S)))) return toast("ex_future");
  if (amt > have + 0.005) return toast("bu_over");
  const miss = shortOf({ ...S, expenses: S.expenses.concat({ i: mi, amount: amt } as never) }) - shortOf(S);
  if (miss > 0.005) return toast("ex_month_over");
  S.expenses.push({ id: newId(), i: mi, cat: e.cat, amount: amt, note: e.note.trim(), goal: null });
  return toast("sp_added");
}

export function delExpense(S: AppState, id: number): ActionResult {
  if (!isPai(S) && S.expenses.some((x) => x.id === id && x.goal)) return none();
  S.expenses = S.expenses.filter((x) => x.id !== id);
  return toast("rm_done");
}

/** Presente ou outro recebimento. Se quem anota é o jovem, fica esperando o adulto. */
export function addGift(S: AppState, g: { month: number; amount: number; from: string; vault: boolean }): ActionResult {
  if (!(g.amount > 0)) return none();
  const pend = !isPai(S);
  S.gifts.push({ id: newId(), i: g.month, amount: g.amount, from: g.from.trim(), vault: g.vault, ...(pend ? { pending: true } : {}) });
  return toast(pend ? "gf_wait_toast" : "gf_added");
}

export function approveGift(S: AppState, id: number): ActionResult {
  const g = S.gifts.find((x) => x.id === id);
  if (!isPai(S) || !g || !g.pending) return none();
  delete g.pending;
  return toast("gf_added");
}

export function delGift(S: AppState, id: number): ActionResult {
  if (!isPai(S) && S.gifts.some((g) => g.id === id && !g.pending)) return none();
  const miss = breaksSpent(S, (x) => { x.gifts = x.gifts.filter((g) => g.id !== id); });
  if (miss) return blocked(miss);
  S.gifts = S.gifts.filter((g) => g.id !== id);
  return toast("rm_done");
}

export function addTask(S: AppState, t: { name: string; amount: number }): ActionResult {
  const name = t.name.trim();
  if (!name || !(t.amount > 0)) return none();
  S.tasks.push({ id: newId(), name, amount: t.amount, by: S.role });
  return toast("tk_added");
}

/** Tarefa cumprida: vira um presente que vai para o cofre. */
export function completeTask(S: AppState, id: number, value: number): ActionResult {
  const k = S.tasks.find((x) => x.id === id);
  if (!isPai(S) || !k || !(value > 0) || taskGift(S, id)) return none();
  k.amount = value;
  S.gifts.push({ id: newId(), i: clampMonth(S), amount: value, from: k.name, vault: true, task: id });
  return toast("tk_toast");
}

export function undoTask(S: AppState, id: number): ActionResult {
  if (!isPai(S)) return none();
  const miss = breaksSpent(S, (x) => { x.gifts = x.gifts.filter((g) => g.task !== id); });
  if (miss) return blocked(miss);
  S.gifts = S.gifts.filter((g) => g.task !== id);
  return toast("tk_undone");
}

export function delTask(S: AppState, id: number): ActionResult {
  S.tasks = S.tasks.filter((x) => x.id !== id);
  return toast("rm_done");
}

/* ---------------- sonhos ---------------- */

export function addGoal(S: AppState, g: { name: string; price: number; by: number | null }): ActionResult {
  const name = g.name.trim();
  if (!name || !(g.price > 0)) return none();
  /* com porcentagens, o sonho novo começa em 0 para não mexer no que já foi escolhido */
  const open = S.goals.filter((x) => !boughtGoal(x.id, S)), zero = S.dsplit === "pct" && open.length > 0;
  if (zero) { const w = dreamPcts(S); open.forEach((x, i) => { x.pct = w[i]; }); }
  S.goals.push({ id: newId(), name, price: g.price, by: g.by, ...(zero ? { pct: 0 } : {}), ...(isPai(S) ? {} : { ok: false }) });
  return toast(zero ? "dream_added_zero" : "dream_added");
}

export function editGoal(S: AppState, k: number, e: { name: string; price: number; by: number | null }): ActionResult {
  const g = S.goals[k], name = e.name.trim();
  if (!g || !name || !(e.price > 0)) return none();
  /* gastos que levavam o nome antigo do sonho acompanham o novo */
  (S.expenses || []).forEach((x) => { if (x.goal === g.id && x.note === g.name) x.note = name; });
  /* mudança de preço ou prazo feita pelo jovem volta a esperar o combinado */
  if (!isPai(S) && (e.price !== g.price || e.by !== (g.by ?? null))) g.ok = false;
  Object.assign(g, { name, price: e.price, by: e.by });
  return toast("ge_done");
}

/** Compra de um sonho com o dinheiro do cofre. */
export function buyGoal(S: AppState, id: number, value: number): ActionResult {
  const g = S.goals.find((x) => x.id === id), have = status(S).now;
  if (!isPai(S) || !g || !(value > 0) || boughtGoal(id, S)) return none();
  if (value > have + 0.004) return toast("bu_over");
  /* a mesma conferência do gasto digitado: o dinheiro precisa existir no mês da compra */
  const mi = clampMonth(S);
  const miss = shortOf({ ...S, expenses: S.expenses.concat({ i: mi, amount: value } as never) }) - shortOf(S);
  if (miss > 0.005) return toast("ex_month_over");
  delete g.ok;
  S.expenses.push({ id: newId(), i: mi, cat: "other", amount: value, note: g.name, goal: id });
  return toast("bu_toast");
}

export function approveGoal(S: AppState, k: number): ActionResult {
  const g = S.goals[k];
  if (g && isPai(S)) { delete g.ok; return toast("dr_toast"); }
  return none();
}

export function moveGoalUp(S: AppState, k: number): ActionResult {
  let j = k - 1;
  while (j >= 0 && boughtGoal(S.goals[j].id, S)) j--;
  if (j >= 0) [S.goals[j], S.goals[k]] = [S.goals[k], S.goals[j]];
  return none();
}

export function delGoal(S: AppState, k: number): ActionResult {
  const g = S.goals[k];
  if (g && !isPai(S) && boughtGoal(g.id, S)) return none();
  S.goals.splice(k, 1);
  return toast("rm_done");
}

export function setDreamSplit(S: AppState, v: "one" | "pct"): ActionResult {
  if (v === S.dsplit) return none();
  /* primeira vez, ou sonhos criados depois: começa em partes iguais */
  if (v === "pct") { const open = S.goals.filter((g) => !boughtGoal(g.id, S)), w = dreamPcts(S); open.forEach((g, i) => { g.pct = w[i]; }); }
  S.dsplit = v;
  return none();
}

/** Porcentagens digitadas por sonho: precisam ser inteiras de 0 a 100 e somar 100. */
export function setDreamPcts(S: AppState, entries: { id: string; value: string }[]): ActionResult {
  const v = entries.map((x) => { const n = Number(x.value); return x.value !== "" && Number.isInteger(n) && n >= 0 && n <= 100 ? n : null; });
  const sum = v.reduce<number>((a, x) => a + (x || 0), 0);
  if (v.includes(null) || sum !== 100) return toast("dv_need100");
  entries.forEach((x, i) => { const g = S.goals.find((y) => String(y.id) === x.id); if (g) g.pct = v[i] as number; });
  return toast("dv_saved");
}

/* ---------------- ano ---------------- */

/** O que passa para o novo ano é só o que existe: o cofre de hoje, mais o bônus e os juros do mês em andamento
    e os presentes (menos gastos) já anotados em meses à frente. Previsão não vira dinheiro. */
export function yearClose(S: AppState) {
  const st = status(S), nx = st.last + 1;
  const cur = nx < NM(S) ? Math.max(nx, Math.min(NM(S) - 1, currentIdx(S))) : NM(S) - 1;
  const later = st.c.rows.filter((r) => r.i > cur).reduce((a, r) => a + r.giftV - r.expV, 0);
  const pend = st.pending ? st.pending.bonus + st.pending.interest : 0;
  const sum = (k: "saved" | "bonus" | "interest") => st.c.rows.filter((r) => r.i <= st.last).reduce((a, r) => a + r[k], 0);
  return {
    final: Math.max(0, st.now + pend + later), saved: sum("saved"), bonus: sum("bonus"), interest: sum("interest"),
    withdrawn: calc({ ...S, realOnly: true } as CalcInput).tot.withdrawn,
  };
}

/** Fecha o ano e começa outro. A tela confirma com o adulto antes (mostrando yearClose e quantos meses não foram confirmados). */
export function startNewYear(S: AppState): ActionResult {
  const c = yearClose(S);
  S.years.push({
    start: S.start, span: NM(S), final: c.final, saved: c.saved, bonus: c.bonus, interest: c.interest, withdrawn: c.withdrawn,
    dreams: S.goals.filter((g) => boughtGoal(g.id, S)).map((g) => g.name),
  });
  S.goals = S.goals.filter((g) => !boughtGoal(g.id, S)).map((g) => ({ ...g, by: null }));
  S.initial = Math.round(c.final * 100) / 100;
  const [y, m] = S.start.split("-").map(Number), d = new Date(y, m - 1 + NM(S), 1);
  S.start = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
  S.tasks = (S.tasks || []).filter((k) => !taskGift(S, k.id));
  S.months = {}; S.withdrawals = []; S.expenses = [];
  S.gifts = (S.gifts || []).filter((g) => g.pending).map((g) => ({ ...g, i: 0 }));
  return toast("ny_done");
}

/* ---------------- filhos ---------------- */

export const KID_COLORS = ["#E8735A", "#7B5CD6", "#2E8BC0", "#D99A00", "#3E9B6B", "#C2477B"];

/** App novo: nenhum filho cadastrado (o registro atual é só um espaço vazio). */
export const noKid = (S: AppState): boolean => !S.filha;

/** Troca o filho atual. Só o adulto troca. */
export function switchKid(S: AppState, i: number): ActionResult {
  if (i === S.cur || !S.children[i]) return none();
  if (!isPai(S)) return none();
  syncKid(S);
  S.cur = i;
  Object.assign(S, structuredClone(S.children[i]));
  return none();
}

export function addKid(S: AppState, name: string, sex: string): ActionResult {
  syncKid(S);
  const k = pickKid(makeDefaults());
  Object.assign(k, { kidId: "k" + newId(), filha: name, start: todayYM(), cFilha: KID_COLORS[S.children.length % KID_COLORS.length], btnFilha: "", sex: sex === "m" ? "m" : "f" });
  if (noKid(S)) {
    k.cFilha = S.cFilha;
    S.children = [k]; S.cur = 0;
    Object.assign(S, structuredClone(k));
  } else {
    S.children.push(k);
    switchKid(S, S.children.length - 1);
  }
  return toast("kid_added");
}

/** Cadastro pelo formulário: nome repetido não entra. */
export function addKidChecked(S: AppState, rawName: string, sex: string): ActionResult {
  const name = rawName.trim();
  if (!name) return none();
  if (S.children.some((c, i) => (i === S.cur ? S.filha : c.filha).toLowerCase() === name.toLowerCase())) return toast("kid_dup");
  return addKid(S, name, sex);
}

/** Renomear o filho atual. */
export function renameKid(S: AppState, rawName: string, sex: string): ActionResult {
  const name = rawName.trim();
  if (!name) return none();
  if (S.children.some((c, i) => i !== S.cur && c.filha.toLowerCase() === name.toLowerCase())) return toast("kid_dup");
  S.filha = name; S.sex = sex === "m" ? "m" : "f";
  return toast("set_saved");
}

export function removeCurKid(S: AppState): ActionResult {
  syncKid(S);
  S.children.splice(S.cur, 1);
  if (!S.children.length) S.children = [Object.assign(pickKid(makeDefaults()), { kidId: "k" + newId(), start: todayYM(), cFilha: S.cFilha })];
  S.cur = Math.min(S.cur, S.children.length - 1);
  Object.assign(S, structuredClone(S.children[S.cur]));
  return toast("kid_removed");
}

/** Copia as regras do filho atual (Coins, bônus, juros) para os outros filhos. */
export function syncPlanToKids(S: AppState): ActionResult {
  if (S.children.length <= 1) return none();
  syncKid(S);
  const K = ["mesada", "save", "bonusPct", "bonusCap", "bonusGifts", "base", "tae"] as const;
  S.children = S.children.map((c, i) => {
    if (i === S.cur) return c;
    freezeDone(c);
    K.forEach((k) => { (c as unknown as Record<string, unknown>)[k] = S[k]; });
    return c;
  });
  S.children.forEach((c, i) => { if (i !== S.cur) { const cap = c.mesada; if (c.save > cap) c.save = cap; } });
  return toast("kid_synced");
}

/* ---------------- Ajustes do plano ---------------- */

/** Texto dos campos do formulário de Ajustes, como a tela os entrega. */
export interface SettingsForm {
  mesada: string; save: string; bonusPct: string; bonusCap: string; bonusGifts: string; base: string;
  tae: string; initial: string; start: string; span: string;
}

export type SettingsPlan =
  | { ok: false; result: ActionResult; lostMonths?: number[] }
  | { ok: true; askMonths: number[]; apply: (alsoPaid: boolean) => ActionResult & { goHome: boolean } };

/** Primeira fase: confere o formulário. Se mudou bônus ou juros com um mês já pago e com o bônus ainda por entrar,
    «askMonths» traz esse mês: a tela pergunta se a regra nova vale também para ele e chama apply(sim ou não).
    Cancelar a pergunta = não chamar apply (nada é salvo). */
export function planSettings(S: AppState, vals: SettingsForm): SettingsPlan {
  const num = (id: keyof SettingsForm): number => Math.max(0, parseFloat(vals[id].replace(",", ".")) || 0);
  const next = { bonusPct: Math.min(100, num("bonusPct")), bonusCap: num("bonusCap"), bonusGifts: vals.bonusGifts !== "no", base: vals.base, tae: num("tae") };
  const changed = RULE_KEYS.filter((k) => (next as Record<string, unknown>)[k] !== S[k]);
  /* só o mês pago cujo bônus ainda não entrou no cofre pode receber a regra nova; bônus já pago não muda */
  const om = openMonth(S, calc(S as CalcInput)), paid = om >= 0 ? [om] : [];
  /* início e duração: cada registro continua no seu mês do calendário; nenhum pode ficar de fora */
  const newStart = vals.start || todayYM(), newSpan = spanOf({ span: parseInt(vals.span, 10) || 12 });
  const ym = (x: string) => { const [y, m] = x.split("-").map(Number); return y * 12 + m - 1; };
  const shift = ym(newStart) - ym(S.start);
  const used = Object.keys(S.months).filter((k) => S.months[k] && S.months[k].done).map(Number)
    .concat((S.expenses || []).map((e) => e.i), (S.gifts || []).map((x) => x.i));
  const lost = [...new Set(used.filter((i) => i >= 0 && i < NM(S) && (i - shift < 0 || i - shift >= newSpan)))].sort((a, b) => a - b);
  if (lost.length) return { ok: false, result: alertk("per_block"), lostMonths: lost };
  if (breaksSpent(S, (x) => { x.initial = num("initial"); })) return { ok: false, result: alertk("dep_block") };

  const apply = (alsoPaid: boolean): ActionResult & { goHome: boolean } => {
    const out = none();
    const firstPlan = starting(S) && !(S.mesada > 0);
    freezeDone(S);
    if (shift) {
      S.months = Object.fromEntries(Object.entries(S.months).map(([k, v]) => [+k - shift, v]));
      (S.expenses || []).forEach((e) => { e.i -= shift; });
      (S.gifts || []).forEach((x) => { x.i -= shift; });
      S.goals.forEach((x) => { if (x.by != null) { x.by -= shift; if (x.by < 0 || x.by >= newSpan) x.by = null; } });
    }
    S.mesada = num("mesada"); S.save = num("save"); S.bonusPct = num("bonusPct");
    if (S.bonusPct > 100) { S.bonusPct = 100; out.toasts.push("bpct_cap"); }
    S.bonusCap = num("bonusCap");
    if (S.save > S.mesada) { S.save = S.mesada; out.toasts.push("save_cap"); }
    S.bonusGifts = vals.bonusGifts !== "no"; S.base = vals.base as Kid["base"]; S.tae = num("tae"); S.initial = num("initial");
    S.start = newStart; S.span = newSpan;
    if (!out.toasts.length) out.toasts.push("set_saved");
    if (alsoPaid) paid.forEach((k) => { const m = S.months[k - shift]; if (m) m.rule = ruleOf(S); });
    return { ...out, goHome: firstPlan && S.mesada > 0 };
  };
  return { ok: true, askMonths: changed.length && paid.length ? paid : [], apply };
}

/** Família nova: até o primeiro pagamento confirmado, a tela inicial mostra o que falta fazer. */
export const starting = (S: Kid): boolean => !(S.years || []).length && !Object.values(S.months).some((m) => m && m.done);

/** O que o app web faz sozinho a cada redesenho e que muda os dados: sem filho cadastrado o papel volta a ser o do
    adulto, e as conquistas novas são registradas. Devolve as conquistas novas (para avisar a criança). */
export function afterRender(S: AppState): string[] {
  if (noKid(S)) S.role = "pai";
  return noKid(S) ? [] : checkBadges(S);
}
