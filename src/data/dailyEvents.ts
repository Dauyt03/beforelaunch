import type { BusinessId, DailyEventSpec } from '../engine/types';

// Ежедневные события — учебные и вымышленные. Эффекты небольшие, чтобы день
// был заметен, но месяц определяли решения игрока и крупные события.
// weight — относительная частота при генерации плана.

type Weighted = DailyEventSpec & { weight: number };

const COMMON: Weighted[] = [
  { id: 'calm', title: 'Обычный день', text: 'Работа идёт по плану, без сюрпризов.', tone: 'neutral', weight: 6 },
  { id: 'slow', title: 'Тихий день', text: 'Клиентов меньше обычного — так бывает.', tone: 'down', demandFactor: 0.82, weight: 4 },
  { id: 'busy', title: 'Удачный день', text: 'Клиентов больше обычного.', tone: 'up', demandFactor: 1.18, weight: 4 },
  { id: 'good_review', title: 'Хороший отзыв', text: 'Клиент оставил тёплый отзыв в картах. Репутация растёт.', tone: 'up', demandFactor: 1.05, reputationDelta: 0.5, weight: 2 },
  { id: 'bad_review', title: 'Плохой отзыв', text: 'Недовольный клиент написал резкий отзыв.', tone: 'down', demandFactor: 0.95, reputationDelta: -0.7, weight: 2 },
  { id: 'power_cut', title: 'Отключили свет', text: 'Плановое отключение электричества на пару часов.', tone: 'down', demandFactor: 0.85, capacityFactor: 0.75, weight: 1 },
];

const LIB: Record<BusinessId, Weighted[]> = {
  coffee: [
    ...COMMON,
    { id: 'rain', title: 'Дождливое утро', text: 'Люди берут кофе с собой по дороге на работу.', tone: 'up', demandFactor: 1.15, weight: 3 },
    { id: 'regular_friends', title: 'Постоянный гость привёл коллег', text: 'Новые гости и тёплая атмосфера.', tone: 'up', demandFactor: 1.1, reputationDelta: 0.3, weight: 2 },
    { id: 'office_order', title: 'Заказ из соседнего офиса', text: 'Соседи заказали кофе на большую встречу.', tone: 'up', demandFactor: 1.3, weight: 2 },
    { id: 'students', title: 'Студенты готовятся к сессии', text: 'Все столики заняты ноутбуками.', tone: 'up', demandFactor: 1.2, weight: 2 },
    { id: 'barista_late', title: 'Бариста опоздал на смену', text: 'Утром работал один человек — очередь.', tone: 'down', capacityFactor: 0.8, reputationDelta: -0.3, weight: 2 },
    { id: 'no_oat', title: 'Закончилось овсяное молоко', text: 'Часть гостей ушла без любимого напитка.', tone: 'down', demandFactor: 0.92, reputationDelta: -0.3, weight: 2 },
    { id: 'tap_fix', title: 'Потёк кран', text: 'Вызвали сантехника — мелкий ремонт.', tone: 'down', expense: 8_000, weight: 2 },
    { id: 'cold_snap', title: 'Резкое похолодание', text: 'Утром мало прохожих на улице.', tone: 'down', demandFactor: 0.8, weight: 2 },
    {
      id: 'd_grinder', title: 'Кофемолка барахлит', text: 'Кофемолка шумит и мелет неравномерно. Что делаем?', tone: 'down', weight: 0,
      options: [
        { id: 'a', label: 'Срочный ремонт', note: 'Разово 40 000 ₸, работа без потерь', expense: 40_000 },
        { id: 'b', label: 'Работать как есть 5 дней', note: 'Мощность ×0.85 на 5 дней, репутация −1', capacityFactor: 0.85, reputationDelta: -1, days: 5 },
      ],
    },
    {
      id: 'd_blogger', title: 'Блогер предлагает обзор', text: 'Локальный блогер готов снять обзор за бесплатный кофе на неделю.', tone: 'neutral', weight: 0,
      options: [
        { id: 'a', label: 'Согласиться', note: 'Расход 15 000 ₸, спрос +15% на 7 дней', expense: 15_000, demandFactor: 1.15, days: 7 },
        { id: 'b', label: 'Отказаться', note: 'Без расходов и эффекта' },
      ],
    },
    {
      id: 'd_cheap_batch', title: 'Зерно со скидкой', text: 'Поставщик предлагает партию на 10% дешевле, но обжарка старая.', tone: 'neutral', weight: 0,
      options: [
        { id: 'a', label: 'Взять партию', note: 'Себестоимость ×0.9 на 7 дней, репутация −1', costFactor: 0.9, reputationDelta: -1, days: 7 },
        { id: 'b', label: 'Отказаться', note: 'Без изменений' },
      ],
    },
    {
      id: 'd_dayoff', title: 'Бариста просит выходной', text: 'У бариста семейное событие в загруженный день.', tone: 'neutral', weight: 0,
      options: [
        { id: 'a', label: 'Отпустить, выйти самому', note: 'Мощность ×0.85 сегодня, команда довольна (+0.5)', capacityFactor: 0.85, reputationDelta: 0.5 },
        { id: 'b', label: 'Попросить выйти', note: 'Полная мощность, атмосфера хуже (−0.7)', reputationDelta: -0.7 },
      ],
    },
    {
      id: 'd_corporate', title: 'Корпоративный абонемент', text: 'Офис рядом хочет абонемент для сотрудников со скидкой.', tone: 'up', weight: 0,
      options: [
        { id: 'a', label: 'Согласиться на скидку', note: 'Скидки ~20 000 ₸, спрос +15% на 14 дней', expense: 20_000, demandFactor: 1.15, days: 14 },
        { id: 'b', label: 'Без скидки', note: 'Ничего не меняется' },
      ],
    },
  ],
  ecommerce: [
    ...COMMON,
    { id: 'search_boost', title: 'Товар поднялся в выдаче', text: 'Маркетплейс показал карточку выше в поиске.', tone: 'up', demandFactor: 1.2, weight: 3 },
    { id: 'viral', title: 'Пост завирусился', text: 'Покупатель выложил распаковку, её репостят.', tone: 'up', demandFactor: 1.35, weight: 1 },
    { id: 'wholesale', title: 'Небольшой оптовый заказ', text: 'Кафе заказало партию товаров для зала.', tone: 'up', demandFactor: 1.25, weight: 2 },
    { id: 'courier_late', title: 'Курьер задержал посылки', text: 'Покупатели жалуются на сроки.', tone: 'down', reputationDelta: -0.5, weight: 2 },
    { id: 'defect', title: 'Возврат брака', text: 'Покупатель вернул бракованный товар — компенсация.', tone: 'down', expense: 12_000, weight: 2 },
    { id: 'rival_sale', title: 'Распродажа у конкурента', text: 'Конкурент снизил цены на похожий товар.', tone: 'down', demandFactor: 0.85, weight: 2 },
    { id: 'packer_sick', title: 'Упаковщик заболел', text: 'Отгрузки идут медленнее.', tone: 'down', capacityFactor: 0.7, weight: 2 },
    { id: 'payment_fail', title: 'Сбой платёжного сервиса', text: 'Часть покупателей не смогла оплатить.', tone: 'down', demandFactor: 0.8, weight: 1 },
    {
      id: 'd_dumping', title: 'Конкурент демпингует', text: 'Конкурент продаёт похожий товар на 15% дешевле. Ответить акцией?', tone: 'down', weight: 0,
      options: [
        { id: 'a', label: 'Акция на 7 дней', note: 'Скидки ~45 000 ₸, спрос сохраняется (+10%)', expense: 45_000, demandFactor: 1.1, days: 7 },
        { id: 'b', label: 'Не реагировать', note: 'Спрос −12% на 7 дней', demandFactor: 0.88, days: 7 },
      ],
    },
    {
      id: 'd_courier_offer', title: 'Новая курьерская служба', text: 'Служба доставки предлагает тариф дешевле, но медленнее.', tone: 'neutral', weight: 0,
      options: [
        { id: 'a', label: 'Перейти', note: 'Себестоимость ×0.95 на 14 дней, репутация −1', costFactor: 0.95, reputationDelta: -1, days: 14 },
        { id: 'b', label: 'Остаться со старой', note: 'Без изменений' },
      ],
    },
    {
      id: 'd_compensation', title: 'Покупатель требует компенсацию', text: 'Посылка шла 9 дней, покупатель просит вернуть часть денег.', tone: 'down', weight: 0,
      options: [
        { id: 'a', label: 'Вернуть 12 000 ₸', note: 'Расход 12 000 ₸, репутация +1', expense: 12_000, reputationDelta: 1 },
        { id: 'b', label: 'Отказать', note: 'Без расхода, репутация −1.5', reputationDelta: -1.5 },
      ],
    },
    {
      id: 'd_influencer', title: 'Реклама у блогера', text: 'Блогер с подходящей аудиторией предлагает интеграцию за 60 000 ₸.', tone: 'up', weight: 0,
      options: [
        { id: 'a', label: 'Купить интеграцию', note: 'Расход 60 000 ₸, спрос +20% на 10 дней (без гарантии)', expense: 60_000, demandFactor: 1.2, days: 10 },
        { id: 'b', label: 'Отказаться', note: 'Без изменений' },
      ],
    },
    {
      id: 'd_fast_pack', title: 'Склад предлагает ускорение', text: 'Склад может собирать заказы быстрее за доплату.', tone: 'neutral', weight: 0,
      options: [
        { id: 'a', label: 'Подключить', note: 'Расход 25 000 ₸, мощность +20% на 10 дней', expense: 25_000, capacityFactor: 1.2, days: 10 },
        { id: 'b', label: 'Не нужно', note: 'Без изменений' },
      ],
    },
  ],
  studio: [
    ...COMMON,
    { id: 'repeat_client', title: 'Клиент вернулся', text: 'Прошлый клиент принёс новый проект.', tone: 'up', demandFactor: 1.5, weight: 2 },
    { id: 'conference', title: 'Новые контакты', text: 'После отраслевой встречи пришли запросы.', tone: 'up', demandFactor: 1.3, weight: 2 },
    { id: 'portfolio', title: 'Кейс в портфолио', text: 'Свежий проект понравился потенциальным клиентам.', tone: 'up', demandFactor: 1.1, reputationDelta: 0.5, weight: 2 },
    { id: 'designer_sick', title: 'Дизайнер заболел', text: 'Работа идёт медленнее.', tone: 'down', capacityFactor: 0.6, weight: 2 },
    { id: 'slow_feedback', title: 'Клиент тянет с правками', text: 'Проект простаивает в ожидании ответа.', tone: 'down', capacityFactor: 0.85, weight: 2 },
    { id: 'font_license', title: 'Лицензия на шрифт', text: 'Для проекта нужна платная лицензия.', tone: 'down', expense: 15_000, weight: 2 },
    { id: 'hosting_down', title: 'Упал хостинг клиента', text: 'Срочно чинили сайт бесплатно — по гарантии.', tone: 'down', expense: 10_000, reputationDelta: -0.3, weight: 1 },
    {
      id: 'd_rush', title: 'Срочный проект', text: 'Клиент просит сделать лендинг за неделю.', tone: 'up', weight: 0,
      options: [
        { id: 'a', label: 'Взять с переработками', note: 'Спрос +40% и мощность +15% на 7 дней, команда устаёт (−1)', demandFactor: 1.4, capacityFactor: 1.15, reputationDelta: -1, days: 7 },
        { id: 'b', label: 'Отказаться', note: 'Без изменений' },
      ],
    },
    {
      id: 'd_freelancer', title: 'Фрилансер предлагает помощь', text: 'Опытный фрилансер готов подключиться на 10 дней.', tone: 'neutral', weight: 0,
      options: [
        { id: 'a', label: 'Подключить', note: 'Расход 40 000 ₸, мощность +25% на 10 дней', expense: 40_000, capacityFactor: 1.25, days: 10 },
        { id: 'b', label: 'Справимся сами', note: 'Без изменений' },
      ],
    },
    {
      id: 'd_discount', title: 'Клиент просит скидку 20%', text: 'Иначе он уйдёт к фрилансерам.', tone: 'down', weight: 0,
      options: [
        { id: 'a', label: 'Дать скидку', note: 'Расход ~28 000 ₸, репутация +1', expense: 28_000, reputationDelta: 1 },
        { id: 'b', label: 'Отказать', note: 'Спрос −15% на 7 дней', demandFactor: 0.85, days: 7 },
      ],
    },
    {
      id: 'd_tender', title: 'Тендер на редизайн', text: 'Компания проводит тендер, нужен бесплатный концепт.', tone: 'neutral', weight: 0,
      options: [
        { id: 'a', label: 'Подготовить концепт', note: 'Расход 30 000 ₸, спрос +30% на 14 дней (без гарантии победы)', expense: 30_000, demandFactor: 1.3, days: 14 },
        { id: 'b', label: 'Пропустить', note: 'Без изменений' },
      ],
    },
    {
      id: 'd_remote', title: 'Сотрудник просит удалёнку', text: 'Дизайнер хочет работать из дома два дня в неделю.', tone: 'neutral', weight: 0,
      options: [
        { id: 'a', label: 'Разрешить', note: 'Мощность ×0.95 на 7 дней, команда довольна (+0.5)', capacityFactor: 0.95, reputationDelta: 0.5, days: 7 },
        { id: 'b', label: 'Отказать', note: 'Атмосфера хуже (−0.7)', reputationDelta: -0.7 },
      ],
    },
  ],
};

const STREAK_TEXT: Record<BusinessId, { up: [string, string]; down: [string, string] }> = {
  coffee: {
    up: ['Полоса подъёма', 'О кофейне заговорили в районе — гостей заметно больше несколько дней подряд.'],
    down: ['Полоса спада', 'Ремонт дороги перекрыл подход к кофейне — несколько дней гостей меньше.'],
  },
  ecommerce: {
    up: ['Полоса подъёма', 'Сезонный интерес к товарам — несколько дней заказов больше обычного.'],
    down: ['Полоса спада', 'Маркетплейс изменил алгоритм выдачи — несколько дней заказов меньше.'],
  },
  studio: {
    up: ['Полоса подъёма', 'Сарафанное радио работает — несколько дней подряд идут запросы.'],
    down: ['Полоса спада', 'У клиентов затишье перед праздниками — несколько дней без новых запросов.'],
  },
};

export const dailyLibrary = (b: BusinessId) => LIB[b];
export const streakText = (b: BusinessId) => STREAK_TEXT[b];

export function findDaily(b: BusinessId, id: string): DailyEventSpec {
  return LIB[b].find((e) => e.id === id) ?? LIB[b][0];
}
