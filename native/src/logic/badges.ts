/* Conquistas. Porte fiel de badges() do index.html (o texto e o desenho de cada uma ficam para a interface). */

import { boughtGoal } from "./dreams.ts";
import type { Kid } from "./types.ts";
import { status } from "./vault.ts";

export interface Badge {
  id: string;
  ok: boolean;
  g: string;
}

export function badges(rec: Kid): Badge[] {
  const st = status(rec), c = st.c, done = c.rows.filter((r) => r.done), ex = rec.expenses || [];
  let run = 0, best = 0;
  c.rows.forEach((r) => {
    if (r.done && r.received - r.expV > 0.004) { run++; best = Math.max(best, run); } else run = 0;
  });
  const budget = c.rows.some((r) => {
    if (!r.done) return false;
    const l = ex.filter((e) => e.i === r.i).reduce((a, e) => a + e.amount, 0);
    return l > 0 && l <= r.spent + 0.005;
  });
  return [
    { id: "first", ok: done.length >= 1, g: "1" }, { id: "streak", ok: best >= 3, g: "3×" },
    { id: "100", ok: st.now >= 100, g: "100" }, { id: "500", ok: st.now >= 500, g: "500" },
    { id: "dream", ok: rec.goals.some((g) => boughtGoal(g.id, rec)), g: "★" }, { id: "budget", ok: budget, g: "✓" },
    { id: "tracker", ok: ex.length >= 10, g: "10" },
    { id: "patient", ok: done.length >= 6 && (rec.expenses || []).length === 0, g: "6" },
    { id: "year", ok: done.length >= 12, g: "12" },
  ];
}
