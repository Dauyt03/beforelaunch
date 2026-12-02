import type { Campaign, SaveFile } from '../engine/types';
import {
  BUSINESS_VALUES,
  CITY_VALUES,
  MARKETING_VALUES,
  MODE_VALUES,
  ROLE_VALUES,
  TEAM_VALUES,
  TIER_VALUES,
} from '../engine/validate';

export const STORAGE_KEY = 'beforelaunch:v2';
export const LEGACY_KEY = 'beforelaunch:v1'; // помесячная модель 0.1 — не загружается, не удаляется
export const SCHEMA_VERSION = 2;
export const MAX_IMPORT_BYTES = 6_000_000;

export const emptySave = (): SaveFile => ({
  schemaVersion: SCHEMA_VERSION,
  campaigns: [],
  lastCampaignId: null,
  skillsEvidence: [],
  quizAnswers: {},
  checklist: {},
  notes: {},
  dialogsDone: {},
});

export type StorageMode = 'local' | 'memory';

export function detectStorage(): StorageMode {
  try {
    const k = '__bl_probe__';
    window.localStorage.setItem(k, '1');
    window.localStorage.removeItem(k);
    return 'local';
  } catch {
    return 'memory';
  }
}

export type LoadResult =
  | { kind: 'ok'; save: SaveFile }
  | { kind: 'empty' }
  | { kind: 'corrupt'; raw: string; error: string }
  | { kind: 'unavailable' };

export function loadSave(): LoadResult {
  let raw: string | null;
  try {
    raw = window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return { kind: 'unavailable' };
  }
  if (!raw) return { kind: 'empty' };
  try {
    return { kind: 'ok', save: parseSave(raw) };
  } catch (e) {
    return { kind: 'corrupt', raw, error: (e as Error).message };
  }
}

export function writeSave(save: SaveFile): boolean {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}

/** Есть ли сохранение старой помесячной версии (0.1). */
export function hasLegacySave() {
  try {
    return !!window.localStorage.getItem(LEGACY_KEY);
  } catch {
    return false;
  }
}

export function clearSave() {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const inEnum = (v: unknown, list: readonly string[]) => typeof v === 'string' && list.includes(v);
const isInt = (v: unknown) => typeof v === 'number' && Number.isSafeInteger(v);

function checkDecision(d: unknown, where: string) {
  if (!isObj(d)) throw new Error(`${where}: нет решения`);
  if (!isInt(d.price) || (d.price as number) < 1) throw new Error(`${where}: некорректная цена`);
  if (!inEnum(d.team, TEAM_VALUES)) throw new Error(`${where}: неизвестная команда`);
  if (!inEnum(d.marketing, MARKETING_VALUES)) throw new Error(`${where}: неизвестный маркетинг`);
  if (!inEnum(d.supplier, TIER_VALUES)) throw new Error(`${where}: неизвестный поставщик`);
  if (typeof d.training !== 'boolean') throw new Error(`${where}: некорректное обучение`);
}

function checkState(s: unknown, where: string) {
  if (!isObj(s)) throw new Error(`${where}: нет состояния`);
  if (!isInt(s.day) || (s.day as number) < 1 || (s.day as number) > 181) throw new Error(`${where}: некорректный день`);
  if (!Array.isArray(s.effects) || s.effects.length > 50) throw new Error(`${where}: некорректные эффекты`);
  if (typeof s.demandCarry !== 'number' || typeof s.capacityCarry !== 'number') throw new Error(`${where}: некорректное состояние дня`);
  if (!isInt(s.cash)) throw new Error(`${where}: некорректные деньги`);
  if (typeof s.reputation !== 'number' || (s.reputation as number) < 0 || (s.reputation as number) > 100)
    throw new Error(`${where}: некорректная репутация`);
  if (!inEnum(s.status, ['active', 'finished', 'cash_shortfall'])) throw new Error(`${where}: неизвестный статус`);
}

export function validateCampaign(c: unknown): Campaign {
  if (!isObj(c)) throw new Error('Кампания должна быть объектом');
  if (typeof c.id !== 'string' || !c.id) throw new Error('Нет id кампании');
  const w = `Кампания ${String(c.id).slice(0, 30)}`;
  if (!inEnum(c.businessId, BUSINESS_VALUES)) throw new Error(`${w}: неизвестный бизнес`);
  if (!inEnum(c.cityId, CITY_VALUES)) throw new Error(`${w}: неизвестный город`);
  if (!inEnum(c.mode, MODE_VALUES)) throw new Error(`${w}: неизвестный режим`);
  if (!inEnum(c.role, ROLE_VALUES)) throw new Error(`${w}: неизвестная роль`);
  if (typeof c.name !== 'string' || c.name.length > 60) throw new Error(`${w}: некорректное название`);
  if (c.modelVersion !== '0.2.0') throw new Error(`${w}: неизвестная версия модели ${String(c.modelVersion)}`);
  if (!isObj(c.startup)) throw new Error(`${w}: нет плана запуска`);
  if (!isInt(c.startup.budget) || (c.startup.budget as number) < 0) throw new Error(`${w}: некорректный бюджет`);
  if (!inEnum(c.startup.location, TIER_VALUES) || !inEnum(c.startup.equipment, TIER_VALUES))
    throw new Error(`${w}: некорректный план запуска`);
  if (!inEnum(c.startup.launchMarketing, MARKETING_VALUES)) throw new Error(`${w}: некорректный стартовый маркетинг`);
  if (!isInt(c.initialCash)) throw new Error(`${w}: некорректные стартовые деньги`);
  if (!Array.isArray(c.schedule) || c.schedule.length > 12) throw new Error(`${w}: некорректное расписание`);
  if (!Array.isArray(c.dailyPlan) || c.dailyPlan.length !== 180 || c.dailyPlan.some((x) => typeof x !== 'string'))
    throw new Error(`${w}: некорректный план дней`);
  if (!Array.isArray(c.streaks) || c.streaks.length > 24) throw new Error(`${w}: некорректные полосы`);
  if (!Array.isArray(c.branches) || c.branches.length < 1 || c.branches.length > 5) throw new Error(`${w}: некорректные ветки`);
  for (const b of c.branches) {
    if (!isObj(b) || typeof b.id !== 'string') throw new Error(`${w}: некорректная ветка`);
    checkState(b.state, `${w}/${b.id}`);
    checkDecision(b.pendingDecision, `${w}/${b.id}`);
    if (!Array.isArray(b.history) || !Array.isArray(b.snapshots) || !Array.isArray(b.days) || b.history.length > 6 || b.days.length > 180)
      throw new Error(`${w}/${b.id}: некорректная история`);
    if (b.days.length !== b.snapshots.length) throw new Error(`${w}/${b.id}: дни и снимки не совпадают`);
    if (b.pendingChoice !== null && typeof b.pendingChoice !== 'string') throw new Error(`${w}/${b.id}: некорректный выбор`);
    for (const h of [...b.history, ...b.days]) {
      if (!isObj(h) || !isInt(h.cashEnd) || !isInt(h.revenue) || !isInt(h.operatingProfit))
        throw new Error(`${w}/${b.id}: некорректная запись в истории`);
      checkDecision(h.decision, `${w}/${b.id}`);
    }
  }
  if (typeof c.activeBranchId !== 'string' || !c.branches.some((b) => isObj(b) && b.id === c.activeBranchId))
    throw new Error(`${w}: активная ветка не найдена`);
  return c as unknown as Campaign;
}

export function parseSave(raw: string): SaveFile {
  if (raw.length > MAX_IMPORT_BYTES) throw new Error('Файл слишком большой');
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('Файл не является корректным JSON');
  }
  if (!isObj(data)) throw new Error('Неверная структура файла');
  if (data.schemaVersion !== SCHEMA_VERSION) throw new Error(`Неизвестная версия схемы: ${String(data.schemaVersion)}`);
  if (!Array.isArray(data.campaigns) || data.campaigns.length > 20) throw new Error('Неверный список кампаний');
  const campaigns = data.campaigns.map(validateCampaign);
  const base = emptySave();
  return {
    ...base,
    campaigns,
    lastCampaignId: typeof data.lastCampaignId === 'string' ? data.lastCampaignId : null,
    skillsEvidence: Array.isArray(data.skillsEvidence)
      ? (data.skillsEvidence as unknown[]).filter(
          (e): e is SaveFile['skillsEvidence'][number] => isObj(e) && typeof e.criterionId === 'string',
        )
      : [],
    quizAnswers: isObj(data.quizAnswers) ? (data.quizAnswers as SaveFile['quizAnswers']) : {},
    checklist: isObj(data.checklist) ? (data.checklist as SaveFile['checklist']) : {},
    notes: isObj(data.notes) ? (data.notes as SaveFile['notes']) : {},
    dialogsDone: isObj(data.dialogsDone) ? (data.dialogsDone as SaveFile['dialogsDone']) : {},
  };
}
