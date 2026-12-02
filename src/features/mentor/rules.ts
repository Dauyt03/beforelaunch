import type { BusinessConfig, Campaign, Branch, Decision, MonthResult, Role } from '../../engine/types';
import { forecastMonth } from '../../engine/calculateMonth';
import { eventForMonth } from '../../engine/eventSchedule';
import { dayOfMonth, monthOf, streakFor, TOTAL_DAYS } from '../../engine/day';
import { fmtMoney, fmtNum, fmtPct, fmtNum1 } from '../../engine/util';
import { unitWord } from '../../data/businesses';

export interface Tip {
  id: string;
  level: 'info' | 'warn' | 'good';
  title: string;
  what: string;
  why: string;
  check: string;
  alt: string;
  roles: Role[];
}

/**
 * Наставник P0: правила, а не искусственный интеллект.
 * Все числа берутся из текущего состояния модели.
 */
export function mentorTips(cfg: BusinessConfig, c: Campaign, b: Branch, draft: Decision): Tip[] {
  const tips: Tip[] = [];
  const u = (n: number) => `${fmtNum(n)} ${unitWord(cfg, n)}`;
  const last: MonthResult | undefined = b.history[b.history.length - 1];
  const active = b.state.status === 'active';
  const month = monthOf(Math.min(b.state.day, TOTAL_DAYS));
  // Наставник смотрит на прогноз полного месяца при текущих решениях (аналитическая модель)
  const monthState = { month, cash: b.state.cash, reputation: b.state.reputation, deposit: b.state.deposit, status: 'active' as const };
  const known = c.mode === 'tutorial' ? eventForMonth(c.schedule, month) : null;
  const fc = active ? forecastMonth(cfg, monthState, draft, c.startup, known).base : null;
  const streak = active ? streakFor(c, b.state.day) : null;
  if (streak) {
    tips.push(
      streak.tone === 'down'
        ? {
            id: 'streak_down',
            level: 'warn',
            title: 'Идёт полоса спада',
            what: `Дни ${dayOfMonth(streak.from)}–${dayOfMonth(streak.until)} месяца ${month}: спрос ×${streak.demandFactor}.`,
            why: 'Постоянные расходы (аренда, зарплаты) не уменьшаются вместе со спросом, поэтому в спад дни часто убыточны.',
            check: 'Резерв денег и сколько дней вы можете работать в минус.',
            alt: 'Решите: переждать спад или менять расходы. Сравните оба пути через Time Machine.',
            roles: ['cfo', 'ceo'],
          }
        : {
            id: 'streak_up',
            level: 'good',
            title: 'Идёт полоса подъёма',
            what: `Дни ${dayOfMonth(streak.from)}–${dayOfMonth(streak.until)} месяца ${month}: спрос ×${streak.demandFactor}.`,
            why: 'В подъём важно, хватает ли мощности: спрос сверх мощности не превращается в выручку.',
            check: 'Неудовлетворённый спрос в итогах дня.',
            alt: 'Попробуйте расширенную команду на время подъёма и сравните прибыль.',
            roles: ['coo', 'cmo'],
          },
    );
  }

  if (fc) {
    // 1. Цена ниже переменной себестоимости
    if (draft.price <= fc.unitCost) {
      tips.push({
        id: 'negative_margin',
        level: 'warn',
        title: 'Каждая продажа в минус',
        what: `Цена ${fmtMoney(draft.price)} не выше себестоимости ${fmtMoney(fc.unitCost)}.`,
        why: 'Если маржа на единицу отрицательная, рост продаж только увеличивает убыток.',
        check: 'Цену и уровень поставщика.',
        alt: 'Сравните прогноз при цене выше себестоимости или с другим поставщиком.',
        roles: ['cfo', 'product'],
      });
    }
    // 2. Резерв меньше двух месяцев постоянных расходов
    const twoMonths = fc.fixedCost * 2;
    if (b.state.cash < twoMonths) {
      tips.push({
        id: 'low_reserve',
        level: 'warn',
        title: 'Тонкий резерв',
        what: `Доступно ${fmtMoney(b.state.cash)}, а постоянные расходы — ${fmtMoney(fc.fixedCost)} в месяц.`,
        why: 'Учебная эвристика: резерв меньше двух месяцев постоянных расходов оставляет мало места для одного плохого месяца. Это не универсальная норма.',
        check: 'Постоянные расходы: команду, маркетинг, аренду.',
        alt: 'Сравните ветку с более лёгкой структурой расходов через Time Machine.',
        roles: ['cfo', 'ceo'],
      });
    }
    // 3. Спрос выше мощности
    if (fc.demand > fc.capacity) {
      tips.push({
        id: 'capacity',
        level: 'info',
        title: 'Спрос больше мощности',
        what: `Ожидаемый спрос ~${u(fc.demand)}, мощность — ${u(fc.capacity)}.`,
        why: `Примерно ${u(fc.demand - fc.capacity)} не будут обслужены: выручка за них не начисляется, а перегрузка выше 90% снижает репутацию.`,
        check: 'Размер команды и цену.',
        alt: 'Попробуйте расширенную команду или более высокую цену и сравните прибыль.',
        roles: ['coo', 'hr'],
      });
    }
    // Бизнес-специфичные подсказки
    if (cfg.id === 'coffee') {
      if (fc.load > 0.85 && fc.demand <= fc.capacity)
        tips.push({
          id: 'coffee_queue',
          level: 'info',
          title: 'Очередь в часы пик',
          what: `Загрузка по прогнозу ${fmtPct(fc.load * 100)}.`,
          why: 'Когда бариста работают почти на пределе, любой всплеск спроса превращается в очередь и потерянных гостей.',
          check: 'Запас мощности команды.',
          alt: 'Сравните стандартную и расширенную команду в месяц позитивного спроса.',
          roles: ['coo', 'hr'],
        });
      if (draft.supplier === 'economy')
        tips.push({
          id: 'coffee_beans',
          level: 'info',
          title: 'Дешёвое зерно',
          what: `Себестоимость чашки ${fmtMoney(fc.unitCost)} вместо ${fmtMoney(cfg.referenceUnitCost)}, но репутация −2 каждый месяц.`,
          why: 'Репутация влияет на спрос со следующего месяца: экономия сегодня может стоить гостей завтра.',
          check: 'Репутацию по месяцам.',
          alt: 'Проверьте ветку со стандартным поставщиком.',
          roles: ['coo', 'product'],
        });
      if (c.startup.location === 'economy')
        tips.push({
          id: 'coffee_location',
          level: 'info',
          title: 'Дешёвая локация',
          what: `Аренда ${fmtMoney(cfg.location.economy.rent)}, но базовый спрос ×0.80.`,
          why: 'Для кофейни локация — источник спроса, а не только расход.',
          check: 'Точку безубыточности при меньшем потоке.',
          alt: 'Начните новую попытку со стандартной локацией и сравните.',
          roles: ['ceo', 'cmo'],
        });
    }
    if (cfg.id === 'ecommerce') {
      const unitMarginPct = ((draft.price - fc.unitCost) / draft.price) * 100;
      if (draft.marketing === 'boost' && unitMarginPct < 40)
        tips.push({
          id: 'eco_ads',
          level: 'warn',
          title: 'Реклама приносит заказы, но маржа низкая',
          what: `Наценка ${fmtPct(unitMarginPct)} от цены, а усиленная реклама стоит ${fmtMoney(cfg.marketing.boost.spend)}.`,
          why: 'Дополнительные заказы должны окупить рекламу своей маржой, иначе реклама «покупает» убыток.',
          check: 'Маржу на заказ × дополнительные заказы против стоимости рекламы.',
          alt: 'Сравните базовый и усиленный маркетинг в двух ветках.',
          roles: ['cmo', 'cfo'],
        });
      if (draft.price !== cfg.basePrice)
        tips.push({
          id: 'eco_elastic',
          level: 'info',
          title: 'Покупатели чувствительны к цене',
          what: `Эластичность в модели ${cfg.elasticity}: при изменении цены на 10% спрос меняется примерно на ${fmtNum1(cfg.elasticity * 10)}%.`,
          why: 'В интернете легко сравнить цены, поэтому спрос реагирует сильнее, чем в кофейне.',
          check: 'Выручку и прибыль, а не только количество заказов.',
          alt: 'Попробуйте шаг цены вверх и вниз в разных ветках.',
          roles: ['cmo', 'product'],
        });
      tips.push({
        id: 'eco_returns',
        level: 'info',
        title: 'Возвраты и доставка',
        what: `В себестоимости ${fmtMoney(fc.unitCost)} уже условно учтены закупка и доставка.`,
        why: 'Волна возвратов в модели — расход 10% выручки месяца. Реальный учёт возвратов и склада сложнее.',
        check: 'Качество поставщика и долю возвратов.',
        alt: 'Сравните эконом- и стандартного поставщика.',
        roles: ['coo'],
      });
    }
    if (cfg.id === 'studio') {
      if (fc.demand >= fc.capacity)
        tips.push({
          id: 'studio_overload',
          level: 'warn',
          title: 'Команда не успевает',
          what: `Заявок ~${u(fc.demand)}, а команда тянет ${u(fc.capacity)}.`,
          why: 'Перегрузка выше 90% снижает репутацию, а проекты сверх мощности не оплачиваются.',
          check: 'Размер команды и уровень подрядчика.',
          alt: 'Сравните расширенную команду и более высокую цену проекта.',
          roles: ['hr', 'coo'],
        });
      if (draft.supplier === 'economy')
        tips.push({
          id: 'studio_contractor',
          level: 'info',
          title: 'Дешёвый фрилансер',
          what: `Себестоимость проекта ${fmtMoney(fc.unitCost)}, репутация −2 в месяц.`,
          why: 'В студии репутация — это повторные заказы и рекомендации.',
          check: 'Репутацию и спрос в следующих месяцах.',
          alt: 'Проверьте ветку с проверенным подрядчиком.',
          roles: ['coo', 'product'],
        });
      tips.push({
        id: 'studio_check',
        level: 'info',
        title: 'Высокий чек — мало клиентов',
        what: `Один проект — ${fmtMoney(draft.price)}. Разница в 1–2 проекта меняет месяц.`,
        why: 'Когда клиентов мало, каждый потерянный клиент заметно бьёт по выручке.',
        check: 'Точку безубыточности в проектах.',
        alt: 'Сравните, сколько проектов нужно при разной команде.',
        roles: ['cfo', 'ceo'],
      });
    }
  }

  if (last) {
    // 4. Убыток при положительной марже
    if (last.operatingProfit < 0 && last.breakEvenUnits !== null) {
      tips.push({
        id: 'below_breakeven',
        level: 'warn',
        title: 'Продаж меньше точки безубыточности',
        what: `В месяце ${last.month} продано ${u(last.sold)}, а для безубыточности нужно ${u(last.breakEvenUnits)}.`,
        why: `Маржа на единицу ${fmtMoney(last.price - last.unitCost)} положительная, но её не хватило, чтобы покрыть постоянные расходы ${fmtMoney(last.fixedCost + last.eventExpense + last.trainingExpense)}.`,
        check: 'Постоянные расходы и спрос.',
        alt: 'Вернитесь к этому месяцу и попробуйте другую структуру расходов.',
        roles: ['cfo', 'ceo'],
      });
    }
    // 5. Несколько убыточных месяцев
    const losses = b.history.filter((r) => r.operatingProfit < 0);
    if (losses.length >= 2) {
      const burned = losses.reduce((a, r) => a - r.operatingProfit, 0);
      tips.push({
        id: 'cash_burn',
        level: 'warn',
        title: 'Наличность тает',
        what: `Убыточных месяцев: ${losses.length}, суммарно сожжено ${fmtMoney(burned)}.`,
        why: last.runwayMonths !== null && last.runwayMonths > 0
          ? `При последнем темпе убытка денег хватит примерно на ${fmtNum1(last.runwayMonths)} мес.`
          : 'Каждый убыточный месяц уменьшает запас прочности.',
        check: 'Минимальный остаток и худший месяц в отчёте.',
        alt: 'Сравните ветки на экране Time Machine.',
        roles: ['cfo', 'ceo'],
      });
    }
    // 6. Прибыль есть, а денег меньше стартового капитала
    if (b.history.length === 1 && last.operatingProfit > 0) {
      tips.push({
        id: 'profit_vs_cash',
        level: 'good',
        title: 'Прибыль ≠ деньги',
        what: `Месяц принёс ${fmtMoney(last.operatingProfit)} операционной прибыли, но из бюджета ${fmtMoney(c.startup.budget)} на счету ${fmtMoney(last.cashEnd)}.`,
        why: `Запуск (оборудование, ремонт, депозит, стартовая реклама) забрал ${fmtMoney(c.startup.budget - c.initialCash)}. Прибыль окупает его постепенно.`,
        check: 'Сколько месяцев нужно, чтобы вернуть вложения при такой прибыли.',
        alt: 'Посмотрите график денег в отчёте.',
        roles: ['cfo'],
      });
    }
    // 7. Перегрузка
    if (last.reputationParts.service < 0) {
      tips.push({
        id: 'overload',
        level: 'warn',
        title: 'Перегрузка команды',
        what: `Загрузка в месяце ${last.month} — ${fmtPct(last.load * 100)}.`,
        why: 'В модели загрузка выше 90% снижает репутацию на 3: дольше ждать, больше ошибок.',
        check: 'Команду, обучение и цену.',
        alt: 'Попробуйте расширенную команду или обучение.',
        roles: ['hr', 'coo'],
      });
    }
  }

  if (!tips.length) {
    tips.push({
      id: 'steady',
      level: 'good',
      title: 'Явных рисков по правилам не видно',
      what: 'Цена выше себестоимости, резерв и мощность в пределах.',
      why: 'Это не значит, что решение «правильное» — у каждого варианта есть компромиссы.',
      check: 'Как изменится прогноз, если поменять один параметр.',
      alt: 'Создайте альтернативную ветку и сравните.',
      roles: ['ceo'],
    });
  }

  // Фокус роли — вверх списка, без скрытых бонусов
  return tips.sort((a, b2) => Number(b2.roles.includes(c.role)) - Number(a.roles.includes(c.role)));
}

/** Объяснения отчёта месяца: «что произошло → почему». */
export function explainMonth(cfg: BusinessConfig, r: MonthResult, eventTitle: string | null): string[] {
  const u = (n: number) => `${fmtNum(n)} ${unitWord(cfg, n)}`;
  const out: string[] = [];
  for (const id of r.explanationIds) {
    if (id.startsWith('event:') && eventTitle) out.push(`Событие «${eventTitle}» изменило условия месяца — оно одинаково для всех веток.`);
    if (id === 'capacity_limited') out.push(`Спрос ${u(r.demand)} превысил мощность ${u(r.capacity)}: ${u(r.unmetDemand)} не обслужено, выручка за них не начислена.`);
    if (id === 'negative_unit_margin') out.push(`Цена ${fmtMoney(r.price)} не покрывает себестоимость ${fmtMoney(r.unitCost)} — точка безубыточности недостижима.`);
    if (id === 'below_breakeven') out.push(`Продано ${u(r.sold)} при точке безубыточности ${u(r.breakEvenUnits ?? 0)} — поэтому убыток.`);
    if (id === 'above_breakeven') out.push(`Продано ${u(r.sold)}, точка безубыточности — ${u(r.breakEvenUnits ?? 0)}: маржа покрыла постоянные расходы.`);
    if (id === 'overload') out.push(`Загрузка ${fmtPct(r.load * 100)} выше 90% — репутация −3 со следующего месяца.`);
    if (id === 'reputation_up') out.push(`Репутация выросла: ${r.reputationBefore} → ${r.reputationAfter} (действует со следующего месяца).`);
    if (id === 'reputation_down') out.push(`Репутация снизилась: ${r.reputationBefore} → ${r.reputationAfter} (действует со следующего месяца).`);
    if (id === 'cash_shortfall') out.push('Денег не хватило: виртуальный дефицит финансирования. Это не настоящий долг — вернитесь к прошлому решению и попробуйте иначе.');
    if (id === 'launch_marketing') out.push(`Стартовая реклама изменила спрос первого месяца (множитель маркетинга ×${fmtNum1(r.factors.marketing)}).`);
  }
  return out;
}
