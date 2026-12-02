import type { BusinessConfig, BusinessId, CityId, Marketing, Team, Tier } from '../engine/types';

// ВНИМАНИЕ: все суммы учебные, придуманы для демо и не являются рыночной оценкой.

const SUPPLIER = (name: string): BusinessConfig['supplier'] => ({
  economy: { costFactor: 0.88, quality: -2, label: `Эконом-${name}`, note: 'Себестоимость ×0.88, репутация −2/мес.' },
  standard: { costFactor: 1, quality: 0, label: `Стандартный ${name}`, note: 'Базовая себестоимость, репутация без изменений' },
  premium: { costFactor: 1.12, quality: 2, label: `Премиум-${name}`, note: 'Себестоимость ×1.12, репутация +2/мес.' },
});

const r = Math.round;

/** Генерация пакетов по общим правилам §24 для направлений без явной таблицы пакетов. */
function generated(base: {
  rent: number;
  deposit: number;
  equipment: number;
  payroll: number;
  capacity: number;
  marketing: number;
}) {
  const cap = (v: number) => Math.max(1, Math.floor(v + 1e-9));
  const location: BusinessConfig['location'] = {
    economy: { rent: r(base.rent * 0.7), deposit: r(base.deposit * 0.7), demandFactor: 0.8, label: 'Эконом', note: 'Дешевле, спрос ×0.80' },
    standard: { rent: base.rent, deposit: base.deposit, demandFactor: 1, label: 'Стандарт', note: 'Базовые условия' },
    premium: { rent: r(base.rent * 1.5), deposit: r(base.deposit * 1.5), demandFactor: 1.2, label: 'Премиум', note: 'Дороже, спрос ×1.20' },
  };
  const equipment: BusinessConfig['equipment'] = {
    economy: { cost: r(base.equipment * 0.67), capacityMult: 0.8, label: 'Эконом', note: 'Мощность ×0.80' },
    standard: { cost: base.equipment, capacityMult: 1, label: 'Стандарт', note: 'Мощность ×1.00' },
    premium: { cost: r(base.equipment * 1.33), capacityMult: 1.15, label: 'Премиум', note: 'Мощность ×1.15' },
  };
  const team: BusinessConfig['team'] = {
    small: { payroll: r(base.payroll * 0.78), capacity: cap(base.capacity * 0.8), label: 'Маленькая', note: '' },
    standard: { payroll: base.payroll, capacity: base.capacity, label: 'Стандартная', note: '' },
    large: { payroll: r(base.payroll * 1.33), capacity: cap(base.capacity * 1.3), label: 'Расширенная', note: '' },
  };
  const marketing: BusinessConfig['marketing'] = {
    none: { spend: 0, lift: -0.12, label: 'Без рекламы', note: 'Спрос −12%' },
    basic: { spend: base.marketing, lift: 0, label: 'Базовый', note: 'Базовый спрос' },
    boost: { spend: r(base.marketing * 2.25), lift: 0.2, label: 'Усиленный', note: 'Спрос +20% (без гарантии продаж)' },
  };
  return { location, equipment, team, marketing };
}

export const COFFEE: BusinessConfig = {
  id: 'coffee',
  name: 'Кофейня',
  tagline: 'Главный демо-кейс',
  description: 'Небольшая кофейня: аренда, оборудование, бариста, ингредиенты, очередь в часы пик и постоянные гости.',
  teaches: ['Постоянные и переменные расходы', 'Точка безубыточности', 'Мощность и очередь'],
  level: 'Новичок',
  unit: { one: 'заказ', few: 'заказа', many: 'заказов' },
  labels: {
    location: 'Локация',
    rent: 'Аренда',
    equipment: 'Оборудование',
    setup: 'Ремонт',
    supplier: 'Поставщик зерна и молока',
    supplierShort: 'поставщик',
    utilities: 'Коммунальные',
    payroll: 'Зарплаты бариста',
    variable: 'Ингредиенты и упаковка',
  },
  defaultBudget: 5_000_000,
  setupCost: 700_000,
  launchMarketing: 100_000,
  baseDemand: 900,
  basePrice: 1_800,
  referenceUnitCost: 630,
  utilities: 70_000,
  otherFixed: 50_000,
  elasticity: 0.9,
  startReputation: 50,
  trainingCost: 60_000,
  oneOffIncident: 150_000,
  location: {
    economy: { rent: 210_000, deposit: 210_000, demandFactor: 0.8, label: 'Эконом', note: 'Спальный район: дешевле, спрос ×0.80' },
    standard: { rent: 300_000, deposit: 300_000, demandFactor: 1, label: 'Стандарт', note: 'Оживлённая улица: базовые условия' },
    premium: { rent: 450_000, deposit: 450_000, demandFactor: 1.2, label: 'Премиум', note: 'Центр: дороже, спрос ×1.20' },
  },
  equipment: {
    economy: { cost: 1_000_000, capacityMult: 0.8, label: 'Эконом', note: 'Б/у кофемашина, мощность ×0.80' },
    standard: { cost: 1_500_000, capacityMult: 1, label: 'Стандарт', note: 'Новая кофемашина, мощность ×1.00' },
    premium: { cost: 2_000_000, capacityMult: 1.15, label: 'Премиум', note: 'Две группы + кофемолки, мощность ×1.15' },
  },
  team: {
    small: { payroll: 350_000, capacity: 800, label: 'Маленькая', note: '' },
    standard: { payroll: 450_000, capacity: 1_000, label: 'Стандартная', note: '' },
    large: { payroll: 600_000, capacity: 1_300, label: 'Расширенная', note: '' },
  },
  marketing: {
    none: { spend: 0, lift: -0.12, label: 'Без рекламы', note: 'Спрос −12%' },
    basic: { spend: 80_000, lift: 0, label: 'Базовый', note: 'Соцсети и вывеска, базовый спрос' },
    boost: { spend: 180_000, lift: 0.2, label: 'Усиленный', note: 'Таргет и акции, спрос +20% (без гарантии)' },
  },
  supplier: SUPPLIER('поставщик'),
};

const ecomGen = generated({ rent: 100_000, deposit: 100_000, equipment: 400_000, payroll: 450_000, capacity: 350, marketing: 250_000 });

export const ECOMMERCE: BusinessConfig = {
  id: 'ecommerce',
  name: 'Интернет-магазин',
  tagline: 'Реклама, маржа, доставка',
  description: 'Онлайн-магазин товаров для дома: каталог, закупки у поставщиков, реклама, доставка и возвраты.',
  teaches: ['Маржа против объёма', 'Стоимость рекламы', 'Эластичность цены'],
  level: 'Новичок–средний',
  unit: { one: 'заказ', few: 'заказа', many: 'заказов' },
  labels: {
    location: 'Склад и сервисы',
    rent: 'Склад / сервисы',
    equipment: 'Техника и платформа',
    setup: 'Настройка магазина',
    supplier: 'Поставщик товаров',
    supplierShort: 'поставщик',
    utilities: 'ПО и связь',
    payroll: 'Зарплаты (менеджер, упаковщик)',
    variable: 'Закупка и доставка',
  },
  defaultBudget: 3_000_000,
  setupCost: 250_000,
  launchMarketing: 150_000,
  baseDemand: 300,
  basePrice: 12_000,
  referenceUnitCost: 7_000,
  utilities: 30_000,
  otherFixed: 70_000,
  elasticity: 1.1,
  startReputation: 50,
  trainingCost: 60_000,
  oneOffIncident: 90_000,
  ...ecomGen,
  location: {
    economy: { ...ecomGen.location.economy, note: 'Дешёвый склад на окраине и базовый тариф платформы: спрос ×0.80' },
    standard: { ...ecomGen.location.standard, note: 'Стандартный склад и тариф платформы' },
    premium: { ...ecomGen.location.premium, note: 'Пункт выдачи в центре и премиум-витрина: спрос ×1.20' },
  },
  supplier: SUPPLIER('поставщик'),
};

const studioGen = generated({ rent: 60_000, deposit: 0, equipment: 600_000, payroll: 650_000, capacity: 14, marketing: 100_000 });

export const STUDIO: BusinessConfig = {
  id: 'studio',
  name: 'Digital-студия',
  tagline: 'Проекты, загрузка, подрядчики',
  description: 'Студия дизайна, сайтов и SMM: клиенты, проекты, загрузка команды, подрядчики, сроки и качество.',
  teaches: ['Загрузка команды', 'Подрядчики и качество', 'Высокий чек — мало клиентов'],
  level: 'Средний',
  unit: { one: 'проект', few: 'проекта', many: 'проектов' },
  labels: {
    location: 'Офис / коворкинг',
    rent: 'Коворкинг и сервисы',
    equipment: 'Компьютеры и лицензии',
    setup: 'Настройка офиса',
    supplier: 'Подрядчик',
    supplierShort: 'подрядчик',
    utilities: 'ПО и подписки',
    payroll: 'Зарплаты основной команды',
    variable: 'Подрядчики и расходники',
  },
  defaultBudget: 2_000_000,
  setupCost: 100_000,
  launchMarketing: 80_000,
  baseDemand: 12,
  basePrice: 140_000,
  referenceUnitCost: 35_000,
  utilities: 60_000,
  otherFixed: 50_000,
  elasticity: 0.7,
  startReputation: 50,
  trainingCost: 40_000,
  oneOffIncident: 60_000,
  ...studioGen,
  location: {
    economy: { ...studioGen.location.economy, note: 'Удалённая работа + редкие встречи: спрос ×0.80' },
    standard: { ...studioGen.location.standard, note: 'Места в коворкинге' },
    premium: { ...studioGen.location.premium, note: 'Свой офис для встреч с клиентами: спрос ×1.20' },
  },
  supplier: {
    economy: { costFactor: 0.88, quality: -2, label: 'Дешёвый фрилансер', note: 'Себестоимость ×0.88, репутация −2/мес.' },
    standard: { costFactor: 1, quality: 0, label: 'Проверенный подрядчик', note: 'Базовая себестоимость' },
    premium: { costFactor: 1.12, quality: 2, label: 'Сильная команда подрядчика', note: 'Себестоимость ×1.12, репутация +2/мес.' },
  },
};

export const BUSINESSES: Record<BusinessId, BusinessConfig> = {
  coffee: COFFEE,
  ecommerce: ECOMMERCE,
  studio: STUDIO,
};

export const BUSINESS_LIST: BusinessConfig[] = [COFFEE, ECOMMERCE, STUDIO];

export const FUTURE_BUSINESSES = [
  { name: 'Пекарня', priority: 'P1', note: 'Сроки годности, потери сырья, предзаказы' },
  { name: 'Барбершоп / салон', priority: 'P1', note: 'Загрузка мастеров, запись, удержание' },
  { name: 'Ресторан', priority: 'P2', note: 'Меню, поставки, брони' },
  { name: 'IT/SaaS-стартап', priority: 'P2', note: 'MVP, подписка, churn, runway' },
  { name: 'Образовательный центр', priority: 'P2', note: 'Преподаватели, группы, набор' },
  { name: 'Производство', priority: 'P2', note: 'Оборудование, брак, логистика' },
];

export const CITIES: Record<CityId, { name: string; factor: number }> = {
  pavlodar: { name: 'Павлодар', factor: 1 },
  astana: { name: 'Астана', factor: 1 },
  almaty: { name: 'Алматы', factor: 1 },
};

export const TIERS: Tier[] = ['economy', 'standard', 'premium'];
export const TEAMS: Team[] = ['small', 'standard', 'large'];
export const MARKETINGS: Marketing[] = ['none', 'basic', 'boost'];

export const MODE_INFO = {
  tutorial: { name: 'Обучение', note: 'Подсказки наставника видны до решения; событие месяца объявляется заранее.' },
  standard: { name: 'Реалистичный учебный', note: 'Подсказки открываются по запросу; событие раскрывается после завершения месяца.' },
  crash: { name: 'Краш-тест', note: 'Заранее выбранное расписание тяжёлых событий почти каждый месяц.' },
} as const;

export const ROLE_INFO = {
  ceo: { name: 'Founder / CEO', note: 'Стратегия, приоритеты, бюджет, кризисы' },
  cfo: { name: 'Finance / CFO', note: 'Деньги, маржа, безубыточность, резерв' },
  cmo: { name: 'Marketing / CMO', note: 'Аудитория, реклама, спрос, цена' },
  coo: { name: 'Operations / COO', note: 'Поставщики, процессы, качество, загрузка' },
  hr: { name: 'People / HR', note: 'Команда, нагрузка, обучение' },
  product: { name: 'Product & Sales', note: 'Ценность, продукт, переговоры, продажи' },
} as const;

export const unitWord = (cfg: BusinessConfig, n: number) => {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return cfg.unit.many;
  if (b > 1 && b < 5) return cfg.unit.few;
  if (b === 1) return cfg.unit.one;
  return cfg.unit.many;
};
