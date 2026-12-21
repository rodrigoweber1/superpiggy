/* O cofre agora, o mês em andamento e as previsões «daqui para a frente».
   Portes fiéis de openMonth, vaultNow, status, ahead, reachAt e shortOf do index.html.
   No app web essas funções liam o estado global S; aqui recebem o registro do filho. */

import { calc, spanOf } from "./calc.ts";
import { idxOf } from "./clock.ts";
import type { CalcInput, CalcResult, Kid, Row, Status } from "./types.ts";

export const currentIdx = (rec: Pick<Kid, "start">): number => idxOf(rec.start);

/** Mês em andamento (bônus e juros ainda por entrar): só o último confirmado, se o calendário não virou.
    Um mês termina quando o calendário vira, quando um mês seguinte é confirmado ou quando o plano todo está confirmado. */
export function openMonth(rec: Kid, cc: CalcResult): number {
  let last = -1;
  cc.rows.forEach((r) => { if (r.done) last = r.i; });
  return last >= 0 && last >= idxOf(rec.start) && !cc.rows.every((r) => r.done) ? last : -1;
}

/** Cofre agora = saldo dos meses confirmados + presentes que já chegaram − gastos já anotados (até o mês atual). */
export function vaultNow(rec: Kid, cc: CalcResult): number {
  let last = -1;
  cc.rows.forEach((r) => { if (r.done) last = r.i; });
  const nx = last + 1;
  const N = spanOf(rec);
  let now = nx < N ? (nx > 0 ? cc.rows[nx - 1].bal : rec.initial) : cc.rows[last].bal;
  /* bônus e juros do mês só entram quando o mês acaba */
  const om = openMonth(rec, cc);
  if (om >= 0) now -= cc.rows[om].interest + cc.rows[om].bonus;
  now = Math.max(0, now);
  if (nx < N) {
    const cur = Math.max(nx, Math.min(N - 1, idxOf(rec.start)));
    for (let k = nx; k <= cur; k++) now += cc.rows[k].giftV - cc.rows[k].expV;
    now = Math.max(0, now);
  }
  return now;
}

export function status(rec: Kid): Status {
  const c = calc(rec as CalcInput);
  let last = -1;
  c.rows.forEach((r) => { if (r.done) last = r.i; });
  const nx = last + 1;
  const now = vaultNow(rec, c), noExp = vaultNow(rec, calc({ ...rec, expenses: [] } as CalcInput));
  const curK = Math.max(nx, Math.min(spanOf(rec) - 1, currentIdx(rec)));
  const spentOut = c.rows.filter((r) => r.i <= curK).reduce((a, r) => a + r.withdrawn, 0);
  const lostGain = Math.max(0, noExp - now - spentOut);
  const om = openMonth(rec, c), credited = c.rows.filter((r) => r.i <= last && r.i !== om);
  const open: Row | null = om >= 0 ? c.rows[om] : null;
  return {
    c, last, now, confirmed: now + spentOut,
    pending: open ? { bonus: open.bonus, interest: open.interest } : null,
    spentOut, lostGain,
    bonusSoFar: credited.reduce((a, r) => a + r.bonus, 0),
    interestSoFar: credited.reduce((a, r) => a + r.interest, 0),
    savedSoFar: c.rows.filter((r) => r.done).reduce((a, r) => a + r.savedNet, 0),
    withdrawnSoFar: c.rows.filter((r) => r.i <= nx).reduce((a, r) => a + r.withdrawn, 0),
  };
}

/** Previsão «daqui para a frente»: mês que já passou sem confirmação não conta como recebido. */
export const nextIdx = (rec: Kid, last: number): number => Math.max(0, currentIdx(rec), last + 1);
export const ahead = (rec: Kid, last: number): CalcResult => calc({ ...rec, from: nextIdx(rec, last) } as CalcInput);

/** Mês em que o cofre chega a «need». Se nenhum mês à frente serve mas o saldo final do plano cobre
    (plano no fim, bônus do último mês ainda por entrar), vale o último mês. */
export const reachAt = (fc: CalcResult, first: number, need: number): Row | undefined =>
  fc.rows.find((r) => r.i >= first && r.bal >= need - 0.004)
  || (fc.final >= need - 0.004 ? fc.rows[fc.rows.length - 1] : undefined);

/** Quanto dos gastos anotados fica sem dinheiro de verdade por trás. */
export const shortOf = (rec: Kid): number =>
  calc({ ...rec, realOnly: true } as CalcInput).rows.reduce((a, r) => a + Math.max(0, r.expV - r.withdrawn), 0);
