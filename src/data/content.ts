import type { BusinessId, Decision, Role, StartupPlan, Team, Tier, Branch, BusinessConfig } from '../engine/types';

// ---------- Диалоги с вымышленными персонажами (кнопочные, без внешнего AI) ----------

export interface DialogOption {
  id: string;
  text: string;
  reply: string;
  effect: Partial<Pick<Decision, 'supplier' | 'training' | 'team'>>;
  consequence: string;
}
export interface DialogSpec {
  id: 'supplier' | 'complaint';
  npc: string;
  npcRole: string;
  intro: string;
  options: DialogOption[];
}

const sup = (t: Tier) => ({ supplier: t });
const team = (t: Team) => ({ team: t });

export const DIALOGS: Record<BusinessId, DialogSpec[]> = {
  coffee: [
    {
      id: 'supplier',
      npc: 'Арман',
      npcRole: 'вымышленный поставщик зерна',
      intro: 'Добрый день! Есть три варианта поставки на этот месяц: дешёвая смесь, стандартная арабика и спешелти. Что берёте?',
      options: [
        { id: 'eco', text: 'Давайте подешевле — каждый тенге на счету.', reply: 'Понял. Смесь дешевле на 12%, но гости могут заметить разницу во вкусе.', effect: sup('economy'), consequence: 'Себестоимость ×0.88, репутация −2/мес.' },
        { id: 'std', text: 'Стандартная арабика, как обычно.', reply: 'Хороший баланс цены и вкуса. Привезу во вторник.', effect: sup('standard'), consequence: 'Базовая себестоимость, репутация без изменений.' },
        { id: 'prem', text: 'Хочу спешелти — пусть о нас говорят.', reply: 'Отличный выбор для постоянных гостей, но дороже на 12%.', effect: sup('premium'), consequence: 'Себестоимость ×1.12, репутация +2/мес.' },
      ],
    },
    {
      id: 'complaint',
      npc: 'Гость Дана',
      npcRole: 'вымышленный клиент',
      intro: 'Я ждала свой латте 15 минут, очередь до двери. Я больше не успеваю к вам утром.',
      options: [
        { id: 'train', text: 'Проведём обучение бариста по скорости и стандартам.', reply: 'Хорошо, загляну через пару недель.', effect: { training: true }, consequence: 'Разовый расход на обучение, репутация +2.' },
        { id: 'keep', text: 'Извините, у нас час пик — процессы пока не меняем.', reply: 'Понятно… посмотрим.', effect: {}, consequence: 'Без расходов; при перегрузке репутация продолжит падать.' },
        { id: 'team', text: 'Выведем ещё бариста в утреннюю смену.', reply: 'Отлично, это решит проблему с очередью!', effect: team('large'), consequence: 'Расширенная команда: больше мощность, выше зарплаты.' },
      ],
    },
  ],
  ecommerce: [
    {
      id: 'supplier',
      npc: 'Ерлан',
      npcRole: 'вымышленный поставщик товаров',
      intro: 'Могу дать партию дешевле, но без проверки качества. Или стандарт с выборочной проверкой, или премиум с гарантией.',
      options: [
        { id: 'eco', text: 'Берём дешевле, проверим сами.', reply: 'Цена хорошая, но брак возможен — возвраты будут на вас.', effect: sup('economy'), consequence: 'Себестоимость ×0.88, репутация −2/мес.' },
        { id: 'std', text: 'Стандарт с выборочной проверкой.', reply: 'Договорились, как в прошлый раз.', effect: sup('standard'), consequence: 'Базовая себестоимость.' },
        { id: 'prem', text: 'Премиум с гарантией качества.', reply: 'Дороже, зато отзывы будут хорошие.', effect: sup('premium'), consequence: 'Себестоимость ×1.12, репутация +2/мес.' },
      ],
    },
    {
      id: 'complaint',
      npc: 'Покупатель Асель',
      npcRole: 'вымышленный клиент',
      intro: 'Заказ пришёл с опозданием на 4 дня и помятой коробкой. Хочу вернуть товар.',
      options: [
        { id: 'train', text: 'Обучим упаковщика и обновим стандарт упаковки.', reply: 'Спасибо, что не отмахнулись.', effect: { training: true }, consequence: 'Разовый расход на обучение, репутация +2.' },
        { id: 'keep', text: 'Оформим возврат, процессы не меняем.', reply: 'Хорошо, но больше не закажу.', effect: {}, consequence: 'Без расходов; риск возвратов остаётся.' },
        { id: 'team', text: 'Наймём второго упаковщика, чтобы успевать.', reply: 'Звучит надёжно.', effect: team('large'), consequence: 'Расширенная команда: больше мощность, выше зарплаты.' },
      ],
    },
  ],
  studio: [
    {
      id: 'supplier',
      npc: 'Мадина',
      npcRole: 'вымышленный подрядчик-разработчик',
      intro: 'Могу взять вёрстку ваших проектов. Есть джуниор-фрилансер подешевле, я сама или моя команда с тестированием.',
      options: [
        { id: 'eco', text: 'Джуниор подешевле.', reply: 'Окей, но сроки и качество будут плавать.', effect: sup('economy'), consequence: 'Себестоимость ×0.88, репутация −2/мес.' },
        { id: 'std', text: 'Работаем с вами напрямую.', reply: 'Отлично, как обычно.', effect: sup('standard'), consequence: 'Базовая себестоимость.' },
        { id: 'prem', text: 'Нужна команда с тестированием.', reply: 'Дороже, но клиенты будут довольны.', effect: sup('premium'), consequence: 'Себестоимость ×1.12, репутация +2/мес.' },
      ],
    },
    {
      id: 'complaint',
      npc: 'Клиент Тимур',
      npcRole: 'вымышленный клиент',
      intro: 'Мы ждём макеты уже неделю сверх срока. Если так и дальше, будем искать другую студию.',
      options: [
        { id: 'train', text: 'Внедрим планирование и обучим команду оценке сроков.', reply: 'Хорошо, дайте новый срок и держите его.', effect: { training: true }, consequence: 'Разовый расход на обучение, репутация +2.' },
        { id: 'keep', text: 'Извинимся, но процесс оставим как есть.', reply: 'Понятно. Подумаем.', effect: {}, consequence: 'Без расходов; при перегрузке репутация продолжит падать.' },
        { id: 'team', text: 'Расширим команду, чтобы не срывать сроки.', reply: 'Это серьёзный подход.', effect: team('large'), consequence: 'Расширенная команда: больше мощность, выше зарплаты.' },
      ],
    },
  ],
};

// ---------- Контрольные вопросы (проверяются по ключу) ----------

export interface Quiz {
  id: string;
  question: string;
  options: string[];
  correct: number;
  explanation: string;
}

export const QUIZZES: Record<string, Quiz> = {
  q_revenue_profit: {
    id: 'q_revenue_profit',
    question: 'Выручка за месяц 1 620 000 ₸, операционная прибыль 103 000 ₸. Почему они так отличаются?',
    options: [
      'Выручка — все деньги от продаж, а прибыль остаётся после переменных и постоянных расходов',
      'Это ошибка расчёта: прибыль должна быть равна выручке',
      'Разница — налоги, которые модель списала автоматически',
    ],
    correct: 0,
    explanation: 'Выручка — это оборот. Из неё оплачиваются ингредиенты, аренда, зарплаты и прочее. Налоги в P0 не моделируются.',
  },
  q_cashflow: {
    id: 'q_cashflow',
    question: 'Месяц прибыльный, но денег на счету меньше стартового бюджета. Почему?',
    options: [
      'Прибыль в модели фиктивная',
      'Часть бюджета ушла на запуск: оборудование, ремонт, депозит — их окупает прибыль постепенно',
      'Деньги списал банк',
    ],
    correct: 1,
    explanation: 'Денежный поток включает вложения в запуск. Прибыль одного месяца не возвращает их сразу.',
  },
  q_price_demand: {
    id: 'q_price_demand',
    question: 'Что происходит со спросом в модели, если поднять цену выше базовой?',
    options: ['Спрос растёт', 'Спрос снижается в зависимости от эластичности', 'Спрос не меняется'],
    correct: 1,
    explanation: 'priceFactor = 1 − эластичность × (цена/база − 1). Чем выше эластичность, тем сильнее падение.',
  },
  q_orders_change: {
    id: 'q_orders_change',
    question: 'В месяце 2 продаж стало меньше при тех же решениях. Что из этого может быть причиной в модели?',
    options: ['Внешнее событие снизило спрос', 'Наставник наказал игрока', 'Случайный бонус конкурента'],
    correct: 0,
    explanation: 'События задаются расписанием и одинаковы для всех веток. Модель не подстраивает события, чтобы наказать игрока.',
  },
  q_overload: {
    id: 'q_overload',
    question: 'Загрузка команды 98%. Что это означает в модели?',
    options: [
      'Всё отлично — максимум эффективности, без последствий',
      'Команда на пределе: репутация снизится на 3, а новый всплеск спроса не будет обслужен',
      'Зарплаты автоматически вырастут',
    ],
    correct: 1,
    explanation: 'Загрузка выше 90% снижает репутацию; спрос сверх мощности теряется.',
  },
  q_supplier_tradeoff: {
    id: 'q_supplier_tradeoff',
    question: 'Эконом-поставщик снижает себестоимость на 12%. Какой компромисс?',
    options: ['Никакого — это всегда выгодно', 'Репутация падает на 2 в месяц, что со временем снижает спрос', 'Растёт аренда'],
    correct: 1,
    explanation: 'Качество влияет на репутацию, а репутация — на спрос следующих месяцев.',
  },
  q_reserve: {
    id: 'q_reserve',
    question: 'Зачем держать денежный резерв после запуска?',
    options: [
      'Чтобы пережить плохие месяцы и разовые расходы, не уходя в дефицит',
      'Резерв не нужен, если план прибыльный',
      'Резерв — это отдельный расход, который уменьшает прибыль',
    ],
    correct: 0,
    explanation: 'Резерв — часть свободных денег, а не расход. Он даёт время отреагировать на кризис.',
  },
  q_branches: {
    id: 'q_branches',
    question: 'Альтернативная ветка закончила с бо́льшим остатком. Это доказывает, что решение лучше?',
    options: [
      'Да, всегда',
      'Не обязательно: улучшение одного показателя может ухудшить другой (мощность, репутация), и это учебная модель',
      'Нет, ветки нельзя сравнивать',
    ],
    correct: 1,
    explanation: 'Сравнивайте несколько показателей и помните о допущениях модели.',
  },
};

export function breakevenQuiz(cfg: BusinessConfig, branch: Branch): Quiz | null {
  const r = branch.history.find((h) => h.breakEvenUnits !== null && h.eventExpense === 0 && h.trainingExpense === 0);
  if (!r || r.breakEvenUnits === null) return null;
  const be = r.breakEvenUnits;
  const unitMargin = r.price - r.unitCost;
  const opts = [be, Math.max(1, Math.round(be * 0.7)), Math.ceil(r.fixedCost / r.price)];
  const uniq = Array.from(new Set(opts));
  while (uniq.length < 3) uniq.push(uniq[uniq.length - 1] + Math.max(1, Math.round(be * 0.15)));
  const order = [uniq[1], uniq[0], uniq[2]];
  return {
    id: 'q_breakeven',
    question: `Месяц ${r.month}: постоянные расходы ${r.fixedCost.toLocaleString('ru-KZ')} ₸, цена ${r.price.toLocaleString('ru-KZ')} ₸, себестоимость ${r.unitCost.toLocaleString('ru-KZ')} ₸. Сколько ${cfg.unit.many} нужно для безубыточности?`,
    options: order.map((n) => `${n.toLocaleString('ru-KZ')} ${cfg.unit.many}`),
    correct: 1,
    explanation: `Постоянные расходы / (цена − себестоимость) = ${r.fixedCost.toLocaleString('ru-KZ')} / ${unitMargin.toLocaleString('ru-KZ')} ≈ ${be.toLocaleString('ru-KZ')} (округляем вверх). Деление на цену без вычета себестоимости даёт ошибку.`,
  };
}

// ---------- Founder Passport ----------

export interface Criterion {
  id: string;
  label: string;
  how: string;
}
export interface Skill {
  id: string;
  name: string;
  criteria: Criterion[];
  advice: string;
}

export const SKILLS: Skill[] = [
  {
    id: 'finance',
    name: 'Финансы',
    advice: 'Посчитайте точку безубыточности вручную и сверьте с отчётом.',
    criteria: [
      { id: 'f_budget', label: 'Собран допустимый бюджет запуска', how: 'Создайте кампанию, в которой запуск помещается в бюджет' },
      { id: 'f_breakeven', label: 'Правильный ответ о безубыточности', how: 'Вопрос в отчёте кампании' },
      { id: 'f_cashflow', label: 'Открыт отчёт и пройден вопрос о денежном потоке', how: 'Вопрос в отчёте кампании' },
    ],
  },
  {
    id: 'marketing',
    name: 'Маркетинг',
    advice: 'Сравните две ветки, отличающиеся только маркетингом или ценой.',
    criteria: [
      { id: 'm_compare', label: 'Сравнены две маркетинговые стратегии', how: 'Ветки с разным маркетингом или ценой в одном месяце' },
      { id: 'm_price', label: 'Ответ о цене и спросе', how: 'Вопрос в отчёте' },
      { id: 'm_orders', label: 'Объяснено изменение числа заказов', how: 'Вопрос в отчёте' },
    ],
  },
  {
    id: 'people',
    name: 'Управление людьми',
    advice: 'Следите за загрузкой выше 90% и стоимостью команды.',
    criteria: [
      { id: 'p_overload', label: 'Распознана перегрузка', how: 'Вопрос в отчёте' },
      { id: 'p_team', label: 'Сопоставлены стоимость команды и мощность', how: 'Ветки с разным размером команды в одном месяце' },
      { id: 'p_dialog', label: 'Пройден диалог с клиентом', how: 'Диалог в игре' },
    ],
  },
  {
    id: 'operations',
    name: 'Операции',
    advice: 'Проверьте, как поставщик влияет на репутацию через несколько месяцев.',
    criteria: [
      { id: 'o_supplier', label: 'Выбран пакет поставщика в диалоге', how: 'Диалог с поставщиком' },
      { id: 'o_tradeoff', label: 'Определён компромисс себестоимости и качества', how: 'Вопрос в отчёте' },
      { id: 'o_disruption', label: 'Разобран сбой', how: 'Пройдите месяц с поломкой/сбоем и откройте отчёт месяца' },
    ],
  },
  {
    id: 'risk',
    name: 'Риски',
    advice: 'Сравните резерв с двумя месяцами постоянных расходов.',
    criteria: [
      { id: 'r_reserve', label: 'Рассмотрен резерв', how: 'Вопрос о резерве в отчёте' },
      { id: 'r_crisis', label: 'Завершён кризисный месяц', how: 'Пройдите месяц с негативным событием' },
      { id: 'r_branches', label: 'Сопоставлены две ветки', how: 'Откройте сравнение двух рассчитанных веток' },
    ],
  },
  {
    id: 'strategy',
    name: 'Стратегия',
    advice: 'Пройдите всю кампанию и составьте план реальных проверок.',
    criteria: [
      { id: 's_campaign', label: 'Пройдена кампания (6 месяцев)', how: 'Завершите 6 месяцев в любой ветке' },
      { id: 's_tradeoff', label: 'Объяснён компромисс веток', how: 'Вопрос в отчёте' },
      { id: 's_plan', label: 'Составлен план проверок', how: 'Отметьте 3+ пункта чек-листа в отчёте' },
    ],
  },
];

export const QUIZ_CRITERION: Record<string, string> = {
  q_breakeven: 'f_breakeven',
  q_cashflow: 'f_cashflow',
  q_price_demand: 'm_price',
  q_orders_change: 'm_orders',
  q_overload: 'p_overload',
  q_supplier_tradeoff: 'o_tradeoff',
  q_reserve: 'r_reserve',
  q_branches: 's_tradeoff',
  q_revenue_profit: 'f_cashflow',
};

// ---------- Карьерные треки ----------

export const CAREERS: { role: Role; name: string; focus: string; missions: { title: string; criterionId: string }[] }[] = [
  { role: 'ceo', name: 'Founder / CEO', focus: 'Стратегия, приоритеты, распределение бюджета, решение кризисов.', missions: [{ title: 'Пройти кампанию до конца', criterionId: 's_campaign' }, { title: 'Пережить кризисный месяц', criterionId: 'r_crisis' }, { title: 'Сравнить две ветки', criterionId: 'r_branches' }] },
  { role: 'cfo', name: 'Finance / CFO', focus: 'Движение денег, маржа, точка безубыточности, резерв.', missions: [{ title: 'Рассчитать резерв', criterionId: 'r_reserve' }, { title: 'Определить точку безубыточности', criterionId: 'f_breakeven' }, { title: 'Объяснить прибыль и денежный поток', criterionId: 'f_cashflow' }] },
  { role: 'cmo', name: 'Marketing / CMO', focus: 'Аудитория, каналы рекламы, спрос, стоимость привлечения.', missions: [{ title: 'Сравнить эффективность двух стратегий', criterionId: 'm_compare' }, { title: 'Понять связь цены и спроса', criterionId: 'm_price' }] },
  { role: 'coo', name: 'Operations / COO', focus: 'Поставщики, процессы, качество, загрузка.', missions: [{ title: 'Выбрать поставщика', criterionId: 'o_supplier' }, { title: 'Разобрать сбой', criterionId: 'o_disruption' }] },
  { role: 'hr', name: 'People / HR', focus: 'Найм, обучение, нагрузка, справедливые условия.', missions: [{ title: 'Распознать перегрузку', criterionId: 'p_overload' }, { title: 'Сопоставить команду и мощность', criterionId: 'p_team' }, { title: 'Пройти диалог с клиентом', criterionId: 'p_dialog' }] },
  { role: 'product', name: 'Product & Sales', focus: 'Ценностное предложение, продукт, переговоры, продажи.', missions: [{ title: 'Договориться с поставщиком', criterionId: 'o_supplier' }, { title: 'Найти компромисс цены и качества', criterionId: 'o_tradeoff' }] },
];

// ---------- Учебные кейсы (синтетические) ----------

export interface CaseSpec {
  caseId: string;
  title: string;
  businessId: BusinessId;
  sourceType: 'synthetic';
  context: string;
  dilemma: string;
  mission: string;
  limitations: string;
  startup: Partial<StartupPlan>;
  decision: Partial<Decision>;
  version: string;
}

export const CASES: CaseSpec[] = [
  {
    caseId: 'case_coffee_renovation',
    title: 'Кофейня: слишком дорогой ремонт',
    businessId: 'coffee',
    sourceType: 'synthetic',
    context: 'Основатель выбрал центр города и премиальное оборудование, потратив большую часть бюджета 4 млн ₸ до открытия.',
    dilemma: 'Сохранить «красивый» запуск или оставить больше денег на первые месяцы?',
    mission: 'Найдите стартовую конфигурацию, при которой резерв покрывает хотя бы два месяца постоянных расходов, и пройдите кризис месяца 2.',
    limitations: 'Цифры учебные. Это не реальная история и не рекомендация по выбору помещения.',
    startup: { budget: 4_000_000, location: 'premium', equipment: 'premium', launchMarketing: 'basic' },
    decision: {},
    version: '1.0',
  },
  {
    caseId: 'case_shop_margin',
    title: 'Магазин: реклама приносит заказы, но низкая маржа',
    businessId: 'ecommerce',
    sourceType: 'synthetic',
    context: 'Магазин запустил усиленную рекламу и снизил цену, чтобы «набрать объём». Заказов много, денег — нет.',
    dilemma: 'Объём или маржа?',
    mission: 'Сравните ветку с низкой ценой и усиленной рекламой с веткой, где цена и реклама базовые.',
    limitations: 'Учебный сценарий. Склад и логистика упрощены.',
    startup: {},
    decision: { price: 9_000, marketing: 'boost' },
    version: '1.0',
  },
  {
    caseId: 'case_studio_overload',
    title: 'Студия: команда не успевает сдать проекты',
    businessId: 'studio',
    sourceType: 'synthetic',
    context: 'Маленькая команда взяла больше заказов, чем может выполнить, и использует дешёвых фрилансеров.',
    dilemma: 'Нанять, поднять цену или отказаться от части клиентов?',
    mission: 'Найдите вариант, при котором загрузка не выше 90%, а прибыль не хуже исходной.',
    limitations: 'Учебный сценарий. Сроки и неоплаченные счета не моделируются в P0.',
    startup: {},
    decision: { team: 'small', supplier: 'economy' },
    version: '1.0',
  },
];

// ---------- Глоссарий ----------

export const GLOSSARY: Record<string, { term: string; def: string }> = {
  revenue: { term: 'Выручка', def: 'Все деньги от продаж за месяц: проданные единицы × цена. Это ещё не прибыль.' },
  unitCost: { term: 'Себестоимость единицы', def: 'Переменные затраты на одну продажу: ингредиенты, закупка, подрядчик.' },
  fixed: { term: 'Постоянные расходы', def: 'Платятся независимо от продаж: аренда, зарплаты, маркетинг, коммунальные, прочие.' },
  variable: { term: 'Переменные расходы', def: 'Растут вместе с продажами: проданные единицы × себестоимость.' },
  margin: { term: 'Маржа', def: 'Доля операционной прибыли в выручке. На единицу — цена минус себестоимость.' },
  profit: { term: 'Операционная прибыль', def: 'Выручка − переменные − постоянные − разовые расходы. Упрощённый показатель, не бухгалтерская прибыль, без налогов.' },
  cashflow: { term: 'Денежный поток', def: 'Изменение денег на счету. Учитывает и прибыль, и вложения (оборудование, депозит).' },
  gap: { term: 'Кассовый разрыв', def: 'Момент, когда денег не хватает на обязательные платежи. В игре — «виртуальный дефицит», не настоящий долг.' },
  breakeven: { term: 'Точка безубыточности', def: 'Сколько единиц нужно продать, чтобы маржа покрыла постоянные расходы: постоянные / (цена − себестоимость).' },
  reserve: { term: 'Резерв', def: 'Свободные деньги после запуска. Не отдельный расход, а запас на плохие месяцы.' },
  load: { term: 'Загрузка', def: 'Проданные единицы / мощность. Выше 90% — перегрузка и снижение репутации.' },
  retention: { term: 'Удержание клиентов', def: 'Насколько клиенты возвращаются. В модели упрощённо отражено через репутацию.' },
  reputation: { term: 'Репутация', def: 'Показатель модели 0–100. Влияет на спрос со следующего месяца: 50 → ×1.0.' },
  runway: { term: 'Запас хода (runway)', def: 'На сколько месяцев хватит денег при текущем убытке.' },
  capacity: { term: 'Мощность', def: 'Сколько единиц можно обслужить за месяц при выбранной команде и оборудовании.' },
};

// ---------- Game to Reality: чек-лист ----------

export interface ChecklistItem {
  id: string;
  text: string;
  reason?: string;
}

export function buildChecklist(cfg: BusinessConfig, branches: Branch[]): ChecklistItem[] {
  const all = branches.flatMap((b) => b.history);
  const items: ChecklistItem[] = [
    { id: 'rent', text: `Проверить реальную стоимость: ${cfg.labels.rent.toLowerCase()} и условия договора` },
    { id: 'suppliers', text: `Сравнить минимум трёх реальных ${cfg.id === 'studio' ? 'подрядчиков' : 'поставщиков'} по цене и качеству` },
    { id: 'capex', text: `Уточнить первоначальные вложения: ${cfg.labels.equipment.toLowerCase()}, ${cfg.labels.setup.toLowerCase()}` },
    { id: 'demand', text: 'Оценить спрос через 10–15 интервью с потенциальными клиентами' },
    { id: 'legal', text: 'Узнать применимые требования, регистрацию и налоги у профильного специалиста (несовершеннолетним — вместе с доверенным взрослым)' },
    { id: 'scenarios', text: 'Просчитать минимум три сценария: базовый, плохой, хороший' },
    { id: 'mentor', text: 'Обсудить план с опытным предпринимателем или наставником' },
  ];
  if (all.some((r) => r.cashEnd < 0)) items.push({ id: 'shortfall', text: 'Пересчитать резерв: в симуляции денег не хватило', reason: 'Был дефицит' });
  if (all.some((r) => r.unmetDemand > 0)) items.push({ id: 'capacity', text: 'Проверить реальную пропускную способность в часы пик', reason: 'Был неудовлетворённый спрос' });
  if (all.some((r) => r.operatingProfit < 0)) items.push({ id: 'fixed', text: 'Найти, какие постоянные расходы можно сделать гибкими', reason: 'Были убыточные месяцы' });
  if (all.some((r) => r.marginPct !== null && r.marginPct < 5)) items.push({ id: 'margin', text: 'Проверить реальную наценку и себестоимость', reason: 'Низкая маржа' });
  if (all.some((r) => r.reputationParts.service < 0)) items.push({ id: 'load', text: 'Спланировать графики и нагрузку команды', reason: 'Была перегрузка' });
  return items;
}

export const MODEL_LIMITATIONS = [
  'Все цифры учебные и придуманы для демо; это не рыночная оценка и не финансовый прогноз.',
  'Налоги, НДС, амортизация, кредиты, дебиторская задолженность, возврат депозита и складской учёт не моделируются.',
  'Операционная прибыль — упрощённый показатель, не официальная бухгалтерская прибыль.',
  'Все доходы и расходы оплачиваются в том же месяце, кроме депозита.',
  'Цены и условия Павлодара, Астаны и Алматы не проверены: коэффициент города = 1.',
  'Спрос, качество и репутация — упрощённые показатели модели, а не поведение реальных людей.',
  'События задаются заранее известным расписанием и одинаковы для всех веток.',
];

export const DISCLAIMER = 'Учебная модель, не финансовый прогноз или гарантия. Проверьте исходные данные перед реальными решениями.';
