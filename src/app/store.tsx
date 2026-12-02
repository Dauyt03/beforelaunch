import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Campaign, SaveFile } from '../engine/types';
import { detectStorage, emptySave, loadSave, writeSave, clearSave, type StorageMode } from '../storage/storage';
import { QUIZ_CRITERION, type Quiz } from '../data/content';

export type SaveStatus = 'saved' | 'memory' | 'error';

interface Store {
  save: SaveFile;
  storageMode: StorageMode;
  saveStatus: SaveStatus;
  recovery: { raw: string; error: string } | null;
  getCampaign: (id: string) => Campaign | undefined;
  addCampaign: (c: Campaign) => void;
  updateCampaign: (id: string, fn: (c: Campaign) => Campaign) => void;
  deleteCampaign: (id: string) => void;
  recordEvidence: (criterionId: string, campaignId: string, branchId: string, note: string) => void;
  answerQuiz: (quiz: Quiz, choice: number, campaignId: string | null) => boolean;
  setChecklist: (key: string, v: boolean) => void;
  setNote: (campaignId: string, text: string) => void;
  markDialog: (key: string, choice: string) => void;
  replaceSave: (s: SaveFile) => void;
  resetAll: () => void;
  resolveRecovery: () => void;
}

const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [storageMode] = useState<StorageMode>(() => detectStorage());
  const initial = useMemo(() => {
    if (storageMode === 'memory') return { save: emptySave(), recovery: null };
    const r = loadSave();
    if (r.kind === 'ok') return { save: r.save, recovery: null };
    if (r.kind === 'corrupt') return { save: emptySave(), recovery: { raw: r.raw, error: r.error } };
    return { save: emptySave(), recovery: null };
  }, [storageMode]);
  const [save, setSave] = useState<SaveFile>(initial.save);
  const [recovery, setRecovery] = useState(initial.recovery);
  const [saveStatus, setSaveStatus] = useState<SaveStatus>(storageMode === 'local' ? 'saved' : 'memory');
  const lastWritten = useRef<SaveFile>(initial.save);

  useEffect(() => {
    // Пишем только при реальном изменении данных; повреждённое сохранение
    // не перезаписывается, пока пользователь сам не изменит/импортирует данные.
    if (save === lastWritten.current) return;
    lastWritten.current = save;
    if (storageMode !== 'local') return setSaveStatus('memory');
    if (recovery) return;
    setSaveStatus(writeSave(save) ? 'saved' : 'error');
  }, [save, storageMode, recovery]);

  const getCampaign = useCallback((id: string) => save.campaigns.find((c) => c.id === id), [save]);

  const store: Store = {
    save,
    storageMode,
    saveStatus,
    recovery,
    getCampaign,
    addCampaign: (c) =>
      setSave((s) => ({
        ...s,
        campaigns: [c, ...s.campaigns].slice(0, 50),
        lastCampaignId: c.id,
        skillsEvidence: addEv(s.skillsEvidence, 'f_budget', c.id, c.activeBranchId, 'Запуск поместился в бюджет'),
      })),
    updateCampaign: (id, fn) =>
      setSave((s) => ({ ...s, lastCampaignId: id, campaigns: s.campaigns.map((c) => (c.id === id ? fn(c) : c)) })),
    deleteCampaign: (id) =>
      setSave((s) => ({
        ...s,
        campaigns: s.campaigns.filter((c) => c.id !== id),
        lastCampaignId: s.lastCampaignId === id ? null : s.lastCampaignId,
        skillsEvidence: s.skillsEvidence.filter((e) => e.campaignId !== id),
      })),
    recordEvidence: (criterionId, campaignId, branchId, note) =>
      setSave((s) => {
        const next = addEv(s.skillsEvidence, criterionId, campaignId, branchId, note);
        return next === s.skillsEvidence ? s : { ...s, skillsEvidence: next };
      }),
    answerQuiz: (quiz, choice, campaignId) => {
      const correct = choice === quiz.correct;
      setSave((s) => {
        const crit = QUIZ_CRITERION[quiz.id];
        return {
          ...s,
          quizAnswers: { ...s.quizAnswers, [quiz.id]: { questionId: quiz.id, correct, campaignId, at: new Date().toISOString() } },
          skillsEvidence: correct && crit ? addEv(s.skillsEvidence, crit, campaignId ?? '-', '-', `Верный ответ: ${quiz.id}`) : s.skillsEvidence,
        };
      });
      return correct;
    },
    setChecklist: (key, v) => setSave((s) => ({ ...s, checklist: { ...s.checklist, [key]: v } })),
    setNote: (campaignId, text) => setSave((s) => ({ ...s, notes: { ...s.notes, [campaignId]: text.slice(0, 500) } })),
    markDialog: (key, choice) => setSave((s) => ({ ...s, dialogsDone: { ...s.dialogsDone, [key]: choice } })),
    replaceSave: (n) => {
      setRecovery(null);
      setSave(n);
    },
    resetAll: () => {
      clearSave();
      setRecovery(null);
      setSave(emptySave());
    },
    resolveRecovery: () => setRecovery(null),
  };
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

function addEv(list: SaveFile['skillsEvidence'], criterionId: string, campaignId: string, branchId: string, note: string) {
  // Повторное действие не начисляет прогресс повторно
  if (list.some((e) => e.criterionId === criterionId && e.campaignId === campaignId)) return list;
  return [...list, { criterionId, campaignId, branchId, note, at: new Date().toISOString() }];
}

export function useStore() {
  const s = useContext(Ctx);
  if (!s) throw new Error('StoreProvider missing');
  return s;
}
