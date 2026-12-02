import type { BusinessConfig, Decision, StartupPlan } from './types';
import { roundTo10 } from './util';

export const BUDGET_MIN = 100_000;
export const BUDGET_MAX = 100_000_000;

export const TIER_VALUES = ['economy', 'standard', 'premium'] as const;
export const TEAM_VALUES = ['small', 'standard', 'large'] as const;
export const MARKETING_VALUES = ['none', 'basic', 'boost'] as const;
export const MODE_VALUES = ['tutorial', 'standard', 'crash'] as const;
export const ROLE_VALUES = ['ceo', 'cfo', 'cmo', 'coo', 'hr', 'product'] as const;
export const CITY_VALUES = ['pavlodar', 'astana', 'almaty'] as const;
export const BUSINESS_VALUES = ['coffee', 'ecommerce', 'studio'] as const;

export const priceBounds = (cfg: BusinessConfig) => ({
  min: Math.max(1, roundTo10(cfg.basePrice * 0.7)),
  max: roundTo10(cfg.basePrice * 1.5),
});

export function normalizePrice(cfg: BusinessConfig, price: number) {
  const { min, max } = priceBounds(cfg);
  if (!Number.isFinite(price)) return cfg.basePrice;
  return Math.min(max, Math.max(min, roundTo10(price)));
}

export function validateDecision(cfg: BusinessConfig, d: Decision): string | null {
  const { min, max } = priceBounds(cfg);
  if (!Number.isSafeInteger(d.price)) return 'Цена должна быть целым числом тенге';
  if (d.price < min || d.price > max) return `Цена должна быть от ${min} до ${max} ₸`;
  if (!(TEAM_VALUES as readonly string[]).includes(d.team)) return 'Неизвестный размер команды';
  if (!(MARKETING_VALUES as readonly string[]).includes(d.marketing)) return 'Неизвестный пакет маркетинга';
  if (!(TIER_VALUES as readonly string[]).includes(d.supplier)) return 'Неизвестный поставщик';
  if (typeof d.training !== 'boolean') return 'Некорректное значение обучения';
  return null;
}

export function validateStartupShape(p: StartupPlan): string | null {
  if (!Number.isSafeInteger(p.budget)) return 'Бюджет должен быть целым числом тенге';
  if (p.budget < BUDGET_MIN || p.budget > BUDGET_MAX)
    return `Виртуальный бюджет — от 100 000 до 100 000 000 ₸`;
  if (!(TIER_VALUES as readonly string[]).includes(p.location)) return 'Неизвестная локация';
  if (!(TIER_VALUES as readonly string[]).includes(p.equipment)) return 'Неизвестное оборудование';
  if (!(MARKETING_VALUES as readonly string[]).includes(p.launchMarketing)) return 'Неизвестный стартовый маркетинг';
  return null;
}
