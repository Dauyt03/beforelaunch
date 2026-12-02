import { COFFEE } from '../data/businesses';
import { advanceDays, createBranch, getBranch, needsChoice, setChoice } from '../engine/branch';
import { createCampaign, defaultDecision, defaultStartup } from '../engine/createCampaign';
import type { BusinessConfig, Campaign, Decision } from '../engine/types';
import { uid } from '../engine/util';
import { DAYS_IN_MONTH } from '../engine/day';

export const PRESET_LABEL = 'Предустановленный учебный пример';

/** Быстрое демо: кофейня в Павлодаре, 5 млн ₸, стандартный запуск. */
export function buildQuickDemo(now?: string): Campaign {
  return createCampaign({
    config: COFFEE,
    cityId: 'pavlodar',
    role: 'ceo',
    mode: 'standard',
    name: 'Кофейня «Утро»',
    startup: defaultStartup(COFFEE),
    id: uid('c'),
    now,
  });
}

/**
 * Прогоняет n дней одинаковыми решениями. На событиях с выбором берёт вариант
 * `choice` (по умолчанию «b» — осторожный ответ без вложений).
 */
export function runDays(c: Campaign, cfg: BusinessConfig, branchId: string, decision: Decision, n: number, choice = 'b'): Campaign {
  let cur = c;
  let left = n;
  while (left > 0) {
    const b = getBranch(cur, branchId);
    if (b.state.status !== 'active') break;
    if (needsChoice(cur, b)) cur = setChoice(cur, branchId, choice);
    const r = advanceDays(cur, cfg, branchId, decision, left);
    cur = r.campaign;
    left -= r.count;
    if (r.stop === 'status' || (r.count === 0 && r.stop !== 'decision')) break;
  }
  return cur;
}

/**
 * «Демо с готовой развилкой»: контрольная кампания, рассчитанная настоящим движком.
 * Исходная ветка: месяцы 1–2 стандартно. Альтернатива 1: ответвление до дня 31 (начало
 * месяца 2, падение спроса) с маленькой командой.
 */
export function buildDemoFork(now = new Date().toISOString()): Campaign {
  let c = createCampaign({
    config: COFFEE,
    cityId: 'pavlodar',
    role: 'ceo',
    mode: 'standard',
    name: 'Кофейня «Утро» (развилка)',
    startup: defaultStartup(COFFEE),
    presetLabel: PRESET_LABEL,
    id: uid('c'),
    now,
  });
  const d = defaultDecision(COFFEE);
  c = runDays(c, COFFEE, 'b_main', d, DAYS_IN_MONTH * 2);
  const fork = createBranch(c, 'b_main', DAYS_IN_MONTH + 1, now);
  c = runDays(fork.campaign, COFFEE, fork.branchId, { ...d, team: 'small' }, DAYS_IN_MONTH);
  return c;
}
