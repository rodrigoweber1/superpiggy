/* Simuladores e previsões: teto do bônus, projeção em anos e «quanto tempo leva». Portes fiéis do index.html.
   No app web liam o estado global S; aqui recebem o que usam (taxa, filho ou situação do cofre). */

import type { Base, Kid, Status } from "./types.ts";

const monthlyRate = (tae: number): number => Math.pow(1 + tae / 100, 1 / 12) - 1;

export const CAP_MONTH = 10;

/** Teto calibrado para ser atingido no 10º mês por quem guarda «m» por mês, arredondado para baixo em 10 cêntimos. */
export function capFor(tae: number, m: number, pct: number): number {
  const r = monthlyRate(tae);
  let bal = 0, raw = 0;
  for (let n = 1; n <= CAP_MONTH; n++) {
    const interest = (bal + m) * r;
    raw = pct / 100 * (bal + m + interest);
    bal += m + interest + raw;
  }
  return Math.floor(raw * 10 - 1e-6) / 10;
}

/** 1º mês em que o teto passa a limitar o bônus, só com a mesada (sem presentes nem tarefas); null = não em 5 anos. */
export function capMonth(tae: number, m: number, pct: number, cap: number, initial: number, base: Base): number | null {
  const r = monthlyRate(tae);
  let bal = initial;
  for (let n = 1; n <= 60; n++) {
    const interest = (bal + m) * r, raw = pct / 100 * (base === "month" ? m : bal + m + interest);
    if (raw > cap + 1e-9) return n;
    bal += m + interest + raw;
  }
  return null;
}

/** Bônus pago em 12 meses guardando «m» por mês, já com o teto. */
export function capSim(tae: number, m: number, pct: number, cap: number = capFor(tae, m, pct)) {
  const r = monthlyRate(tae);
  let bal = 0, total = 0;
  for (let i = 0; i < 12; i++) {
    const interest = (bal + m) * r, bonus = Math.min(cap, pct / 100 * (bal + m + interest));
    bal += m + interest + bonus; total += bonus;
  }
  return { cap, total, hit: capMonth(tae, m, pct, cap, 0, "acc") };
}

export interface ProjectionInput {
  years: number;
  raise: number;
  mesada: number;
  save: number;
  bonusPct: number;
  bonusCap: number;
  tae: number;
  initial: number;
  base: "acc" | "month";
}

export interface ProjectionYear {
  allow: number;
  bonus: number;
  saved: number;
  spent: number;
  interest: number;
  bal: number;
}

/** Projeção de 1 a 5 anos de custo para os pais, com reajuste anual. */
export function projectYears(p: ProjectionInput): ProjectionYear[] {
  const r = monthlyRate(p.tae);
  let bal = p.initial;
  const out: ProjectionYear[] = [];
  for (let y = 0; y < p.years; y++) {
    const f = Math.pow(1 + p.raise / 100, y), m = p.mesada * f, sv = Math.min(p.save * f, m), cap = p.bonusCap > 0 ? p.bonusCap * f : Infinity;
    const Y = { allow: 0, bonus: 0, saved: 0, spent: 0, interest: 0, bal: 0 };
    for (let k = 0; k < 12; k++) {
      const interest = (bal + sv) * r, base = p.base === "month" ? sv : bal + interest + sv;
      const bonus = Math.min(cap, p.bonusPct / 100 * base);
      bal += sv + interest + bonus; Y.allow += m; Y.bonus += bonus; Y.saved += sv; Y.spent += m - sv; Y.interest += interest;
    }
    Y.bal = bal; out.push(Y);
  }
  return out;
}

export type TimeTo = { n: number; saved: number; bonus: number; interest: number; bal: number } | { n: number } | null;

/** Quantos meses até juntar «price», guardando a poupança do plano. null = não poupa nada. */
export function timeTo(rec: Kid, price: number, bonusOn: boolean, st: Pick<Status, "now" | "pending">): TimeTo {
  const sv = Math.min(rec.save, rec.mesada);
  if (sv <= 0) return null;
  /* parte do que já está no cofre, mais o bônus e os juros do mês em andamento */
  const pb = st.pending && bonusOn ? st.pending.bonus : 0, pi = st.pending ? st.pending.interest : 0;
  const r = monthlyRate(rec.tae);
  let bal = st.now + pb + pi, saved = 0, bonusT = pb, intT = pi;
  for (let n = 1; n <= 240; n++) {
    const interest = (bal + sv) * r, base = rec.base === "month" ? sv : bal + interest + sv;
    const bonus = bonusOn ? Math.min(rec.bonusCap > 0 ? rec.bonusCap : Infinity, rec.bonusPct / 100 * base) : 0;
    bal += sv + interest + bonus; saved += sv; bonusT += bonus; intT += interest;
    if (bal >= price - 1e-9) return { n, saved, bonus: bonusT, interest: intT, bal };
  }
  return { n: Infinity };
}
