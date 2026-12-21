/* Relógio injetável: os cálculos dependem do mês atual, e os testes precisam fixar a data. */

let clock: () => Date = () => new Date();

export const setClock = (fn: () => Date): void => { clock = fn; };
export const resetClock = (): void => { clock = () => new Date(); };
export const nowDate = (): Date => clock();

/** «AAAA-MM» do mês atual. */
export const todayYM = (): string => {
  const d = nowDate();
  return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0");
};

/** Posição do mês atual dentro de um plano que começou em «start» (0 = primeiro mês). */
export function idxOf(start: string): number {
  const [y, m] = start.split("-").map(Number);
  const d = nowDate();
  return (d.getFullYear() - y) * 12 + d.getMonth() - (m - 1);
}
