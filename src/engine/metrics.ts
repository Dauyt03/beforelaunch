import type { Branch, Campaign, DayResult, Decision, MonthResult } from './types';

export interface BranchSummary {
  days: number;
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
  lossDays: number;
  served: number;
  unmet: number;
  worstMonth: MonthResult | null;
  bestMonth: MonthResult | null;
  worstDay: DayResult | null;
  crisisMonths: number;
}

/** Сводка ветки по первым upToDay дням (по умолчанию — по всем рассчитанным). */
export function summarize(campaign: Campaign, branch: Branch, upToDay?: number): BranchSummary {
  const d = upToDay !== undefined ? branch.days.filter((x) => x.day <= upToDay) : branch.days;
  const months = branch.history.filter((m) => !upToDay || m.month * 30 <= upToDay);
  const sum = (f: (r: DayResult) => number) => d.reduce((a, r) => a + f(r), 0);
  const negative = new Set(campaign.schedule.filter((e) => !e.positive).map((e) => e.id));
  let worst: MonthResult | null = null;
  let best: MonthResult | null = null;
  for (const m of months) {
    if (!worst || m.operatingProfit < worst.operatingProfit) worst = m;
    if (!best || m.operatingProfit > best.operatingProfit) best = m;
  }
  let worstDay: DayResult | null = null;
  for (const r of d) if (!worstDay || r.operatingProfit < worstDay.operatingProfit) worstDay = r;
  const startCash = campaign.initialCash;
  return {
    days: d.length,
    months: months.length,
    totalRevenue: sum((r) => r.revenue),
    totalVariable: sum((r) => r.variableCost),
    totalFixed: sum((r) => r.fixedCost),
    totalEvent: sum((r) => r.eventExpense),
    totalTraining: sum((r) => r.trainingExpense),
    totalProfit: sum((r) => r.operatingProfit),
    startCash,
    endCash: d.length ? d[d.length - 1].cashEnd : startCash,
    minCash: Math.min(startCash, ...d.map((r) => r.cashEnd)),
    lossMonths: months.filter((m) => m.operatingProfit < 0).length,
    lossDays: d.filter((r) => r.operatingProfit < 0).length,
    served: sum((r) => r.sold),
    unmet: sum((r) => r.unmetDemand),
    worstMonth: worst,
    bestMonth: best,
    worstDay,
    crisisMonths: months.filter((m) => m.eventId && negative.has(m.eventId)).length,
  };
}

/** Остаток денег: точка 0 — после запуска, далее — конец каждого рассчитанного дня. */
export function cashSeries(campaign: Campaign, branch: Branch): { day: number; cash: number }[] {
  return [{ day: 0, cash: campaign.initialCash }, ...branch.days.map((r) => ({ day: r.day, cash: r.cashEnd }))];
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

export interface DiffRange {
  from: number;
  to: number;
  changes: ReturnType<typeof decisionDiff>;
}

/** Различия решений по дням, сжатые в диапазоны одинаковых изменений. */
export function decisionRanges(a: DayResult[], b: DayResult[], common: number): DiffRange[] {
  const out: DiffRange[] = [];
  for (let i = 0; i < common; i++) {
    const changes = decisionDiff(a[i].decision, b[i].decision).filter((c) => c.key !== 'training');
    if (a[i].decision.training !== b[i].decision.training) changes.push(...decisionDiff(a[i].decision, b[i].decision).filter((c) => c.key === 'training'));
    if (!changes.length) continue;
    const key = JSON.stringify(changes);
    const prev = out[out.length - 1];
    if (prev && prev.to === i && JSON.stringify(prev.changes) === key) prev.to = i + 1;
    else out.push({ from: i + 1, to: i + 1, changes });
  }
  return out;
}

export function compareBranches(campaign: Campaign, a: Branch, b: Branch) {
  const common = Math.min(a.days.length, b.days.length);
  const partial = a.days.length !== b.days.length;
  const choiceDiffs = Array.from({ length: common }, (_, i) => i)
    .filter((i) => a.days[i].choice !== b.days[i].choice)
    .map((i) => ({ day: i + 1, title: a.days[i].title, a: a.days[i].choice, b: b.days[i].choice, eventId: a.days[i].dailyEventId }));
  return {
    common,
    partial,
    a: summarize(campaign, a, common),
    b: summarize(campaign, b, common),
    aFull: summarize(campaign, a),
    bFull: summarize(campaign, b),
    diffs: decisionRanges(a.days, b.days, common),
    choiceDiffs,
  };
}
