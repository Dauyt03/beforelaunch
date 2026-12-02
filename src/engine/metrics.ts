import type { Branch, Campaign, Decision, MonthResult } from './types';

export interface BranchSummary {
  months: number;
  totalRevenue: number;
  totalVariable: number;
  totalFixed: number;
  totalEvent: number;
  totalTraining: number;
  totalProfit: number;
  startCash: number;
  endCash: number;
  minCash: number;
  lossMonths: number;
  served: number;
  unmet: number;
  worstMonth: MonthResult | null;
  bestMonth: MonthResult | null;
  crisisMonths: number;
}

export function summarize(campaign: Campaign, branch: Branch, upToMonth?: number): BranchSummary {
  const h = upToMonth !== undefined ? branch.history.filter((r) => r.month <= upToMonth) : branch.history;
  const sum = (f: (r: MonthResult) => number) => h.reduce((a, r) => a + f(r), 0);
  const negativeEvents = new Set(campaign.schedule.filter((e) => !e.positive).map((e) => e.id));
  let worst: MonthResult | null = null;
  let best: MonthResult | null = null;
  for (const r of h) {
    if (!worst || r.operatingProfit < worst.operatingProfit) worst = r;
    if (!best || r.operatingProfit > best.operatingProfit) best = r;
  }
  const startCash = campaign.initialCash;
  return {
    months: h.length,
    totalRevenue: sum((r) => r.revenue),
    totalVariable: sum((r) => r.variableCost),
    totalFixed: sum((r) => r.fixedCost),
    totalEvent: sum((r) => r.eventExpense),
    totalTraining: sum((r) => r.trainingExpense),
    totalProfit: sum((r) => r.operatingProfit),
    startCash,
    endCash: h.length ? h[h.length - 1].cashEnd : startCash,
    minCash: Math.min(startCash, ...h.map((r) => r.cashEnd)),
    lossMonths: h.filter((r) => r.operatingProfit < 0).length,
    served: sum((r) => r.sold),
    unmet: sum((r) => r.unmetDemand),
    worstMonth: worst,
    bestMonth: best,
    crisisMonths: h.filter((r) => r.eventId && negativeEvents.has(r.eventId)).length,
  };
}

/** Серия остатка денег: точка 0 — после запуска, далее — конец каждого рассчитанного месяца. */
export function cashSeries(campaign: Campaign, branch: Branch): { month: number; cash: number }[] {
  return [{ month: 0, cash: campaign.initialCash }, ...branch.history.map((r) => ({ month: r.month, cash: r.cashEnd }))];
}

const DECISION_LABELS: Record<keyof Decision, string> = {
  price: 'Цена',
  team: 'Команда',
  marketing: 'Маркетинг',
  supplier: 'Поставщик',
  training: 'Обучение',
};

export function decisionDiff(a: Decision, b: Decision): { key: keyof Decision; label: string; a: unknown; b: unknown }[] {
  return (Object.keys(DECISION_LABELS) as (keyof Decision)[])
    .filter((k) => a[k] !== b[k])
    .map((k) => ({ key: k, label: DECISION_LABELS[k], a: a[k], b: b[k] }));
}

export function compareBranches(campaign: Campaign, a: Branch, b: Branch) {
  const common = Math.min(a.history.length, b.history.length);
  const partial = a.history.length !== b.history.length;
  return {
    common,
    partial,
    a: summarize(campaign, a, common),
    b: summarize(campaign, b, common),
    aFull: summarize(campaign, a),
    bFull: summarize(campaign, b),
    diffs: Array.from({ length: common }, (_, i) => ({
      month: i + 1,
      changes: decisionDiff(a.history[i].decision, b.history[i].decision),
    })).filter((d) => d.changes.length > 0),
  };
}
