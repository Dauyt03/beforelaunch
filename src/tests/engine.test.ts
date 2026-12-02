import { describe, expect, it } from 'vitest';
import { BUSINESSES, COFFEE, ECOMMERCE, STUDIO } from '../data/businesses';
import { calculateMonth } from '../engine/calculateMonth';
import { createCampaign, defaultDecision, defaultStartup, startupCosts } from '../engine/createCampaign';
import { advanceMonth, createBranch, deleteBranch, getBranch } from '../engine/branch';
import { buildSchedule, makeEvent } from '../engine/eventSchedule';
import { compareBranches, summarize } from '../engine/metrics';
import { validateDecision } from '../engine/validate';
import { parseSave, emptySave } from '../storage/storage';
import { buildDemoFork } from '../features/demo';
import type { BusinessConfig, Campaign, Decision } from '../engine/types';

const NOW = '2026-12-01T00:00:00.000Z';

function newCampaign(cfg: BusinessConfig, mode: 'tutorial' | 'standard' | 'crash' = 'standard') {
  return createCampaign({
    config: cfg,
    cityId: 'pavlodar',
    role: 'ceo',
    mode,
    name: 'Тест',
    startup: defaultStartup(cfg),
    id: 'c_test',
    now: NOW,
  });
}

function step(c: Campaign, d?: Decision) {
  const cfg = BUSINESSES[c.businessId];
  const b = getBranch(c, c.activeBranchId);
  return advanceMonth(c, cfg, b.id, d ?? b.pendingDecision, b.state.month).campaign;
}

const state0 = (cash: number) => ({ month: 1, cash, reputation: 50, deposit: 0, status: 'active' as const });

describe('1. Кофейня: старт и первый месяц', () => {
  it('свободные деньги после запуска 2 400 000', () => {
    expect(startupCosts(COFFEE, defaultStartup(COFFEE)).initialCash).toBe(2_400_000);
    expect(newCampaign(COFFEE).initialCash).toBe(2_400_000);
  });
  it('первый стандартный месяц', () => {
    const c = step(newCampaign(COFFEE));
    const r = getBranch(c, 'b_main').history[0];
    expect(r.sold).toBe(900);
    expect(r.revenue).toBe(1_620_000);
    expect(r.variableCost).toBe(567_000);
    expect(r.fixedCost).toBe(950_000);
    expect(r.operatingProfit).toBe(103_000);
    expect(r.cashEnd).toBe(2_503_000);
    expect(r.breakEvenUnits).toBe(812);
    expect(r.reputationAfter).toBe(50); // нагрузка ровно 90% не меняет репутацию
    expect(r.load).toBeCloseTo(0.9);
  });
});

describe('2. Кризис во втором месяце и альтернатива', () => {
  it('падение спроса: 630 заказов, −212 900, остаток 2 290 100', () => {
    const c = step(step(newCampaign(COFFEE)));
    const r = getBranch(c, 'b_main').history[1];
    expect(r.eventId).toBe('demand_drop@m2');
    expect(r.sold).toBe(630);
    expect(r.revenue).toBe(1_134_000);
    expect(r.variableCost).toBe(396_900);
    expect(r.operatingProfit).toBe(-212_900);
    expect(r.cashEnd).toBe(2_290_100);
  });
  it('альтернативная ветка с маленькой командой: −112 900, остаток 2 390 100', () => {
    const c = buildDemoFork(NOW);
    const main = getBranch(c, 'b_main');
    const alt = c.branches.find((b) => b.id !== 'b_main')!;
    expect(main.history[1].operatingProfit).toBe(-212_900);
    expect(alt.history[1].sold).toBe(630);
    expect(alt.history[1].capacity).toBe(800);
    expect(alt.history[1].operatingProfit).toBe(-112_900);
    expect(alt.history[1].cashEnd).toBe(2_390_100);
    expect(alt.history[1].cashStart).toBe(2_503_000);
  });
});

describe('3. Контрольные месяцы магазина и студии', () => {
  it('интернет-магазин', () => {
    expect(startupCosts(ECOMMERCE, defaultStartup(ECOMMERCE)).initialCash).toBe(2_100_000);
    const r = getBranch(step(newCampaign(ECOMMERCE)), 'b_main').history[0];
    expect(r.revenue).toBe(3_600_000);
    expect(r.variableCost).toBe(2_100_000);
    expect(r.fixedCost).toBe(900_000);
    expect(r.operatingProfit).toBe(600_000);
    expect(r.cashEnd).toBe(2_700_000);
  });
  it('digital-студия', () => {
    expect(startupCosts(STUDIO, defaultStartup(STUDIO)).initialCash).toBe(1_220_000);
    const r = getBranch(step(newCampaign(STUDIO)), 'b_main').history[0];
    expect(r.revenue).toBe(1_680_000);
    expect(r.variableCost).toBe(420_000);
    expect(r.fixedCost).toBe(920_000);
    expect(r.operatingProfit).toBe(340_000);
    expect(r.cashEnd).toBe(1_560_000);
  });
  it('пакеты студии и магазина сгенерированы по правилам §24', () => {
    expect(STUDIO.team.small.capacity).toBe(11);
    expect(STUDIO.team.large.capacity).toBe(18);
    expect(ECOMMERCE.team.large.capacity).toBe(455);
    expect(STUDIO.location.premium.deposit).toBe(0);
    expect(ECOMMERCE.marketing.boost.spend).toBe(562_500);
  });
});

describe('4. Мощность и нулевой спрос', () => {
  it('продажи не превышают мощность, неудовлетворённый спрос учтён', () => {
    const d: Decision = { ...defaultDecision(COFFEE), team: 'small' };
    const ev = makeEvent(COFFEE, 'demand_boost', 1);
    const { result } = calculateMonth(COFFEE, state0(2_400_000), d, ev, defaultStartup(COFFEE));
    expect(result.demand).toBe(1125);
    expect(result.sold).toBe(800);
    expect(result.unmetDemand).toBe(325);
    expect(result.reputationAfter).toBe(47); // перегрузка 100% → −3
  });
  it('нулевой спрос: выручка 0, расходы остаются, маржа не NaN', () => {
    const ev = { ...makeEvent(COFFEE, 'demand_drop', 1), demandFactor: 0 };
    const { result } = calculateMonth(COFFEE, state0(2_400_000), defaultDecision(COFFEE), ev, defaultStartup(COFFEE));
    expect(result.sold).toBe(0);
    expect(result.revenue).toBe(0);
    expect(result.operatingProfit).toBe(-950_000);
    expect(result.marginPct).toBeNull();
    expect(Number.isNaN(result.load)).toBe(false);
  });
});

describe('5. Цена ≤ себестоимости', () => {
  it('breakEvenUnits = null без деления на ноль', () => {
    const ev = { ...makeEvent(COFFEE, 'supplier_price', 1), costFactor: 3 };
    const d = { ...defaultDecision(COFFEE), price: 1_260 };
    const { result } = calculateMonth(COFFEE, state0(2_400_000), d, ev, defaultStartup(COFFEE));
    expect(result.unitCost).toBe(1_890);
    expect(result.breakEvenUnits).toBeNull();
    expect(result.explanationIds).toContain('negative_unit_margin');
  });
});

describe('6. Дефицит', () => {
  it('дефицит останавливает кампанию, новые месяцы не списываются', () => {
    const plan = { ...defaultStartup(COFFEE), budget: 2_700_000 }; // 100 000 свободных денег
    let c = createCampaign({ config: COFFEE, cityId: 'pavlodar', role: 'cfo', mode: 'standard', name: 'x', startup: plan, id: 'c1', now: NOW });
    expect(c.initialCash).toBe(100_000);
    c = step(c); // +103 000 → 203 000
    c = step(c); // −212 900 → −9 900
    const b = getBranch(c, 'b_main');
    expect(b.state.status).toBe('cash_shortfall');
    expect(b.history[1].cashEnd).toBe(-9_900);
    const again = advanceMonth(c, COFFEE, 'b_main', b.pendingDecision, b.state.month);
    expect(again.advanced).toBe(false);
    expect(getBranch(again.campaign, 'b_main').history.length).toBe(2);
  });
  it('запуск дороже бюджета запрещён', () => {
    expect(() =>
      createCampaign({ config: COFFEE, cityId: 'pavlodar', role: 'ceo', mode: 'standard', name: 'x', startup: { ...defaultStartup(COFFEE), budget: 2_000_000 } }),
    ).toThrow(/Не хватает/);
  });
});

describe('7. Детерминированность и защита от двойного клика', () => {
  it('одинаковые входы → одинаковый результат, вход не мутируется', () => {
    const st = state0(2_400_000);
    const d = defaultDecision(COFFEE);
    const snap = JSON.stringify([st, d]);
    const a = calculateMonth(COFFEE, st, d, null, defaultStartup(COFFEE));
    const b = calculateMonth(COFFEE, st, d, null, defaultStartup(COFFEE));
    expect(a).toEqual(b);
    expect(JSON.stringify([st, d])).toBe(snap);
  });
  it('повторный вызов с тем же expectedMonth не создаёт второй месяц', () => {
    const c0 = newCampaign(COFFEE);
    const d = defaultDecision(COFFEE);
    const r1 = advanceMonth(c0, COFFEE, 'b_main', d, 1);
    const r2 = advanceMonth(r1.campaign, COFFEE, 'b_main', d, 1);
    expect(r1.advanced).toBe(true);
    expect(r2.advanced).toBe(false);
    expect(getBranch(r2.campaign, 'b_main').history.length).toBe(1);
    expect(getBranch(c0, 'b_main').history.length).toBe(0);
  });
});

describe('8. Time Machine', () => {
  it('не меняет исходную историю; события и суммы до развилки совпадают', () => {
    let c = newCampaign(COFFEE);
    for (let i = 0; i < 4; i++) c = step(c);
    const before = JSON.stringify(getBranch(c, 'b_main'));
    const { campaign, branchId } = createBranch(c, 'b_main', 3, NOW);
    expect(JSON.stringify(getBranch(campaign, 'b_main'))).toBe(before);
    const alt = getBranch(campaign, branchId);
    expect(alt.history.length).toBe(2);
    expect(alt.state.month).toBe(3);
    expect(alt.state.cash).toBe(getBranch(c, 'b_main').history[1].cashEnd);
    expect(alt.history).toEqual(getBranch(c, 'b_main').history.slice(0, 2));
    // продолжаем ветку с другим решением
    let c2 = advanceMonth(campaign, COFFEE, branchId, { ...alt.pendingDecision, supplier: 'premium' }, 3).campaign;
    c2 = step(c2);
    const alt2 = getBranch(c2, branchId);
    const main = getBranch(c2, 'b_main');
    expect(alt2.history[2].eventId).toBe(main.history[2].eventId);
    expect(alt2.history[3].eventId).toBe(main.history[3].eventId);
    expect(alt2.history[2].unitCost).toBe(Math.round(630 * 1.12 * 1.2));
    expect(alt2.history[3].reputationBefore).toBe(52); // собственная репутация ветки
    const cmp = compareBranches(c2, main, alt2);
    expect(cmp.common).toBe(4);
    expect(cmp.diffs.map((x) => x.month)).toEqual([3, 4]); // решение переносится на следующий месяц ветки
  });
  it('ограничение и удаление веток', () => {
    let c = step(newCampaign(COFFEE));
    for (let i = 0; i < 4; i++) c = createBranch(c, 'b_main', 1, NOW).campaign;
    expect(c.branches.length).toBe(5);
    expect(() => createBranch(c, 'b_main', 1, NOW)).toThrow();
    expect(() => deleteBranch(c, c.activeBranchId)).toThrow();
    expect(deleteBranch(c, 'b_main').branches.length).toBe(4);
    expect(() => createBranch(newCampaign(COFFEE), 'b_main', 1, NOW)).toThrow();
  });
});

describe('9. Баланс и тождества', () => {
  for (const cfg of [COFFEE, ECOMMERCE, STUDIO]) {
    for (const mode of ['standard', 'crash'] as const) {
      it(`${cfg.name} / ${mode}: прибыль и денежный поток сходятся за 6 месяцев`, () => {
        let c = newCampaign(cfg, mode);
        const decisions: Decision[] = [
          defaultDecision(cfg),
          { ...defaultDecision(cfg), marketing: 'boost', training: true },
          { ...defaultDecision(cfg), supplier: 'economy', team: 'large' },
          { ...defaultDecision(cfg), price: Math.round((cfg.basePrice * 1.2) / 10) * 10 },
          { ...defaultDecision(cfg), marketing: 'none', team: 'small' },
          defaultDecision(cfg),
        ];
        for (const d of decisions) {
          const b = getBranch(c, 'b_main');
          if (b.state.status !== 'active') break;
          c = advanceMonth(c, cfg, 'b_main', d, b.state.month).campaign;
        }
        const b = getBranch(c, 'b_main');
        let cash = c.initialCash;
        for (const r of b.history) {
          expect(r.revenue - r.variableCost - r.fixedCost - r.eventExpense - r.trainingExpense).toBe(r.operatingProfit);
          expect(r.cashStart).toBe(cash);
          expect(r.cashEnd).toBe(r.cashStart + r.operatingProfit - r.additionalCapex);
          expect(r.additionalCapex).toBe(0);
          expect(r.sold).toBeLessThanOrEqual(r.capacity);
          for (const v of [r.revenue, r.variableCost, r.fixedCost, r.operatingProfit, r.cashEnd]) {
            expect(Number.isSafeInteger(v)).toBe(true);
          }
          cash = r.cashEnd;
        }
        const s = summarize(c, b);
        expect(s.endCash - s.startCash).toBe(s.totalProfit);
        const events = b.history.map((r) => r.eventId);
        expect(new Set(events.filter(Boolean)).size).toBe(events.filter(Boolean).length);
      });
    }
  }
  it('расписания: одно событие на месяц, разные для режимов', () => {
    for (const cfg of [COFFEE, ECOMMERCE, STUDIO]) {
      for (const mode of ['standard', 'crash'] as const) {
        const s = buildSchedule(cfg, mode);
        expect(new Set(s.map((e) => e.month)).size).toBe(s.length);
      }
    }
    expect(buildSchedule(ECOMMERCE, 'standard').find((e) => e.kind === 'breakdown')!.title).toBe('Сбой логистики');
    expect(buildSchedule(STUDIO, 'standard').find((e) => e.kind === 'breakdown')!.additionalFixed).toBe(60_000);
  });
});

describe('10. Валидация, импорт, границы', () => {
  it('граничные цены', () => {
    expect(validateDecision(COFFEE, { ...defaultDecision(COFFEE), price: 1_260 })).toBeNull();
    expect(validateDecision(COFFEE, { ...defaultDecision(COFFEE), price: 2_700 })).toBeNull();
    expect(validateDecision(COFFEE, { ...defaultDecision(COFFEE), price: 1_250 })).not.toBeNull();
    expect(validateDecision(COFFEE, { ...defaultDecision(COFFEE), price: 2_710 })).not.toBeNull();
    expect(validateDecision(COFFEE, { ...defaultDecision(COFFEE), price: 1800.5 })).not.toBeNull();
    expect(validateDecision(COFFEE, { ...defaultDecision(COFFEE), team: 'huge' as never })).not.toBeNull();
  });
  it('ограничение бюджета', () => {
    const mk = (budget: number) => () =>
      createCampaign({ config: COFFEE, cityId: 'pavlodar', role: 'ceo', mode: 'standard', name: 'x', startup: { ...defaultStartup(COFFEE), budget } });
    expect(mk(99_999)).toThrow();
    expect(mk(100_000_001)).toThrow();
    expect(mk(-5)).toThrow();
    expect(mk(100_000_000)).not.toThrow();
  });
  it('название ограничено 60 символами', () => {
    const c = createCampaign({ config: COFFEE, cityId: 'pavlodar', role: 'ceo', mode: 'standard', name: 'А'.repeat(100), startup: defaultStartup(COFFEE) });
    expect(c.name.length).toBe(60);
  });
  it('импорт: корректный файл проходит, повреждённый — отклоняется', () => {
    const good = { ...emptySave(), campaigns: [step(newCampaign(COFFEE))] };
    expect(parseSave(JSON.stringify(good)).campaigns.length).toBe(1);
    expect(() => parseSave('{не json')).toThrow(/JSON/);
    expect(() => parseSave(JSON.stringify({ ...good, schemaVersion: 99 }))).toThrow(/версия/);
    const bad = JSON.parse(JSON.stringify(good));
    bad.campaigns[0].businessId = 'casino';
    expect(() => parseSave(JSON.stringify(bad))).toThrow(/бизнес/);
    const bad2 = JSON.parse(JSON.stringify(good));
    bad2.campaigns[0].branches[0].pendingDecision.team = 'huge';
    expect(() => parseSave(JSON.stringify(bad2))).toThrow();
    expect(() => parseSave('x'.repeat(2_000_001))).toThrow(/большой/);
  });
});
