// Логические типы BeforeLaunch. Все деньги — целые тенге (safe integer).

export type Money = number;
export type BusinessId = 'coffee' | 'ecommerce' | 'studio';
export type CityId = 'pavlodar' | 'astana' | 'almaty';
export type Mode = 'tutorial' | 'standard' | 'crash';
export type Role = 'ceo' | 'cfo' | 'cmo' | 'coo' | 'hr' | 'product';
export type Tier = 'economy' | 'standard' | 'premium';
export type Team = 'small' | 'standard' | 'large';
export type Marketing = 'none' | 'basic' | 'boost';
export type LaunchMarketing = 'none' | 'basic' | 'boost';

export interface UnitLabels {
  one: string;
  few: string;
  many: string;
}

export interface Option {
  label: string;
  note: string;
}

export interface LocationTier extends Option {
  rent: Money;
  deposit: Money;
  demandFactor: number;
}
export interface EquipmentTier extends Option {
  cost: Money;
  capacityMult: number;
}
export interface TeamTier extends Option {
  payroll: Money;
  capacity: number;
}
export interface MarketingTier extends Option {
  spend: Money;
  lift: number;
}
export interface SupplierTier extends Option {
  costFactor: number;
  quality: number;
}

export interface BusinessConfig {
  id: BusinessId;
  name: string;
  tagline: string;
  description: string;
  teaches: string[];
  level: string;
  unit: UnitLabels;
  labels: {
    location: string;
    rent: string;
    equipment: string;
    setup: string;
    supplier: string;
    supplierShort: string;
    utilities: string;
    payroll: string;
    variable: string;
  };
  defaultBudget: Money;
  setupCost: Money;
  launchMarketing: Money;
  baseDemand: number;
  basePrice: Money;
  referenceUnitCost: Money;
  utilities: Money;
  otherFixed: Money;
  elasticity: number;
  startReputation: number;
  trainingCost: Money;
  oneOffIncident: Money;
  location: Record<Tier, LocationTier>;
  equipment: Record<Tier, EquipmentTier>;
  team: Record<Team, TeamTier>;
  marketing: Record<Marketing, MarketingTier>;
  supplier: Record<Tier, SupplierTier>;
}

export interface StartupPlan {
  budget: Money;
  location: Tier;
  equipment: Tier;
  launchMarketing: LaunchMarketing;
}

export interface Decision {
  price: Money;
  team: Team;
  marketing: Marketing;
  supplier: Tier;
  training: boolean;
}

export type EventKind =
  | 'demand_drop'
  | 'supplier_price'
  | 'rent_rise'
  | 'breakdown'
  | 'demand_boost'
  | 'supply_disruption'
  | 'staff_leave'
  | 'returns';

export interface EventSpec {
  id: string;
  kind: EventKind;
  month: number;
  title: string;
  description: string;
  lesson: string;
  positive: boolean;
  demandFactor: number;
  costFactor: number;
  capacityFactor: number;
  additionalFixed: Money;
  rentExtraRate: number;
  revenueExpenseRate: number;
  reputationDelta: number;
}

export type Status = 'active' | 'finished' | 'cash_shortfall';

export interface MonthState {
  month: number; // номер месяца, который будет рассчитан следующим
  cash: Money;
  reputation: number;
  deposit: Money;
  status: Status;
}

export interface MonthResult {
  month: number;
  eventId: string | null;
  decision: Decision;
  cashStart: Money;
  cashEnd: Money;
  demand: number;
  capacity: number;
  sold: number;
  unmetDemand: number;
  price: Money;
  revenue: Money;
  variableCost: Money;
  fixedCost: Money;
  fixedBreakdown: { rent: Money; payroll: Money; marketing: Money; utilities: Money; other: Money };
  eventExpense: Money;
  trainingExpense: Money;
  additionalCapex: Money;
  operatingProfit: Money;
  unitCost: Money;
  breakEvenUnits: number | null;
  runwayMonths: number | null;
  marginPct: number | null;
  load: number;
  reputationBefore: number;
  reputationAfter: number;
  reputationParts: { quality: number; service: number; training: number; event: number };
  factors: {
    location: number;
    city: number;
    price: number;
    marketing: number;
    reputation: number;
    event: number;
  };
  explanationIds: string[];
  engineVersion: string;
}

// ---------- Дневная модель ----------

export type DayTone = 'up' | 'down' | 'neutral';

export interface DayEffectSpec {
  demandFactor?: number;
  capacityFactor?: number;
  costFactor?: number;
  expense?: Money;
  reputationDelta?: number;
}

export interface DailyEventOption extends DayEffectSpec {
  id: string;
  label: string;
  note: string;
  days?: number; // длительность эффекта с сегодняшнего дня; 0/undefined — только сегодня
}

export interface DailyEventSpec extends DayEffectSpec {
  id: string;
  title: string;
  text: string;
  tone: DayTone;
  options?: DailyEventOption[];
}

export interface ActiveEffect {
  label: string;
  from: number;
  until: number;
  demandFactor: number;
  capacityFactor: number;
  costFactor: number;
}

/** Полоса подъёма или спада: несколько дней подряд с изменённым спросом. */
export interface Streak {
  tone: 'up' | 'down';
  from: number;
  until: number;
  demandFactor: number;
  title: string;
  text: string;
}

export interface DayState {
  day: number; // следующий рассчитываемый день (1..180); 181 — кампания пройдена
  cash: Money;
  reputation: number;
  deposit: Money;
  status: Status;
  demandCarry: number;
  capacityCarry: number; // неиспользованная мощность (не больше одного дня запаса)
  monthSold: number;
  monthCapacity: number; // сумма потенциальной мощности с начала месяца
  effects: ActiveEffect[];
  trainingMonth: number | null;
}

export interface DayResult {
  day: number;
  month: number;
  dayOfMonth: number;
  decision: Decision;
  dailyEventId: string;
  monthEventId: string | null;
  streak: 'up' | 'down' | null;
  choice: string | null;
  tone: DayTone;
  title: string;
  cashStart: Money;
  cashEnd: Money;
  demand: number;
  capacity: number;
  sold: number;
  unmetDemand: number;
  revenue: Money;
  variableCost: Money;
  fixedCost: Money;
  fixedBreakdown: { rent: Money; payroll: Money; marketing: Money; utilities: Money; other: Money };
  eventExpense: Money;
  trainingExpense: Money;
  operatingProfit: Money;
  unitCost: Money;
  capacityPotential: number;
  reputationBefore: number;
  reputationAfter: number;
  reputationParts: { quality: number; service: number; training: number; event: number };
  factors: MonthResult['factors'];
}

export interface Branch {
  id: string;
  parentId: string | null;
  forkDay: number | null;
  name: string;
  snapshots: DayState[]; // snapshots[i] — состояние ДО расчёта дня i+1
  days: DayResult[];
  history: MonthResult[]; // итоги завершённых месяцев (агрегируются из дней)
  state: DayState;
  pendingDecision: Decision;
  pendingChoice: string | null; // вариант ответа на сегодняшнее событие с выбором
  createdAt: string;
}

export interface Campaign {
  id: string;
  businessId: BusinessId;
  cityId: CityId;
  role: Role;
  mode: Mode;
  name: string;
  seed: string;
  modelVersion: string;
  dataVersion: string;
  startup: StartupPlan;
  initialCash: Money;
  schedule: EventSpec[];
  dailyPlan: string[]; // id ежедневных событий, индекс = день − 1 (одинаковы для всех веток)
  streaks: Streak[];
  calm?: boolean; // только для тестов: без ежедневных событий и полос
  branches: Branch[];
  activeBranchId: string;
  branchCounter: number;
  createdAt: string;
  presetLabel?: string;
  caseId?: string;
}

export interface QuizAnswer {
  questionId: string;
  correct: boolean;
  campaignId: string | null;
  at: string;
}

export interface SkillEvidence {
  campaignId: string;
  branchId: string;
  criterionId: string;
  at: string;
  note: string;
}

export interface SaveFile {
  schemaVersion: number;
  campaigns: Campaign[];
  lastCampaignId: string | null;
  skillsEvidence: SkillEvidence[];
  quizAnswers: Record<string, QuizAnswer>;
  checklist: Record<string, boolean>;
  notes: Record<string, string>;
  dialogsDone: Record<string, string>; // `${campaignId}:${branchId}:${dialogId}:${day}` → choice
}
