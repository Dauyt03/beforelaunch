import type {
  ActiveEffect,
  BusinessConfig,
  BusinessId,
  Campaign,
  DailyEventSpec,
  DayResult,
  DayState,
  Decision,
  EventSpec,
  Mode,
  MonthResult,
  Streak,
} from './types';
import { dailyLibrary, findDaily, streakText } from '../data/dailyEvents';
import { assertMoney, clamp, round1, safeFloor } from './util';
import { validateDecision } from './validate';
import { ENGINE_VERSION, LAUNCH_LIFT } from './calculateMonth';
import { eventForMonth } from './eventSchedule';

export const DAYS_IN_MONTH = 30;
export const TOTAL_DAYS = 180;
export const INCIDENT_DAY = 12; // день месяца, когда случается разовый сбой (поломка и т. п.)

export const monthOf = (day: number) => Math.ceil(day / DAYS_IN_MONTH);
export const dayOfMonth = (day: number) => ((day - 1) % DAYS_IN_MONTH) + 1;
const round2 = (v: number) => Math.round(v * 100) / 100;

// ---------- Детерминированный генератор ----------

function hashString(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * План ежедневных событий и полос подъёма/спада. Зависит только от seed,
 * направления и режима — одинаков для всех веток и решений игрока.
 */
export function buildDailyPlan(businessId: BusinessId, mode: Mode, seed: string, schedule: EventSpec[]) {
  const rnd = mulberry32(hashString(`${seed}|${businessId}|${mode}`));
  const lib = dailyLibrary(businessId);
  const auto = lib.filter((e) => !e.options && e.weight > 0);
  const decisions = lib.filter((e) => e.options);
  const totalWeight = auto.reduce((a, e) => a + e.weight, 0);
  const pickAuto = () => {
    let r = rnd() * totalWeight;
    for (const e of auto) {
      r -= e.weight;
      if (r <= 0) return e.id;
    }
    return auto[0].id;
  };
  const plan: string[] = [];
  const streaks: Streak[] = [];
  const txt = streakText(businessId);
  const strength = mode === 'crash' ? { up: 1.15, down: 0.75 } : { up: 1.2, down: 0.8 };

  for (let m = 1; m <= TOTAL_DAYS / DAYS_IN_MONTH; m++) {
    const monthEv = eventForMonth(schedule, m);
    const reserved = new Set<number>([1]);
    if (monthEv?.kind === 'breakdown') reserved.add(INCIDENT_DAY);
    // 2–4 дня с выбором
    const nDecisions = 2 + Math.floor(rnd() * 3);
    const decisionDays = new Set<number>();
    while (decisionDays.size < nDecisions) {
      const d = 3 + Math.floor(rnd() * 26); // 3..28
      if (!reserved.has(d)) decisionDays.add(d);
    }
    const pool = [...decisions];
    const monthPlan: string[] = [];
    for (let d = 1; d <= DAYS_IN_MONTH; d++) {
      if (d === 1 && monthEv && monthEv.kind !== 'breakdown') monthPlan.push('@month');
      else if (d === INCIDENT_DAY && monthEv?.kind === 'breakdown') monthPlan.push('@incident');
      else if (decisionDays.has(d)) {
        const i = Math.floor(rnd() * pool.length);
        monthPlan.push(pool.splice(i, 1)[0].id);
      } else monthPlan.push(pickAuto());
    }
    plan.push(...monthPlan);
    // Одна полоса подъёма и одна полоса спада (3–5 дней), не пересекаются
    const base = (m - 1) * DAYS_IN_MONTH;
    const lenUp = 3 + Math.floor(rnd() * 3);
    const lenDown = 3 + Math.floor(rnd() * 3);
    const firstUp = rnd() < 0.5;
    const s1 = 3 + Math.floor(rnd() * 8); // 3..10
    const s2 = 16 + Math.floor(rnd() * 8); // 16..23
    const [upStart, downStart] = firstUp ? [s1, s2] : [s2, s1];
    streaks.push({ tone: 'up', from: base + upStart, until: base + upStart + lenUp - 1, demandFactor: strength.up, title: txt.up[0], text: txt.up[1] });
    streaks.push({ tone: 'down', from: base + downStart, until: base + downStart + lenDown - 1, demandFactor: strength.down, title: txt.down[0], text: txt.down[1] });
  }
  return { plan, streaks };
}

/** Событие дня с учётом крупного события месяца. */
export function dayEvent(c: Campaign, day: number): DailyEventSpec & { monthEvent: EventSpec | null } {
  const id = c.calm ? 'calm' : c.dailyPlan[day - 1] ?? 'calm';
  const monthEv = eventForMonth(c.schedule, monthOf(day));
  if (id === '@month' && monthEv) {
    return { id: '@month', title: monthEv.title, text: monthEv.description, tone: monthEv.positive ? 'up' : 'down', monthEvent: monthEv };
  }
  if (id === '@incident' && monthEv) {
    return { id: '@incident', title: monthEv.title, text: monthEv.description, tone: 'down', monthEvent: monthEv };
  }
  return { ...findDaily(c.businessId, id), monthEvent: monthEv };
}

export function streakFor(c: Campaign, day: number): Streak | null {
  if (c.calm) return null;
  return c.streaks.find((s) => day >= s.from && day <= s.until) ?? null;
}

const share = (total: number, d: number) => Math.floor((total * d) / DAYS_IN_MONTH) - Math.floor((total * (d - 1)) / DAYS_IN_MONTH);

export function initialDayState(cash: number, reputation: number, deposit: number): DayState {
  return { day: 1, cash, reputation, deposit, status: 'active', demandCarry: 0, capacityCarry: 0, monthSold: 0, monthCapacity: 0, effects: [], trainingMonth: null };
}

/** Чистая функция расчёта одного дня. */
export function calculateDay(
  cfg: BusinessConfig,
  c: Campaign,
  state: DayState,
  decision: Decision,
  choiceId: string | null,
  cityFactor = 1,
): { nextState: DayState; result: DayResult } {
  if (state.status !== 'active') throw new Error('Кампания уже не активна');
  if (state.day < 1 || state.day > TOTAL_DAYS) throw new Error('Некорректный день');
  const err = validateDecision(cfg, decision);
  if (err) throw new Error(err);
  const day = state.day;
  const month = monthOf(day);
  const dom = dayOfMonth(day);
  if (decision.training && state.trainingMonth === month) throw new Error('Обучение в этом месяце уже проводилось');

  const ev = dayEvent(c, day);
  const monthEv = ev.monthEvent;
  const option = ev.options ? ev.options.find((o) => o.id === choiceId) : undefined;
  if (ev.options && !option) throw new Error('Сначала выберите, как ответить на событие дня');

  // Активные эффекты: прошлые + новый от сегодняшнего выбора
  const effects: ActiveEffect[] = state.effects.filter((e) => e.until >= day).map((e) => ({ ...e }));
  if (option && (option.demandFactor || option.capacityFactor || option.costFactor)) {
    effects.push({
      label: `${ev.title}: ${option.label}`,
      from: day,
      until: day + Math.max(1, option.days ?? 1) - 1,
      demandFactor: option.demandFactor ?? 1,
      capacityFactor: option.capacityFactor ?? 1,
      costFactor: option.costFactor ?? 1,
    });
  }
  const effDemand = effects.reduce((a, e) => a * e.demandFactor, 1);
  const effCapacity = effects.reduce((a, e) => a * e.capacityFactor, 1);
  const effCost = effects.reduce((a, e) => a * e.costFactor, 1);
  const streak = streakFor(c, day);

  const loc = cfg.location[c.startup.location];
  const eq = cfg.equipment[c.startup.equipment];
  const team = cfg.team[decision.team];
  const mkt = cfg.marketing[decision.marketing];
  const sup = cfg.supplier[decision.supplier];
  const mDemand = monthEv && monthEv.kind !== 'breakdown' ? monthEv.demandFactor : 1;
  const mCost = monthEv ? monthEv.costFactor : 1;
  const mCap = monthEv ? monthEv.capacityFactor : 1;

  // Спрос дня (дробный остаток переносится, чтобы месяц не терял единицы при округлении)
  const priceFactor = clamp(1 - cfg.elasticity * (decision.price / cfg.basePrice - 1), 0.35, 1.8);
  const marketingFactor = 1 + mkt.lift + (month === 1 ? LAUNCH_LIFT[c.startup.launchMarketing] : 0);
  const reputationFactor = 0.75 + state.reputation / 200;
  const dailyFactor = ev.demandFactor ?? 1;
  const eventFactor = mDemand * dailyFactor * (streak?.demandFactor ?? 1) * effDemand;
  const potential = (cfg.baseDemand / DAYS_IN_MONTH) * loc.demandFactor * cityFactor * priceFactor * marketingFactor * reputationFactor * eventFactor;
  const demandRaw = potential + state.demandCarry;
  const demand = Math.max(0, safeFloor(demandRaw));
  const demandCarry = clamp(demandRaw - demand, 0, 0.999999);

  const capacityPotential = ((team.capacity * eq.capacityMult) / DAYS_IN_MONTH) * mCap * (ev.capacityFactor ?? 1) * effCapacity;
  // Неиспользованная мощность копится, но не больше чем на один день вперёд:
  // так студия с < 1 проекта в день не теряет заказы из-за округления.
  const bank = Math.min(state.capacityCarry + capacityPotential, capacityPotential + 1);
  const capacity = Math.max(0, safeFloor(bank));
  const sold = Math.min(demand, capacity);
  const capacityCarry = Math.max(0, bank - sold);
  const unmetDemand = demand - sold;

  // Деньги
  const unitCost = Math.round(cfg.referenceUnitCost * sup.costFactor * mCost * effCost);
  const revenue = sold * decision.price;
  const variableCost = sold * unitCost;
  const fixedBreakdown = {
    rent: share(loc.rent, dom),
    payroll: share(team.payroll, dom),
    marketing: share(mkt.spend, dom),
    utilities: share(cfg.utilities, dom),
    other: share(cfg.otherFixed, dom),
  };
  const fixedCost = fixedBreakdown.rent + fixedBreakdown.payroll + fixedBreakdown.marketing + fixedBreakdown.utilities + fixedBreakdown.other;
  let eventExpense = (ev.expense ?? 0) + (option?.expense ?? 0);
  if (monthEv) {
    if (dom === 1) eventExpense += Math.round(monthEv.rentExtraRate * loc.rent);
    if (monthEv.kind === 'breakdown' && dom === INCIDENT_DAY) eventExpense += monthEv.additionalFixed;
    eventExpense += Math.round(monthEv.revenueExpenseRate * revenue);
  }
  const trainingExpense = decision.training ? cfg.trainingCost : 0;
  const operatingProfit = revenue - variableCost - fixedCost - eventExpense - trainingExpense;
  const cashEnd = state.cash + operatingProfit;
  for (const [k, v] of Object.entries({ revenue, variableCost, fixedCost, eventExpense, operatingProfit, cashEnd, unitCost })) assertMoney(k, v);

  // Репутация: качество и события — каждый день; перегрузка — по итогу месяца (загрузка > 90% → −3)
  const monthSold = (dom === 1 ? 0 : state.monthSold) + sold;
  const monthCapacity = (dom === 1 ? 0 : state.monthCapacity) + capacityPotential;
  const monthLoad = monthCapacity > 0 ? monthSold / monthCapacity : 0;
  const reputationParts = {
    quality: sup.quality / DAYS_IN_MONTH,
    service: dom === DAYS_IN_MONTH && monthLoad > 0.9 + 1e-9 ? -3 : 0,
    training: decision.training ? 2 : 0,
    event: (ev.reputationDelta ?? 0) + (option?.reputationDelta ?? 0) + (monthEv && dom === 1 ? monthEv.reputationDelta : 0),
  };
  const reputationAfter = round2(
    clamp(state.reputation + reputationParts.quality + reputationParts.service + reputationParts.training + reputationParts.event, 0, 100),
  );

  const status = cashEnd < 0 ? 'cash_shortfall' : day >= TOTAL_DAYS ? 'finished' : 'active';
  const tone = ev.options ? (ev.tone as DayResult['tone']) : ev.tone;

  const result: DayResult = {
    day,
    month,
    dayOfMonth: dom,
    decision: { ...decision },
    dailyEventId: ev.id,
    monthEventId: monthEv ? monthEv.id : null,
    streak: streak ? streak.tone : null,
    choice: option ? option.id : null,
    tone,
    title: ev.title,
    cashStart: state.cash,
    cashEnd,
    demand,
    capacity,
    sold,
    unmetDemand,
    revenue,
    variableCost,
    fixedCost,
    fixedBreakdown,
    eventExpense,
    trainingExpense,
    operatingProfit,
    unitCost,
    capacityPotential,
    reputationBefore: state.reputation,
    reputationAfter,
    reputationParts,
    factors: { location: loc.demandFactor, city: cityFactor, price: priceFactor, marketing: marketingFactor, reputation: reputationFactor, event: eventFactor },
  };
  const nextState: DayState = {
    day: day + 1,
    cash: cashEnd,
    reputation: reputationAfter,
    deposit: state.deposit,
    status,
    demandCarry,
    capacityCarry,
    monthSold,
    monthCapacity,
    effects: effects.filter((e) => e.until > day),
    trainingMonth: decision.training ? month : state.trainingMonth,
  };
  return { nextState, result };
}

/** Итоги месяца из дней (для отчётов, сравнения и наставника). */
export function aggregateMonth(c: Campaign, days: DayResult[]): MonthResult {
  const sum = (f: (d: DayResult) => number) => days.reduce((a, d) => a + f(d), 0);
  const first = days[0];
  const last = days[days.length - 1];
  const sold = sum((d) => d.sold);
  const revenue = sum((d) => d.revenue);
  const variableCost = sum((d) => d.variableCost);
  const fixedCost = sum((d) => d.fixedCost);
  const eventExpense = sum((d) => d.eventExpense);
  const trainingExpense = sum((d) => d.trainingExpense);
  const operatingProfit = sum((d) => d.operatingProfit);
  const capPot = sum((d) => d.capacityPotential);
  const unitCost = sold > 0 ? Math.round(variableCost / sold) : last.unitCost;
  const unitMargin = sold > 0 ? (revenue - variableCost) / sold : last.decision.price - last.unitCost;
  const breakEvenUnits = unitMargin > 0 ? Math.ceil((fixedCost + eventExpense + trainingExpense) / unitMargin) : null;
  const burn = Math.max(0, -operatingProfit);
  const runwayMonths = last.cashEnd <= 0 ? 0 : burn > 0 ? round1(last.cashEnd / burn) : null;
  const load = capPot > 0 ? sold / capPot : 0;
  const unmetDemand = sum((d) => d.unmetDemand);
  const rp = {
    quality: round1(sum((d) => d.reputationParts.quality)),
    service: round1(sum((d) => d.reputationParts.service)),
    training: round1(sum((d) => d.reputationParts.training)),
    event: round1(sum((d) => d.reputationParts.event)),
  };
  const avg = (f: (d: DayResult) => number) => sum(f) / days.length;
  const monthEv = eventForMonth(c.schedule, first.month);
  const explanationIds: string[] = [];
  if (monthEv) explanationIds.push(`event:${monthEv.kind}`);
  if (unmetDemand > 0) explanationIds.push('capacity_limited');
  if (unitMargin <= 0) explanationIds.push('negative_unit_margin');
  else if (breakEvenUnits !== null && sold < breakEvenUnits) explanationIds.push('below_breakeven');
  else explanationIds.push('above_breakeven');
  if (rp.service < 0) explanationIds.push('overload');
  if (last.reputationAfter > first.reputationBefore) explanationIds.push('reputation_up');
  if (last.reputationAfter < first.reputationBefore) explanationIds.push('reputation_down');
  if (last.cashEnd < 0) explanationIds.push('cash_shortfall');
  if (first.month === 1 && c.startup.launchMarketing !== 'basic') explanationIds.push('launch_marketing');

  return {
    month: first.month,
    eventId: monthEv ? monthEv.id : null,
    decision: { ...last.decision },
    cashStart: first.cashStart,
    cashEnd: last.cashEnd,
    demand: sum((d) => d.demand),
    capacity: Math.round(capPot),
    sold,
    unmetDemand,
    price: last.decision.price,
    revenue,
    variableCost,
    fixedCost,
    fixedBreakdown: {
      rent: sum((d) => d.fixedBreakdown.rent),
      payroll: sum((d) => d.fixedBreakdown.payroll),
      marketing: sum((d) => d.fixedBreakdown.marketing),
      utilities: sum((d) => d.fixedBreakdown.utilities),
      other: sum((d) => d.fixedBreakdown.other),
    },
    eventExpense,
    trainingExpense,
    additionalCapex: 0,
    operatingProfit,
    unitCost,
    breakEvenUnits,
    runwayMonths,
    marginPct: revenue > 0 ? round1((operatingProfit / revenue) * 100) : null,
    load,
    reputationBefore: first.reputationBefore,
    reputationAfter: last.reputationAfter,
    reputationParts: rp,
    factors: {
      location: first.factors.location,
      city: first.factors.city,
      price: avg((d) => d.factors.price),
      marketing: avg((d) => d.factors.marketing),
      reputation: avg((d) => d.factors.reputation),
      event: avg((d) => d.factors.event),
    },
    explanationIds,
    engineVersion: ENGINE_VERSION,
  };
}

/** Сводка «как вы справлялись» за набор дней. */
export function copingStats(days: DayResult[]) {
  const ups = days.filter((d) => d.tone === 'up' || d.streak === 'up').length;
  const downs = days.filter((d) => d.tone === 'down' || d.streak === 'down').length;
  const choices = days.filter((d) => d.choice).length;
  let best: DayResult | null = null;
  let worst: DayResult | null = null;
  for (const d of days) {
    if (!best || d.operatingProfit > best.operatingProfit) best = d;
    if (!worst || d.operatingProfit < worst.operatingProfit) worst = d;
  }
  const downDays = days.filter((d) => d.tone === 'down' || d.streak === 'down');
  const upDays = days.filter((d) => d.tone === 'up' || d.streak === 'up');
  const avgProfit = (ds: DayResult[]) => (ds.length ? Math.round(ds.reduce((a, d) => a + d.operatingProfit, 0) / ds.length) : null);
  const lossDays = days.filter((d) => d.operatingProfit < 0).length;
  // Самая длинная серия убыточных дней
  let run = 0;
  let longestLoss = 0;
  for (const d of days) {
    run = d.operatingProfit < 0 ? run + 1 : 0;
    longestLoss = Math.max(longestLoss, run);
  }
  return { ups, downs, choices, best, worst, avgUp: avgProfit(upDays), avgDown: avgProfit(downDays), lossDays, longestLoss };
}

/** Известно ли игроку крупное событие месяца на этот день (до его завершения). */
export function monthEventKnown(c: Campaign, day: number) {
  const ev = eventForMonth(c.schedule, monthOf(day));
  if (!ev) return false;
  if (c.mode === 'tutorial') return true;
  const dom = dayOfMonth(day);
  return ev.kind === 'breakdown' ? dom > INCIDENT_DAY : dom > 1;
}

/**
 * Оценка дня без раскрытия будущего: без случайного события дня и полосы,
 * крупное событие месяца — только если уже известно; учитывается выбранный вариант.
 * Диапазон — обычный разброс дня (спрос ×0.8…×1.3).
 */
export function forecastDay(cfg: BusinessConfig, c: Campaign, state: DayState, decision: Decision, choiceId: string | null) {
  const known = monthEventKnown(c, state.day);
  const calm: Campaign = {
    ...c,
    calm: true,
    schedule: known ? c.schedule : c.schedule.filter((e) => e.month !== monthOf(state.day)),
  };
  const ev = dayEvent(c, state.day);
  const opt = ev.options?.find((o) => o.id === choiceId);
  const optEffect: ActiveEffect[] = opt
    ? [{ label: 'выбор', from: state.day, until: state.day, demandFactor: opt.demandFactor ?? 1, capacityFactor: opt.capacityFactor ?? 1, costFactor: opt.costFactor ?? 1 }]
    : [];
  const run = (f: number) => {
    const s: DayState = {
      ...state,
      status: 'active',
      effects: [...state.effects, ...optEffect, { label: 'разброс', from: state.day, until: state.day, demandFactor: f, capacityFactor: 1, costFactor: 1 }],
    };
    const r = calculateDay(cfg, calm, s, decision, null).result;
    const extra = (opt?.expense ?? 0);
    return { ...r, eventExpense: r.eventExpense + extra, operatingProfit: r.operatingProfit - extra };
  };
  return { base: run(1), low: run(0.8), high: run(1.3), monthEventKnown: known };
}
