/* Tipos da lógica do SuperPiggy. Espelham os dados do app web (chave «mesada-ml-v1»). */

export type Base = "acc" | "month";

export interface Rule {
  bonusPct: number;
  bonusCap: number;
  base: Base;
  bonusGifts: boolean;
  tae: number;
}

export interface MonthRec {
  done?: boolean;
  received?: number;
  saved?: number;
  rule?: Rule;
  /** Marca o que veio da sugestão dos Ajustes (ao desfazer a confirmação, volta a seguir a sugestão). */
  auto?: { received: boolean; saved: boolean };
}

export interface Goal {
  id: number;
  name: string;
  price: number;
  by?: number | null;
  pct?: number;
  /** false = criada ou alterada pelo jovem, esperando o combinado com o adulto. */
  ok?: boolean;
  [extra: string]: unknown;
}

export interface Expense {
  id: number;
  i: number;
  amount: number;
  cat: string;
  note: string;
  goal: number | null;
  [extra: string]: unknown;
}

export interface Gift {
  id: number;
  i: number;
  amount: number;
  from: string;
  note?: string;
  task?: number;
  pending?: boolean;
  vault?: boolean;
  [extra: string]: unknown;
}

export interface Task {
  id: number;
  name: string;
  amount: number;
  by?: string;
  [extra: string]: unknown;
}

export interface Cat {
  id: string;
  name: string;
  [extra: string]: unknown;
}

export interface YearRec {
  start: string;
  span: number;
  dreams: string[];
  final: number;
  saved: number;
  bonus: number;
  interest: number;
  withdrawn: number;
  [extra: string]: unknown;
}

/** Tudo o que pertence a um filho. */
export interface Kid {
  kidId: string;
  filha: string;
  mesada: number;
  save: number;
  bonusPct: number;
  bonusCap: number;
  bonusGifts: boolean;
  base: Base;
  tae: number;
  initial: number;
  sex: "f" | "m";
  start: string;
  span: number;
  months: Record<string, MonthRec>;
  goals: Goal[];
  dsplit: "one" | "pct";
  withdrawals: unknown[];
  expenses: Expense[];
  gifts: Gift[];
  tasks: Task[];
  seen: string[] | null;
  years: YearRec[];
  raise: number;
  cats: Cat[];
  catNames: Record<string, string>;
  btnFilha: string;
  cFilha: string;
}

export type Lang = "pt" | "en" | "es";

/** O estado salvo: o filho atual espalhado na raiz, mais a lista de filhos e as preferências da família. */
export interface AppState extends Kid {
  pai: string;
  btnPai: string;
  children: Kid[];
  cur: number;
  lastBackup: string | null;
  cover: boolean;
  coverSound: boolean;
  coverReduce: boolean;
  role: "pai" | "filha";
  lang: Lang;
  theme: string;
  cPai: string;
}

/** O que `calc` aceita: um filho, com dois ajustes opcionais usados nas previsões. */
export interface CalcInput extends Kid {
  realOnly?: boolean;
  from?: number;
}

export interface ExtraGift {
  i: number;
  amount: number;
  vault?: boolean;
}

export interface Row {
  i: number;
  received: number;
  suggest: number;
  skipped: boolean;
  saved: number;
  savedNet: number;
  spent: number;
  interest: number;
  base: number;
  bonus: number;
  bal: number;
  cum: number;
  dcum: number;
  open: number;
  withdrawn: number;
  expV: number;
  gift: number;
  giftV: number;
  done: boolean;
}

export interface Totals {
  received: number;
  saved: number;
  savedNet: number;
  spent: number;
  interest: number;
  bonus: number;
  withdrawn: number;
  gifts: number;
}

export interface CalcResult {
  rows: Row[];
  tot: Totals;
  final: number;
}

export interface Status {
  c: CalcResult;
  last: number;
  now: number;
  confirmed: number;
  pending: { bonus: number; interest: number } | null;
  spentOut: number;
  lostGain: number;
  bonusSoFar: number;
  interestSoFar: number;
  savedSoFar: number;
  withdrawnSoFar: number;
}

export interface DreamSlot {
  bought: boolean;
  have: number;
  need: number;
  ready: boolean;
  pct?: number;
}
