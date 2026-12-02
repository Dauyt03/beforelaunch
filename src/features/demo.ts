import { COFFEE } from '../data/businesses';
import { advanceMonth, createBranch } from '../engine/branch';
import { createCampaign, defaultDecision, defaultStartup } from '../engine/createCampaign';
import type { Campaign } from '../engine/types';
import { uid } from '../engine/util';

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
 * «Демо с готовой развилкой»: контрольная кампания, рассчитанная настоящим движком.
 * Исходная ветка: М1 и М2 стандартно. Альтернатива 1: ответвление до М2 с маленькой командой.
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
  c = advanceMonth(c, COFFEE, 'b_main', d, 1).campaign;
  c = advanceMonth(c, COFFEE, 'b_main', d, 2).campaign;
  const fork = createBranch(c, 'b_main', 2, now);
  c = advanceMonth(fork.campaign, COFFEE, fork.branchId, { ...d, team: 'small' }, 2).campaign;
  return c;
}
