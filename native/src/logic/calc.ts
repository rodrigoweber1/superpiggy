/* Cálculo do plano mês a mês. Porte fiel de calc() do index.html (que espelha a planilha Excel). */

import type { CalcInput, CalcResult, ExtraGift, Kid, MonthRec, Row, Rule, Totals } from "./types.ts";

/** Duração do plano em meses: 12, 24, 36, 48 ou 60. */
export const spanOf = (s: { span?: number }): number =>
  Math.min(60, Math.max(12, Math.round((s.span || 12) / 12) * 12));

export const RULE_KEYS = ["bonusPct", "bonusCap", "base", "bonusGifts", "tae"] as const;

export const ruleOf = (s: Kid | CalcInput): Rule =>
  Object.fromEntries(RULE_KEYS.map((k) => [k, s[k]])) as unknown as Rule;

export function calc(s: CalcInput, forceSaved?: number | null, extra?: ExtraGift[]): CalcResult {
  let bal = s.initial, cum = s.initial, dcum = s.initial, gbal = 0;
  const rows: Row[] = [];
  const tot: Totals = { received: 0, saved: 0, savedNet: 0, spent: 0, interest: 0, bonus: 0, withdrawn: 0, gifts: 0 };
  const gf = (s.gifts || []).filter((g) => !g.pending).concat((extra || []) as never[]);
  /* um mês sem confirmação anterior a um mês pago ficou para trás: não houve pagamento, não entra no cofre */
  const N = spanOf(s);
  let lastPaid = -1;
  if (forceSaved == null) for (let i = 0; i < N; i++) if (s.months[i] && s.months[i].done) lastPaid = i;
  for (let i = 0; i < N; i++) {
    const o: MonthRec = (forceSaved == null && s.months[i]) || {};
    const skipped = !o.done && i < lastPaid;
    /* mês pago guarda as regras com que foi pago */
    const unpaid = !o.done && !skipped && (!!s.realOnly || i < (s.from || 0));
    const p: Rule = o.rule || s;
    const r = unpaid ? 0 : Math.pow(1 + p.tae / 100, 1 / 12) - 1;
    const suggest = o.received ?? s.mesada, received = skipped || unpaid ? 0 : suggest;
    const want = forceSaved != null ? forceSaved : (o.saved ?? s.save);
    /* mês confirmado: o pagamento inteiro está no cofre, seja qual for o plano; dele só saem os gastos anotados.
       O «poupado por mês» dos Ajustes vale para as previsões dos meses ainda não pagos */
    const saved = o.done ? Math.max(0, received) : Math.max(0, Math.min(want, received));
    const spent = received - saved;
    /* todo gasto anotado no mês sai do cofre: primeiro do saldo que já estava lá, depois do que entra no mês
       (presentes e, por último, a poupança). Assim juros e bônus já são calculados sobre o que realmente sobrou */
    const over = (s.expenses || []).filter((e) => e.i === i).reduce((a, e) => a + e.amount, 0);
    const gvAll = gf.filter((g) => g.i === i && g.vault !== false).reduce((a, g) => a + g.amount, 0);
    const gx = gf.filter((g) => g.i === i && g.vault === false).reduce((a, g) => a + g.amount, 0);
    const fromBal = Math.min(over, bal), fromGv = Math.min(over - fromBal, gvAll), fromSaved = Math.min(over - fromBal - fromGv, saved);
    const out = fromBal + fromGv + fromSaved;
    const open = bal - fromBal;
    if (bal > 0) gbal *= open / bal;
    bal = open;
    /* juros e bônus são do fim do mês: calculados sobre o que está no cofre depois dos gastos */
    /* presentes e outros recebimentos: os que vão para o cofre rendem juros como a poupança */
    const gv = gvAll - fromGv, savedNet = saved - fromSaved;
    const dep = savedNet + gv;
    const interest = (bal + dep) * r;
    gbal = (gbal + gv) * (1 + r);
    const base0 = p.base === "month" ? Math.max(0, saved + (p.bonusGifts === false ? 0 : gvAll) - over) : bal + dep + interest;
    const base = (p.bonusGifts === false && p.base !== "month") ? Math.max(0, base0 - gbal) : base0;
    const bonus = unpaid ? 0 : Math.min(p.bonusCap > 0 ? p.bonusCap : Infinity, p.bonusPct / 100 * base);
    bal = bal + interest + dep + bonus;
    cum = Math.max(0, cum - fromBal) + dep;
    dcum = Math.max(0, dcum - fromBal) + savedNet;
    rows.push({
      i, received, suggest, skipped, saved, savedNet, spent, interest, base, bonus, bal, cum, dcum, open,
      withdrawn: out, expV: over, gift: gvAll + gx, giftV: gvAll, done: !!(s.months[i] && s.months[i].done),
    });
    tot.gifts += gvAll + gx;
    tot.received += received; tot.saved += saved; tot.savedNet += savedNet; tot.spent += spent;
    tot.interest += interest; tot.bonus += bonus; tot.withdrawn += out;
  }
  return { rows, tot, final: bal };
}
