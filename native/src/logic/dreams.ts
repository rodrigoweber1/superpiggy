/* Sonhos: quanto do cofre cabe em cada um. Porte fiel de boughtGoal, to100, dreamPcts e dreamSplit do index.html. */

import type { DreamSlot, Kid } from "./types.ts";

export const boughtGoal = (id: number, rec: Pick<Kid, "expenses">): boolean =>
  (rec.expenses || []).some((e) => e.goal === id);

/** Arredonda pesos para porcentagens inteiras que somam 100. */
export function to100(w: number[]): number[] {
  const sum = w.reduce((a, x) => a + x, 0);
  if (!(sum > 0)) return w.map(() => 0);
  const raw = w.map((x) => x * 100 / sum), out = raw.map((x) => Math.floor(x + 1e-9));
  let left = 100 - out.reduce((a, x) => a + x, 0);
  raw.map((x, i) => [x - out[i], i] as [number, number])
    .sort((a, b) => b[0] - a[0] || a[1] - b[1])
    .forEach(([, i]) => { if (left > 0) { out[i]++; left--; } });
  return out;
}

/** Porcentagem de cada sonho ainda não comprado, na ordem da lista. Antes de a criança escolher,
    ou se todos estiverem com 0, vale em partes iguais. */
export function dreamPcts(rec: Kid): number[] {
  const open = rec.goals.filter((g) => !boughtGoal(g.id, rec));
  const unset = rec.dsplit !== "pct" && open.some((g) => g.pct === undefined);
  const w = open.map((g) => (unset ? 1 : (g.pct || 0)));
  return to100(w.some((x) => x > 0) ? w : w.map(() => 1));
}

/** O dinheiro do cofre é um só. «one»: vai primeiro para o sonho de cima e o que sobra para o seguinte.
    «pct»: é dividido pelas porcentagens; o que passaria do preço de um sonho vai para os outros.
    have = quanto já cabe neste sonho; need = quanto o cofre precisa ter para completar este sonho. */
export function dreamSplit(now: number, mode: "one" | "pct" | undefined, pcts: number[] | undefined, rec: Kid): DreamSlot[] {
  mode = mode || rec.dsplit;
  if (mode !== "pct") {
    let used = 0;
    return rec.goals.map((g) => {
      if (boughtGoal(g.id, rec)) return { bought: true, have: g.price, need: 0, ready: true };
      const before = used; used += g.price;
      const have = Math.max(0, Math.min(g.price, now - before));
      return { bought: false, have, need: used, ready: have >= g.price - 0.004 };
    });
  }
  const ws = pcts || dreamPcts(rec);
  let k = 0;
  const list = rec.goals.map((g) => (boughtGoal(g.id, rec) ? null : { price: g.price, w: ws[k++] }));
  const on = list.filter((x): x is { price: number; w: number } => !!x && x.w > 0).sort((a, b) => a.price / a.w - b.price / b.w);
  /* nível comum: cada sonho tem min(preço, porcentagem × nível) */
  let rest = Math.max(0, now), W = on.reduce((a, x) => a + x.w, 0), level = 0, full = 0;
  for (; full < on.length; full++) {
    const x = on[full], top = x.price / x.w, cost = (top - level) * W;
    if (rest < cost - 1e-9) { level += rest / W; break; }
    rest -= cost; level = top; W -= x.w;
  }
  if (full === on.length) level = Infinity;
  return list.map((x, i): DreamSlot => {
    if (!x) return { bought: true, have: rec.goals[i].price, need: 0, ready: true };
    if (!x.w) return { bought: false, have: 0, need: Infinity, ready: false, pct: 0 };
    const have = Math.min(x.price, x.w * level), top = x.price / x.w;
    return {
      bought: false, have, need: on.reduce((a, o) => a + Math.min(o.price, o.w * top), 0),
      ready: have >= x.price - 0.004, pct: x.w,
    };
  });
}
