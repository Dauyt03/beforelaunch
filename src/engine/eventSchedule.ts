import type { BusinessConfig, BusinessId, EventKind, EventSpec, Mode } from './types';

type Text = { title: string; description: string };

const BASE: Record<EventKind, Omit<EventSpec, 'id' | 'month' | 'title' | 'description' | 'kind'>> = {
  demand_drop: { lesson: 'Резерв и гибкость расходов', positive: false, demandFactor: 0.7, costFactor: 1, capacityFactor: 1, additionalFixed: 0, rentExtraRate: 0, revenueExpenseRate: 0, reputationDelta: 0 },
  supplier_price: { lesson: 'Маржинальность и закупки', positive: false, demandFactor: 1, costFactor: 1.2, capacityFactor: 1, additionalFixed: 0, rentExtraRate: 0, revenueExpenseRate: 0, reputationDelta: 0 },
  rent_rise: { lesson: 'Постоянные расходы', positive: false, demandFactor: 1, costFactor: 1, capacityFactor: 1, additionalFixed: 0, rentExtraRate: 0.2, revenueExpenseRate: 0, reputationDelta: 0 },
  breakdown: { lesson: 'Подушка ликвидности', positive: false, demandFactor: 1, costFactor: 1, capacityFactor: 1, additionalFixed: 0, rentExtraRate: 0, revenueExpenseRate: 0, reputationDelta: 0 },
  demand_boost: { lesson: 'Мощность и качество', positive: true, demandFactor: 1.25, costFactor: 1, capacityFactor: 1, additionalFixed: 0, rentExtraRate: 0, revenueExpenseRate: 0, reputationDelta: 0 },
  supply_disruption: { lesson: 'Надёжность процессов', positive: false, demandFactor: 0.85, costFactor: 1, capacityFactor: 1, additionalFixed: 0, rentExtraRate: 0, revenueExpenseRate: 0, reputationDelta: -3 },
  staff_leave: { lesson: 'Планирование нагрузки', positive: false, demandFactor: 1, costFactor: 1, capacityFactor: 0.8, additionalFixed: 0, rentExtraRate: 0, revenueExpenseRate: 0, reputationDelta: 0 },
  returns: { lesson: 'Качество и удовлетворённость', positive: false, demandFactor: 1, costFactor: 1, capacityFactor: 1, additionalFixed: 0, rentExtraRate: 0, revenueExpenseRate: 0.1, reputationDelta: 0 },
};

const TEXT: Record<BusinessId, Record<EventKind, Text>> = {
  coffee: {
    demand_drop: { title: 'Падение спроса', description: 'Рядом открылась сетевая кофейня, и часть гостей ушла пробовать новое место. Спрос ×0.70 в этом месяце.' },
    supplier_price: { title: 'Подорожало зерно', description: 'Поставщик поднял цены на зерно и молоко. Себестоимость заказа ×1.20.' },
    rent_rise: { title: 'Доплата за аренду', description: 'Арендодатель выставил разовую доплату за коммунальное обслуживание здания: +20% аренды в этом месяце.' },
    breakdown: { title: 'Поломка кофемашины', description: 'Сломался бойлер кофемашины. Срочный ремонт — разовый расход.' },
    demand_boost: { title: 'Городской фестиваль', description: 'Рядом проходит фестиваль, гостей больше обычного. Спрос ×1.25.' },
    supply_disruption: { title: 'Срыв поставки молока', description: 'Молоко не привезли два дня, часть меню недоступна. Спрос ×0.85, репутация −3.' },
    staff_leave: { title: 'Бариста на больничном', description: 'Один из бариста на больничном (оплачиваемый период). Мощность ×0.80.' },
    returns: { title: 'Жалобы на напитки', description: 'Партия сиропа оказалась некачественной — пришлось переделывать напитки. Расход 10% выручки.' },
  },
  ecommerce: {
    demand_drop: { title: 'Сезонный спад', description: 'После праздников покупатели экономят, и маркетплейсы снизили трафик. Спрос ×0.70.' },
    supplier_price: { title: 'Поставщик поднял цены', description: 'Курс и логистика подорожали — закупка дороже. Себестоимость ×1.20.' },
    rent_rise: { title: 'Платформа повысила тариф', description: 'Сервис склада/платформы выставил разовую доплату: +20% к расходам на склад и сервисы.' },
    breakdown: { title: 'Сбой логистики', description: 'Курьерская служба потеряла партию посылок. Компенсации клиентам — разовый расход.' },
    demand_boost: { title: 'Распродажа на маркетплейсе', description: 'Ваш товар попал в подборку распродажи. Спрос ×1.25.' },
    supply_disruption: { title: 'Задержка поставки', description: 'Поставщик задержал товар, часть позиций без остатка. Спрос ×0.85, репутация −3.' },
    staff_leave: { title: 'Ушёл упаковщик', description: 'Упаковщик уволился в середине месяца, зарплата за период уже оплачена. Мощность ×0.80.' },
    returns: { title: 'Волна возвратов', description: 'Партия товара с браком: покупатели оформляют возвраты. Расход 10% выручки (условная компенсация, не полный логистический учёт).' },
  },
  studio: {
    demand_drop: { title: 'Клиенты урезали бюджеты', description: 'Двое постоянных клиентов заморозили маркетинг. Спрос на проекты ×0.70.' },
    supplier_price: { title: 'Подрядчики подняли ставки', description: 'Фрилансеры и подрядчики повысили ставки. Себестоимость проекта ×1.20.' },
    rent_rise: { title: 'Подорожал коворкинг', description: 'Коворкинг выставил разовую доплату: +20% к расходам на офис и сервисы.' },
    breakdown: { title: 'Срочная переделка проекта', description: 'Клиент не принял сайт — пришлось срочно переделать за свой счёт. Разовый расход.' },
    demand_boost: { title: 'Рекомендация от клиента', description: 'Довольный клиент порекомендовал студию партнёрам. Спрос ×1.25.' },
    supply_disruption: { title: 'Подрядчик сорвал сроки', description: 'Подрядчик не сдал часть работы вовремя. Спрос ×0.85, репутация −3.' },
    staff_leave: { title: 'Дизайнер ушёл в отпуск', description: 'Ведущий дизайнер в оплачиваемом отпуске. Мощность команды ×0.80.' },
    returns: { title: 'Правки сверх договора', description: 'Клиенты требуют бесплатных доработок. Расход 10% выручки.' },
  },
};

/** Демо-расписание (обучение и реалистичный режим): М1 — нет, М2 падение, М3 рост себестоимости, М4 позитив, М5 разовый сбой, М6 — нет. */
const DEMO_SCHEDULE: (EventKind | null)[] = [null, 'demand_drop', 'supplier_price', 'demand_boost', 'breakdown', null];

const CRASH_LAST: Record<BusinessId, EventKind> = {
  coffee: 'supply_disruption',
  ecommerce: 'returns',
  studio: 'staff_leave',
};

export function scheduleKinds(mode: Mode, businessId: BusinessId): (EventKind | null)[] {
  if (mode === 'crash') return [null, 'demand_drop', 'supplier_price', 'rent_rise', 'breakdown', CRASH_LAST[businessId]];
  return DEMO_SCHEDULE;
}

export function makeEvent(config: BusinessConfig, kind: EventKind, month: number): EventSpec {
  const t = TEXT[config.id][kind];
  const base = BASE[kind];
  return {
    ...base,
    id: `${kind}@m${month}`,
    kind,
    month,
    title: t.title,
    description: t.description,
    additionalFixed: kind === 'breakdown' ? config.oneOffIncident : base.additionalFixed,
  };
}

export function buildSchedule(config: BusinessConfig, mode: Mode): EventSpec[] {
  const kinds = scheduleKinds(mode, config.id);
  const out: EventSpec[] = [];
  kinds.forEach((k, i) => {
    if (k) out.push(makeEvent(config, k, i + 1));
  });
  return out;
}

export function eventForMonth(schedule: EventSpec[], month: number): EventSpec | null {
  const found = schedule.filter((e) => e.month === month);
  if (found.length > 1) throw new Error(`Два события в месяце ${month}`);
  return found[0] ?? null;
}

export const EVENT_LIBRARY: EventKind[] = Object.keys(BASE) as EventKind[];
export const eventText = (b: BusinessId, k: EventKind) => TEXT[b][k];
export const eventBase = (k: EventKind) => BASE[k];
