import type { BusinessConfig, Campaign, Decision } from './types';
import { calculateMonth } from './calculateMonth';
import { eventForMonth } from './eventSchedule';
import { CITIES } from '../data/businesses';

export const MAX_BRANCHES = 5;

export const getBranch = (c: Campaign, branchId: string) => {
  const b = c.branches.find((x) => x.id === branchId);
  if (!b) throw new Error('Ветка не найдена');
  return b;
};

export const activeBranch = (c: Campaign) => getBranch(c, c.activeBranchId);

/**
 * Завершает месяц в ветке. expectedMonth защищает от двойного клика:
 * если месяц уже рассчитан, возвращается исходная кампания без изменений.
 */
export function advanceMonth(
  campaign: Campaign,
  config: BusinessConfig,
  branchId: string,
  decision: Decision,
  expectedMonth: number,
): { campaign: Campaign; advanced: boolean } {
  const branch = getBranch(campaign, branchId);
  if (branch.state.status !== 'active' || branch.state.month !== expectedMonth) {
    return { campaign, advanced: false };
  }
  const event = eventForMonth(campaign.schedule, branch.state.month);
  const { nextState, result } = calculateMonth(
    config,
    branch.state,
    decision,
    event,
    campaign.startup,
    CITIES[campaign.cityId].factor,
  );
  const updated = {
    ...branch,
    snapshots: [...branch.snapshots, { ...branch.state }],
    history: [...branch.history, result],
    state: nextState,
    pendingDecision: { ...decision, training: false },
  };
  return {
    campaign: { ...campaign, branches: campaign.branches.map((b) => (b.id === branchId ? updated : b)) },
    advanced: true,
  };
}

/** Создаёт альтернативную ветку из снимка ДО расчёта месяца `month`. */
export function createBranch(campaign: Campaign, sourceBranchId: string, month: number, now = new Date().toISOString()) {
  const source = getBranch(campaign, sourceBranchId);
  if (campaign.branches.length >= MAX_BRANCHES) throw new Error(`Максимум ${MAX_BRANCHES} веток. Удалите неактивную ветку.`);
  if (!Number.isInteger(month) || month < 1 || month > source.history.length) {
    throw new Error('Можно ответвиться только от уже рассчитанного месяца');
  }
  const counter = campaign.branchCounter + 1;
  const id = `b_alt${counter}`;
  const snapshot = source.snapshots[month - 1];
  const branch = {
    id,
    parentId: source.id,
    forkMonth: month,
    name: `Альтернатива ${counter}`,
    snapshots: source.snapshots.slice(0, month - 1).map((s) => ({ ...s })),
    history: source.history.slice(0, month - 1).map((h) => ({ ...h, decision: { ...h.decision } })),
    state: { ...snapshot, status: 'active' as const },
    pendingDecision: { ...source.history[month - 1].decision },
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
