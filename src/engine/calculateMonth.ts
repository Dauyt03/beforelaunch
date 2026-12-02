import type { BusinessConfig, Decision, EventSpec, MonthResult, MonthState, StartupPlan, LaunchMarketing } from './types';
import { assertMoney, clamp, round1, safeFloor } from './util';
import { validateDecision } from './validate';

export const ENGINE_VERSION = '0.1.0';
export const CAMPAIGN_MONTHS = 6;

/** Стартовый маркетинг влияет только на спрос первого месяца. */
export const LAUNCH_LIFT: Record<LaunchMarketing, number> = { none: -0.1, basic: 0, boost: 0.1 };
export const LAUNCH_SPEND_MULT: Record<LaunchMarketing, number> = { none: 0, basic: 1, boost: 2 };

const NO_EVENT = {
  demandFactor: 1,
  costFactor: 1,
  capacityFactor: 1,
  additionalFixed: 0,
  rentExtraRate: 0,
  revenueExpenseRate: 0,
  reputationDelta: 0,
};

/**
 * Чистая функция расчёта одного месяца. Не мутирует входные данные,
 * не использует время и случайность.
 */
export function calculateMonth(
  config: BusinessConfig,
  state: MonthState,
  decision: Decision,
  event: EventSpec | null,
  startup: StartupPlan,
  cityFactor = 1,
): { nextState: MonthState; result: MonthResult } {
  if (state.status !== 'active') throw new Error('Кампания уже не активна');
  if (event && event.month !== state.month) throw new Error('Событие относится к другому месяцу');
  const err = validateDecision(config, decision);
  if (err) throw new Error(err);

  const loc = config.location[startup.location];
  const eq = config.equipment[startup.equipment];
  const team = config.team[decision.team];
  const mkt = config.marketing[decision.marketing];
  const sup = config.supplier[decision.supplier];
  const ev = event ?? NO_EVENT;

  // Спрос
  const priceFactor = clamp(1 - config.elasticity * (decision.price / config.basePrice - 1), 0.35, 1.8);
  const launchLift = state.month === 1 ? LAUNCH_LIFT[startup.launchMarketing] : 0;
  const marketingFactor = 1 + mkt.lift + launchLift;
  const reputationFactor = 0.75 + state.reputation / 200;
  const potentialDemand =
    config.baseDemand * loc.demandFactor * cityFactor * priceFactor * marketingFactor * reputationFactor * ev.demandFactor;
  const demand = Math.max(0, safeFloor(potentialDemand));

  // Мощность и продажи
  const capacity = Math.max(1, safeFloor(team.capacity * eq.capacityMult * ev.capacityFactor));
  const sold = Math.min(demand, capacity);
  const unmetDemand = demand - sold;

  // Деньги
  const revenue = sold * decision.price;
  const unitCost = Math.round(config.referenceUnitCost * sup.costFactor * ev.costFactor);
  const variableCost = sold * unitCost;
  const fixedBreakdown = {
    rent: loc.rent,
    payroll: team.payroll,
    marketing: mkt.spend,
    utilities: config.utilities,
    other: config.otherFixed,
  };
  const fixedCost = fixedBreakdown.rent + fixedBreakdown.payroll + fixedBreakdown.marketing + fixedBreakdown.utilities + fixedBreakdown.other;
  const eventExpense = Math.round(ev.additionalFixed + ev.rentExtraRate * loc.rent + ev.revenueExpenseRate * revenue);
  const trainingExpense = decision.training ? config.trainingCost : 0;
  const operatingProfit = revenue - variableCost - fixedCost - eventExpense - trainingExpense;
  const additionalCapex = 0; // в P0 оборудование неизменно после запуска
  const cashEnd = state.cash + operatingProfit - additionalCapex;

  const unitMargin = decision.price - unitCost;
  const breakEvenUnits = unitMargin > 0 ? Math.ceil((fixedCost + eventExpense + trainingExpense) / unitMargin) : null;
  const marginPct = revenue > 0 ? round1((operatingProfit / revenue) * 100) : null;
  const burn = Math.max(0, -operatingProfit);
  const runwayMonths = cashEnd <= 0 ? 0 : burn > 0 ? round1(cashEnd / burn) : null;

  // Репутация (применяется со следующего месяца)
  const load = capacity > 0 ? sold / capacity : 0;
  const reputationParts = {
    quality: sup.quality,
    service: load > 0.9 + 1e-9 ? -3 : 0,
    training: decision.training ? 2 : 0,
    event: ev.reputationDelta,
  };
  const reputationAfter = clamp(
    state.reputation + reputationParts.quality + reputationParts.service + reputationParts.training + reputationParts.event,
    0,
    100,
  );

  for (const [k, v] of Object.entries({ revenue, variableCost, fixedCost, eventExpense, operatingProfit, cashEnd, unitCost })) {
    assertMoney(k, v);
  }

  const explanationIds: string[] = [];
  if (event) explanationIds.push(`event:${event.kind}`);
  if (unmetDemand > 0) explanationIds.push('capacity_limited');
  if (unitMargin <= 0) explanationIds.push('negative_unit_margin');
  else if (breakEvenUnits !== null && sold < breakEvenUnits) explanationIds.push('below_breakeven');
  else explanationIds.push('above_breakeven');
  if (reputationParts.service < 0) explanationIds.push('overload');
  if (reputationAfter > state.reputation) explanationIds.push('reputation_up');
  if (reputationAfter < state.reputation) explanationIds.push('reputation_down');
  if (cashEnd < 0) explanationIds.push('cash_shortfall');
  if (launchLift !== 0) explanationIds.push('launch_marketing');

  const status = cashEnd < 0 ? 'cash_shortfall' : state.month >= CAMPAIGN_MONTHS ? 'finished' : 'active';

  const result: MonthResult = {
    month: state.month,
    eventId: event ? event.id : null,
    decision: { ...decision },
    cashStart: state.cash,
    cashEnd,
    demand,
    capacity,
    sold,
    unmetDemand,
    price: decision.price,
    revenue,
    variableCost,
    fixedCost,
    fixedBreakdown,
    eventExpense,
    trainingExpense,
    additionalCapex,
    operatingProfit,
    unitCost,
    breakEvenUnits,
    runwayMonths,
    marginPct,
    load,
    reputationBefore: state.reputation,
    reputationAfter,
    reputationParts,
    factors: {
      location: loc.demandFactor,
      city: cityFactor,
      price: priceFactor,
      marketing: marketingFactor,
      reputation: reputationFactor,
      event: ev.demandFactor,
    },
    explanationIds,
    engineVersion: ENGINE_VERSION,
  };

  const nextState: MonthState = {
    month: state.month + 1,
    cash: cashEnd,
    reputation: reputationAfter,
    deposit: state.deposit,
    status,
  };

  return { nextState, result };
}

/** Прогноз без раскрытия события: базовый расчёт и диапазон по возможным событиям. */
export function forecastMonth(
  config: BusinessConfig,
  state: MonthState,
  decision: Decision,
  startup: StartupPlan,
  knownEvent: EventSpec | null,
) {
  const s = { ...state, status: 'active' as const };
  const base = calculateMonth(config, s, decision, knownEvent && knownEvent.month === state.month ? knownEvent : null, startup).result;
  if (knownEvent) return { base, low: base, high: base, eventKnown: true };
  const lowEv = { ...NO_EVENT, demandFactor: 0.7 } as EventSpec;
  const highEv = { ...NO_EVENT, demandFactor: 1.25 } as EventSpec;
  const low = calculateMonth(config, s, decision, { ...lowEv, month: state.month }, startup).result;
  const high = calculateMonth(config, s, decision, { ...highEv, month: state.month }, startup).result;
  return { base, low, high, eventKnown: false };
}
