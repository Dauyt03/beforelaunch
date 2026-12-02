import type { BusinessConfig, Campaign, CityId, Decision, Mode, Role, StartupPlan } from './types';
import { buildSchedule } from './eventSchedule';
import { LAUNCH_SPEND_MULT } from './calculateMonth';
import { validateStartupShape } from './validate';
import { uid } from './util';
import { buildDailyPlan, initialDayState } from './day';

export const MODEL_VERSION = '0.2.0';
export const DATA_VERSION = 'demo-2026-12b (учебные данные, дневная модель)';

export interface StartupCosts {
  equipment: number;
  setup: number;
  deposit: number;
  launchMarketing: number;
  total: number;
  initialCash: number;
  deficit: number;
}

export function startupCosts(cfg: BusinessConfig, plan: StartupPlan): StartupCosts {
  const equipment = cfg.equipment[plan.equipment].cost;
  const setup = cfg.setupCost;
  const deposit = cfg.location[plan.location].deposit;
  const launchMarketing = Math.round(cfg.launchMarketing * LAUNCH_SPEND_MULT[plan.launchMarketing]);
  const total = equipment + setup + deposit + launchMarketing;
  const initialCash = plan.budget - total;
  return { equipment, setup, deposit, launchMarketing, total, initialCash, deficit: Math.max(0, -initialCash) };
}

export function defaultStartup(cfg: BusinessConfig): StartupPlan {
  return { budget: cfg.defaultBudget, location: 'standard', equipment: 'standard', launchMarketing: 'basic' };
}

export function defaultDecision(cfg: BusinessConfig): Decision {
  return { price: cfg.basePrice, team: 'standard', marketing: 'basic', supplier: 'standard', training: false };
}

/** Месячные постоянные расходы при стандартной операционной конфигурации (для оценки резерва). */
export function monthlyFixedEstimate(cfg: BusinessConfig, plan: StartupPlan, d: Decision = defaultDecision(cfg)) {
  return cfg.location[plan.location].rent + cfg.team[d.team].payroll + cfg.marketing[d.marketing].spend + cfg.utilities + cfg.otherFixed;
}

export interface CreateCampaignInput {
  config: BusinessConfig;
  cityId: CityId;
  role: Role;
  mode: Mode;
  name: string;
  startup: StartupPlan;
  firstDecision?: Decision;
  presetLabel?: string;
  caseId?: string;
  id?: string;
  now?: string;
  calm?: boolean;
}

export function sanitizeName(name: string, fallback: string) {
  const n = name.replace(/[\u0000-\u001f]/g, '').trim().slice(0, 60);
  return n || fallback;
}

export function createCampaign(input: CreateCampaignInput): Campaign {
  const { config } = input;
  const shapeErr = validateStartupShape(input.startup);
  if (shapeErr) throw new Error(shapeErr);
  const costs = startupCosts(config, input.startup);
  if (costs.initialCash < 0) {
    throw new Error(`Не хватает ${costs.deficit} ₸ на запуск`);
  }
  const now = input.now ?? new Date().toISOString();
  const branchId = 'b_main';
  const state = initialDayState(costs.initialCash, config.startReputation, costs.deposit);
  const seed = `${input.mode === 'crash' ? 'crash' : 'demo'}-v2`;
  const schedule = buildSchedule(config, input.mode);
  const { plan, streaks } = buildDailyPlan(config.id, input.mode, seed, schedule);
  return {
    id: input.id ?? uid('c'),
    businessId: config.id,
    cityId: input.cityId,
    role: input.role,
    mode: input.mode,
    name: sanitizeName(input.name, config.name),
    seed,
    modelVersion: MODEL_VERSION,
    dataVersion: DATA_VERSION,
    startup: { ...input.startup },
    initialCash: costs.initialCash,
    schedule,
    dailyPlan: plan,
    streaks,
    calm: input.calm || undefined,
    branches: [
      {
        id: branchId,
        parentId: null,
        forkDay: null,
        name: 'Исходная',
        snapshots: [],
        days: [],
        history: [],
        state,
        pendingDecision: { ...(input.firstDecision ?? defaultDecision(config)) },
        pendingChoice: null,
        createdAt: now,
      },
    ],
    activeBranchId: branchId,
    branchCounter: 0,
    createdAt: now,
    presetLabel: input.presetLabel,
    caseId: input.caseId,
  };
}
