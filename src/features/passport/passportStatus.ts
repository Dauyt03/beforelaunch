import type { SaveFile } from '../../engine/types';
import { SKILLS, QUIZ_CRITERION } from '../../data/content';
import { BUSINESSES } from '../../data/businesses';

export type CritState = 'done' | 'failed' | 'untested';

export interface CritStatus {
  state: CritState;
  evidence: string[];
}

/** Статус критериев паспорта: явные подтверждения + производные из истории кампаний. */
export function passportStatus(save: SaveFile): Record<string, CritStatus> {
  const out: Record<string, CritStatus> = {};
  for (const s of SKILLS) for (const c of s.criteria) out[c.id] = { state: 'untested', evidence: [] };
  const campName = (id: string) => {
    const c = save.campaigns.find((x) => x.id === id);
    return c ? `${c.name} (${BUSINESSES[c.businessId].name})` : 'кампания';
  };
  const mark = (id: string, ev: string) => {
    const o = out[id];
    if (!o) return;
    o.state = 'done';
    if (!o.evidence.includes(ev)) o.evidence.push(ev);
  };

  for (const e of save.skillsEvidence) {
    if (save.campaigns.some((c) => c.id === e.campaignId) || e.campaignId === '-') mark(e.criterionId, `${e.note} — ${e.campaignId === '-' ? 'вне кампании' : campName(e.campaignId)}`);
  }

  for (const c of save.campaigns) {
    const negative = new Set(c.schedule.filter((e) => !e.positive).map((e) => e.id));
    for (const b of c.branches) {
      if (b.history.length >= 6) mark('s_campaign', `6 месяцев пройдено — ${campName(c.id)}, ветка «${b.name}»`);
      const crisis = b.history.find((r) => r.eventId && negative.has(r.eventId));
      if (crisis) mark('r_crisis', `Кризисный месяц ${crisis.month} завершён — ${campName(c.id)}`);
      const incident = b.history.find((r) => r.eventId && /^(breakdown|supply_disruption|returns|staff_leave)/.test(r.eventId));
      if (incident) mark('o_disruption', `Сбой в месяце ${incident.month} разобран в отчёте месяца — ${campName(c.id)}`);
    }
    const keys = Object.keys(save.checklist).filter((k) => k.startsWith(`${c.id}:`) && save.checklist[k]);
    if (keys.length >= 3) mark('s_plan', `Отмечено ${keys.length} пунктов плана проверок — ${campName(c.id)}`);
  }

  // Неверные ответы — «не выполнено», если нет подтверждения
  for (const [qid, a] of Object.entries(save.quizAnswers)) {
    const crit = QUIZ_CRITERION[qid];
    if (crit && !a.correct && out[crit].state !== 'done') out[crit].state = 'failed';
  }
  return out;
}
