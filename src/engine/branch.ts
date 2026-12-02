import type { Branch, BusinessConfig, Campaign, Decision } from './types';
import { aggregateMonth, calculateDay, dayEvent, DAYS_IN_MONTH, dayOfMonth, monthOf } from './day';
import { CITIES } from '../data/businesses';

export const MAX_BRANCHES = 5;

export const getBranch = (c: Campaign, branchId: string) => {
  const b = c.branches.find((x) => x.id === branchId);
  if (!b) throw new Error('Ветка не найдена');
  return b;
};

export const activeBranch = (c: Campaign) => getBranch(c, c.activeBranchId);

const replaceBranch = (c: Campaign, b: Branch): Campaign => ({ ...c, branches: c.branches.map((x) => (x.id === b.id ? b : x)) });

/** Требует ли сегодняшний день выбора ответа на событие. */
export function needsChoice(c: Campaign, b: Branch) {
  if (b.state.status !== 'active') return false;
  return !!dayEvent(c, b.state.day).options && !b.pendingChoice;
}

/**
 * Завершает один день. expectedDay защищает от двойного клика:
 * если день уже рассчитан, кампания возвращается без изменений.
 */
export function advanceDay(
  campaign: Campaign,
  config: BusinessConfig,
  branchId: string,
  decision: Decision,
  expectedDay: number,
): { campaign: Campaign; advanced: boolean } {
  const branch = getBranch(campaign, branchId);
  if (branch.state.status !== 'active' || branch.state.day !== expectedDay) return { campaign, advanced: false };
  const { nextState, result } = calculateDay(config, campaign, branch.state, decision, branch.pendingChoice, CITIES[campaign.cityId].factor);
  const days = [...branch.days, result];
  let history = branch.history;
  if (result.dayOfMonth === DAYS_IN_MONTH) {
    history = [...history, aggregateMonth(campaign, days.filter((d) => d.month === result.month))];
  }
  const updated: Branch = {
    ...branch,
    snapshots: [...branch.snapshots, { ...branch.state, effects: branch.state.effects.map((e) => ({ ...e })) }],
    days,
    history,
    state: nextState,
    pendingDecision: { ...decision, training: false },
    pendingChoice: null,
  };
  return { campaign: replaceBranch(campaign, updated), advanced: true };
}

export type StopReason = 'limit' | 'decision' | 'month_end' | 'status';

/** Несколько дней подряд с теми же решениями. Останавливается на событии с выбором, конце месяца или дефиците. */
export function advanceDays(campaign: Campaign, config: BusinessConfig, branchId: string, decision: Decision, maxDays: number) {
  let c = campaign;
  let count = 0;
  let stop: StopReason = 'limit';
  let d = { ...decision };
  while (count < maxDays) {
    const b = getBranch(c, branchId);
    if (b.state.status !== 'active') {
      stop = 'status';
      break;
    }
    if (needsChoice(c, b)) {
      stop = 'decision';
      break;
    }
    const r = advanceDay(c, config, branchId, d, b.state.day);
    if (!r.advanced) break;
    c = r.campaign;
    count++;
    d = { ...d, training: false };
    const nb = getBranch(c, branchId);
    if (nb.state.status !== 'active') {
      stop = 'status';
      break;
    }
    if (dayOfMonth(nb.state.day - 1) === DAYS_IN_MONTH) {
      stop = 'month_end';
      break;
    }
  }
  return { campaign: c, count, stop };
}

export function setChoice(campaign: Campaign, branchId: string, optionId: string | null): Campaign {
  const b = getBranch(campaign, branchId);
  return replaceBranch(campaign, { ...b, pendingChoice: optionId });
}

/** Создаёт альтернативную ветку из снимка ДО расчёта дня `day`. */
export function createBranch(campaign: Campaign, sourceBranchId: string, day: number, now = new Date().toISOString()) {
  const source = getBranch(campaign, sourceBranchId);
  if (campaign.branches.length >= MAX_BRANCHES) throw new Error(`Максимум ${MAX_BRANCHES} веток. Удалите неактивную ветку.`);
  if (!Number.isInteger(day) || day < 1 || day > source.days.length) throw new Error('Можно ответвиться только от уже рассчитанного дня');
  const counter = campaign.branchCounter + 1;
  const id = `b_alt${counter}`;
  const snapshot = source.snapshots[day - 1];
  const completedMonths = Math.floor((day - 1) / DAYS_IN_MONTH);
  const branch: Branch = {
    id,
    parentId: source.id,
    forkDay: day,
    name: `Альтернатива ${counter}`,
    snapshots: source.snapshots.slice(0, day - 1).map((s) => ({ ...s, effects: s.effects.map((e) => ({ ...e })) })),
    days: source.days.slice(0, day - 1).map((d) => ({ ...d, decision: { ...d.decision } })),
    history: source.history.slice(0, completedMonths).map((h) => ({ ...h, decision: { ...h.decision } })),
    state: { ...snapshot, status: 'active', effects: snapshot.effects.map((e) => ({ ...e })) },
    pendingDecision: { ...source.days[day - 1].decision },
    pendingChoice: null,
    createdAt: now,
  };
  return {
    campaign: { ...campaign, branches: [...campaign.branches, branch], activeBranchId: id, branchCounter: counter },
    branchId: id,
  };
}

export function deleteBranch(campaign: Campaign, branchId: string): Campaign {
  if (branchId === campaign.activeBranchId) throw new Error('Нельзя удалить активную ветку');
  if (campaign.branches.length <= 1) throw new Error('Нельзя удалить единственную ветку');
  getBranch(campaign, branchId);
  return { ...campaign, branches: campaign.branches.filter((b) => b.id !== branchId) };
}

export function setActiveBranch(campaign: Campaign, branchId: string): Campaign {
  getBranch(campaign, branchId);
  return { ...campaign, activeBranchId: branchId };
}

export function updatePending(campaign: Campaign, branchId: string, decision: Decision): Campaign {
  return {
    ...campaign,
    branches: campaign.branches.map((b) => (b.id === branchId ? { ...b, pendingDecision: { ...decision } } : b)),
  };
}

/** Досрочное завершение: ветка помечается завершённой, отчёт частичный. */
export function finishEarly(campaign: Campaign, branchId: string): Campaign {
  return {
    ...campaign,
    branches: campaign.branches.map((b) =>
      b.id === branchId && b.state.status === 'active' ? { ...b, state: { ...b.state, status: 'finished' as const } } : b,
    ),
  };
}

export const currentMonth = (b: Branch) => monthOf(Math.min(b.state.day, 180));
