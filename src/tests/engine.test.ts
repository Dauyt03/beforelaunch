import { describe, expect, it } from 'vitest';
import { BUSINESSES, COFFEE, ECOMMERCE, STUDIO } from '../data/businesses';
import { calculateMonth } from '../engine/calculateMonth';
import { createCampaign, defaultDecision, defaultStartup, startupCosts } from '../engine/createCampaign';
import { advanceDay, advanceDays, createBranch, deleteBranch, getBranch, needsChoice, setChoice } from '../engine/branch';
import { buildSchedule, makeEvent } from '../engine/eventSchedule';
import { buildDailyPlan, calculateDay, copingStats, dayEvent, DAYS_IN_MONTH, initialDayState } from '../engine/day';
import { compareBranches, summarize } from '../engine/metrics';
import { validateDecision } from '../engine/validate';
import { parseSave, emptySave } from '../storage/storage';
import { buildDemoFork, runDays } from '../features/demo';
import type { BusinessConfig, Campaign, Decision, Mode } from '../engine/types';

const NOW = '2026-12-02T00:00:00.000Z';

function newCampaign(cfg: BusinessConfig, mode: Mode = 'standard', calm = false, budget?: number) {
  return createCampaign({
    config: cfg,
    cityId: 'pavlodar',
    role: 'ceo',
    mode,
    name: 'Тест',
    startup: { ...defaultStartup(cfg), ...(budget ? { budget } : {}) },
    id: 'c_test',
    now: NOW,
    calm,
  });
}

const month0 = (cash: number) => ({ month: 1, cash, reputation: 50, deposit: 0, status: 'active' as const });

// ---------- Аналитическая месячная модель (§10, §25.1–5) ----------

describe('Месячная модель: контрольные примеры ТЗ', () => {
  it('кофейня: старт 2 400 000, месяц 1 = +103 000, 812 безубыточность', () => {
    expect(startupCosts(COFFEE, defaultStartup(COFFEE)).initialCash).toBe(2_400_000);
    const { result } = calculateMonth(COFFEE, month0(2_400_000), defaultDecision(COFFEE), null, defaultStartup(COFFEE));
    expect(result.sold).toBe(900);
    expect(result.operatingProfit).toBe(103_000);
    expect(result.cashEnd).toBe(2_503_000);
    expect(result.breakEvenUnits).toBe(812);
  });
  it('кризис −30%: −212 900; маленькая команда: −112 900', () => {
    const st = { ...month0(2_503_000), month: 2 };
    const ev = makeEvent(COFFEE, 'demand_drop', 2);
    const a = calculateMonth(COFFEE, st, defaultDecision(COFFEE), ev, defaultStartup(COFFEE)).result;
    const b = calculateMonth(COFFEE, st, { ...defaultDecision(COFFEE), team: 'small' }, ev, defaultStartup(COFFEE)).result;
    expect([a.sold, a.operatingProfit, a.cashEnd]).toEqual([630, -212_900, 2_290_100]);
    expect([b.sold, b.operatingProfit, b.cashEnd]).toEqual([630, -112_900, 2_390_100]);
  });
  it('мощность, нулевой спрос, цена ≤ себестоимости', () => {
    const boost = makeEvent(COFFEE, 'demand_boost', 1);
    const r1 = calculateMonth(COFFEE, month0(1e6), { ...defaultDecision(COFFEE), team: 'small' }, boost, defaultStartup(COFFEE)).result;
    expect([r1.demand, r1.sold, r1.unmetDemand]).toEqual([1125, 800, 325]);
    const zero = { ...makeEvent(COFFEE, 'demand_drop', 1), demandFactor: 0 };
    const r2 = calculateMonth(COFFEE, month0(1e6), defaultDecision(COFFEE), zero, defaultStartup(COFFEE)).result;
    expect(r2.revenue).toBe(0);
    expect(r2.marginPct).toBeNull();
    const cost = { ...makeEvent(COFFEE, 'supplier_price', 1), costFactor: 3 };
    const r3 = calculateMonth(COFFEE, month0(1e6), { ...defaultDecision(COFFEE), price: 1_260 }, cost, defaultStartup(COFFEE)).result;
    expect(r3.breakEvenUnits).toBeNull();
  });
});

// ---------- Дневная модель ----------

describe('Дневная модель без ежедневных событий совпадает с контрольными месяцами', () => {
  it('кофейня: 30 дней = месяц 1 ТЗ; 60 дней = кризис ТЗ', () => {
    let c = newCampaign(COFFEE, 'standard', true);
    c = runDays(c, COFFEE, 'b_main', defaultDecision(COFFEE), 60);
    const b = getBranch(c, 'b_main');
    expect(b.days.length).toBe(60);
    expect(b.history.length).toBe(2);
    const [m1, m2] = b.history;
    expect([m1.sold, m1.revenue, m1.variableCost, m1.fixedCost, m1.operatingProfit, m1.cashEnd, m1.breakEvenUnits]).toEqual([
      900, 1_620_000, 567_000, 950_000, 103_000, 2_503_000, 812,
    ]);
    expect(m1.reputationAfter).toBe(50); // нагрузка ровно 90% не снижает репутацию
    expect([m2.sold, m2.operatingProfit, m2.cashEnd]).toEqual([630, -212_900, 2_290_100]);
  });
  it('альтернатива с маленькой командой с дня 31: −112 900, остаток 2 390 100', () => {
    let c = newCampaign(COFFEE, 'standard', true);
    c = runDays(c, COFFEE, 'b_main', defaultDecision(COFFEE), 60);
    const f = createBranch(c, 'b_main', 31, NOW);
    expect(getBranch(f.campaign, f.branchId).state.cash).toBe(2_503_000);
    c = runDays(f.campaign, COFFEE, f.branchId, { ...defaultDecision(COFFEE), team: 'small' }, 30);
    const m2 = getBranch(c, f.branchId).history[1];
    expect([m2.sold, m2.capacity, m2.operatingProfit, m2.cashEnd]).toEqual([630, 800, -112_900, 2_390_100]);
  });
  it('магазин и студия: контрольные месяцы §24', () => {
    for (const [cfg, profit, cash] of [
      [ECOMMERCE, 600_000, 2_700_000],
      [STUDIO, 340_000, 1_560_000],
    ] as const) {
      const c = runDays(newCampaign(cfg, 'standard', true), cfg, 'b_main', defaultDecision(cfg), 30);
      const m1 = getBranch(c, 'b_main').history[0];
      expect([m1.operatingProfit, m1.cashEnd]).toEqual([profit, cash]);
    }
  });
});

describe('План ежедневных событий', () => {
  it('детерминирован, каждый день что-то происходит, 2–4 выбора и полосы подъёма/спада в месяц', () => {
    for (const cfg of [COFFEE, ECOMMERCE, STUDIO]) {
      for (const mode of ['standard', 'crash'] as Mode[]) {
        const schedule = buildSchedule(cfg, mode);
        const a = buildDailyPlan(cfg.id, mode, 'demo-v2', schedule);
        const b = buildDailyPlan(cfg.id, mode, 'demo-v2', schedule);
        expect(a).toEqual(b);
        expect(a.plan.length).toBe(180);
        const c = newCampaign(cfg, mode);
        for (let m = 0; m < 6; m++) {
          const days = Array.from({ length: 30 }, (_, i) => dayEvent(c, m * 30 + i + 1));
          expect(days.every((e) => e.title.length > 0)).toBe(true);
          const decisions = days.filter((e) => e.options).length;
          expect(decisions).toBeGreaterThanOrEqual(2);
          expect(decisions).toBeLessThanOrEqual(4);
          const st = a.streaks.filter((s) => s.from > m * 30 && s.until <= (m + 1) * 30);
          expect(st.map((s) => s.tone).sort()).toEqual(['down', 'up']);
        }
      }
    }
  });
  it('крупное событие месяца объявляется в нужный день', () => {
    const c = newCampaign(COFFEE);
    expect(dayEvent(c, 31).title).toBe('Падение спроса');
    expect(dayEvent(c, 120 + 12).title).toBe('Поломка кофемашины');
  });
});

describe('Дни с выбором', () => {
  it('без выбора день не рассчитывается, пропуск останавливается перед ним', () => {
    let c = newCampaign(COFFEE);
    const firstDecision = c.dailyPlan.findIndex((id) => id.startsWith('d_')) + 1;
    const r = advanceDays(c, COFFEE, 'b_main', defaultDecision(COFFEE), 30);
    expect(r.stop).toBe('decision');
    expect(getBranch(r.campaign, 'b_main').state.day).toBe(firstDecision);
    c = r.campaign;
    const b = getBranch(c, 'b_main');
    expect(needsChoice(c, b)).toBe(true);
    expect(() => calculateDay(COFFEE, c, b.state, defaultDecision(COFFEE), null)).toThrow(/выберите/);
    c = setChoice(c, 'b_main', 'a');
    const next = advanceDay(c, COFFEE, 'b_main', defaultDecision(COFFEE), firstDecision);
    expect(next.advanced).toBe(true);
    expect(getBranch(next.campaign, 'b_main').days[firstDecision - 1].choice).toBe('a');
  });
  it('эффект варианта действует заданное число дней', () => {
    const c = newCampaign(COFFEE, 'standard', true);
    const st = { ...initialDayState(2_400_000, 50, 300_000), effects: [{ label: 'x', from: 1, until: 3, demandFactor: 1.5, capacityFactor: 1, costFactor: 1 }] };
    const r1 = calculateDay(COFFEE, c, st, defaultDecision(COFFEE), null);
    expect(r1.result.demand).toBe(45);
    expect(r1.nextState.effects.length).toBe(1);
    const r3 = calculateDay(COFFEE, c, { ...r1.nextState, day: 3 }, defaultDecision(COFFEE), null);
    expect(r3.nextState.effects.length).toBe(0);
  });
  it('обучение — не чаще раза в месяц', () => {
    const c = newCampaign(COFFEE, 'standard', true);
    const r = calculateDay(COFFEE, c, initialDayState(2_400_000, 50, 0), { ...defaultDecision(COFFEE), training: true }, null);
    expect(r.result.trainingExpense).toBe(60_000);
    expect(r.result.reputationAfter).toBe(52);
    expect(() => calculateDay(COFFEE, c, r.nextState, { ...defaultDecision(COFFEE), training: true }, null)).toThrow(/Обучение/);
  });
});

describe('Баланс, детерминированность, дефицит', () => {
  for (const cfg of [COFFEE, ECOMMERCE, STUDIO]) {
    for (const mode of ['standard', 'crash'] as Mode[]) {
      it(`${cfg.name} / ${mode}: 180 дней, тождества дня и месяца сходятся`, () => {
        const decisions: Decision[] = [
          defaultDecision(cfg),
          { ...defaultDecision(cfg), marketing: 'boost' },
          { ...defaultDecision(cfg), supplier: 'economy', team: 'large' },
          { ...defaultDecision(cfg), price: Math.round((cfg.basePrice * 1.2) / 10) * 10 },
          { ...defaultDecision(cfg), marketing: 'none', team: 'small' },
          defaultDecision(cfg),
        ];
        let c = newCampaign(cfg, mode);
        decisions.forEach((d, i) => (c = runDays(c, cfg, 'b_main', d, 30, i % 2 ? 'a' : 'b')));
        const b = getBranch(c, 'b_main');
        let cash = c.initialCash;
        for (const r of b.days) {
          expect(r.revenue - r.variableCost - r.fixedCost - r.eventExpense - r.trainingExpense).toBe(r.operatingProfit);
          expect(r.cashStart).toBe(cash);
          expect(r.cashEnd).toBe(r.cashStart + r.operatingProfit);
          expect(r.sold).toBeLessThanOrEqual(r.capacity);
          cash = r.cashEnd;
        }
        for (const m of b.history) {
          const ds = b.days.filter((d) => d.month === m.month);
          expect(ds.length).toBe(DAYS_IN_MONTH);
          expect(ds.reduce((a, d) => a + d.operatingProfit, 0)).toBe(m.operatingProfit);
        }
        const s = summarize(c, b);
        expect(s.endCash - s.startCash).toBe(s.totalProfit);
        const st = copingStats(b.days);
        expect(st.ups).toBeGreaterThan(0);
        expect(st.downs).toBeGreaterThan(0);
      });
    }
  }
  it('одинаковые входы → одинаковый результат, вход не мутируется; двойной клик не создаёт второй день', () => {
    const c = newCampaign(COFFEE);
    const st = getBranch(c, 'b_main').state;
    const snap = JSON.stringify(st);
    const a = calculateDay(COFFEE, c, st, defaultDecision(COFFEE), null);
    const b = calculateDay(COFFEE, c, st, defaultDecision(COFFEE), null);
    expect(a).toEqual(b);
    expect(JSON.stringify(st)).toBe(snap);
    const r1 = advanceDay(c, COFFEE, 'b_main', defaultDecision(COFFEE), 1);
    const r2 = advanceDay(r1.campaign, COFFEE, 'b_main', defaultDecision(COFFEE), 1);
    expect([r1.advanced, r2.advanced]).toEqual([true, false]);
    expect(getBranch(r2.campaign, 'b_main').days.length).toBe(1);
  });
  it('дефицит останавливает кампанию в тот же день', () => {
    let c = newCampaign(COFFEE, 'crash', false, 2_650_000); // 50 000 свободных денег
    c = runDays(c, COFFEE, 'b_main', { ...defaultDecision(COFFEE), marketing: 'boost', team: 'large' }, 180);
    const b = getBranch(c, 'b_main');
    expect(b.state.status).toBe('cash_shortfall');
    expect(b.days[b.days.length - 1].cashEnd).toBeLessThan(0);
    expect(b.days.slice(0, -1).every((d) => d.cashEnd >= 0)).toBe(true);
    expect(advanceDay(c, COFFEE, 'b_main', defaultDecision(COFFEE), b.state.day).advanced).toBe(false);
  });
  it('запуск дороже бюджета запрещён', () => {
    expect(() => newCampaign(COFFEE, 'standard', false, 2_000_000)).toThrow(/Не хватает/);
  });
});

describe('Time Machine по дням', () => {
  it('развилка посреди месяца: исходная история не меняется, события те же', () => {
    let c = runDays(newCampaign(COFFEE), COFFEE, 'b_main', defaultDecision(COFFEE), 75);
    const before = JSON.stringify(getBranch(c, 'b_main'));
    const f = createBranch(c, 'b_main', 45, NOW);
    expect(JSON.stringify(getBranch(f.campaign, 'b_main'))).toBe(before);
    const alt = getBranch(f.campaign, f.branchId);
    expect(alt.days.length).toBe(44);
    expect(alt.history.length).toBe(1);
    expect(alt.state.day).toBe(45);
    expect(alt.state.cash).toBe(getBranch(c, 'b_main').days[43].cashEnd);
    c = runDays(f.campaign, COFFEE, f.branchId, { ...defaultDecision(COFFEE), supplier: 'premium' }, 30, 'a');
    const a2 = getBranch(c, f.branchId);
    const main = getBranch(c, 'b_main');
    expect(a2.days[44].dailyEventId).toBe(main.days[44].dailyEventId);
    expect(a2.history.length).toBe(2);
    const cmp = compareBranches(c, main, a2);
    expect(cmp.common).toBe(74);
    expect(cmp.diffs[0].from).toBe(45);
  });
  it('лимит и удаление веток; нельзя ответвиться от нерассчитанного дня', () => {
    let c = runDays(newCampaign(COFFEE), COFFEE, 'b_main', defaultDecision(COFFEE), 2);
    for (let i = 0; i < 4; i++) c = createBranch(c, 'b_main', 1, NOW).campaign;
    expect(() => createBranch(c, 'b_main', 1, NOW)).toThrow();
    expect(() => deleteBranch(c, c.activeBranchId)).toThrow();
    expect(deleteBranch(c, 'b_main').branches.length).toBe(4);
    expect(() => createBranch(newCampaign(COFFEE), 'b_main', 1, NOW)).toThrow();
  });
  it('демо с готовой развилкой строится через настоящий движок', () => {
    const c = buildDemoFork(NOW);
    expect(c.branches.length).toBe(2);
    const alt = c.branches.find((b) => b.id !== 'b_main')!;
    expect(alt.forkDay).toBe(31);
    expect(alt.history.length).toBe(2);
    expect(alt.history[1].capacity).toBeLessThan(getBranch(c, 'b_main').history[1].capacity);
  });
});

describe('Валидация и импорт', () => {
  it('граничные цены и бюджет', () => {
    expect(validateDecision(COFFEE, { ...defaultDecision(COFFEE), price: 1_260 })).toBeNull();
    expect(validateDecision(COFFEE, { ...defaultDecision(COFFEE), price: 2_710 })).not.toBeNull();
    expect(validateDecision(COFFEE, { ...defaultDecision(COFFEE), team: 'huge' as never })).not.toBeNull();
    expect(() => newCampaign(COFFEE, 'standard', false, 99_999)).toThrow();
    expect(() => newCampaign(COFFEE, 'standard', false, 100_000_001)).toThrow();
  });
  it('импорт: корректный файл проходит, повреждённый — отклоняется', () => {
    const camp: Campaign = runDays(newCampaign(COFFEE), COFFEE, 'b_main', defaultDecision(COFFEE), 40);
    const good = { ...emptySave(), campaigns: [camp] };
    expect(parseSave(JSON.stringify(good)).campaigns[0].branches[0].days.length).toBe(40);
    expect(() => parseSave('{не json')).toThrow(/JSON/);
    expect(() => parseSave(JSON.stringify({ ...good, schemaVersion: 1 }))).toThrow(/версия/);
    const bad = JSON.parse(JSON.stringify(good));
    bad.campaigns[0].businessId = 'casino';
    expect(() => parseSave(JSON.stringify(bad))).toThrow(/бизнес/);
    const bad2 = JSON.parse(JSON.stringify(good));
    bad2.campaigns[0].branches[0].snapshots.pop();
    expect(() => parseSave(JSON.stringify(bad2))).toThrow(/снимки/);
    expect(() => parseSave('x'.repeat(6_000_001))).toThrow(/большой/);
  });
  it('все бизнесы описаны', () => {
    expect(Object.keys(BUSINESSES)).toEqual(['coffee', 'ecommerce', 'studio']);
  });
});
