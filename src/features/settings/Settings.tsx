import { useRef, useState } from 'react';
import { useStore } from '../../app/store';
import { parseSave, MAX_IMPORT_BYTES, STORAGE_KEY } from '../../storage/storage';
import { MODEL_LIMITATIONS, GLOSSARY, DISCLAIMER } from '../../data/content';
import { BUSINESSES } from '../../data/businesses';
import { MODEL_VERSION, DATA_VERSION } from '../../engine/createCampaign';
import { ENGINE_VERSION } from '../../engine/calculateMonth';
import { Choice, Confirm, Icon, Notice, download } from '../../components/ui';
import { THEME_LABELS, useTheme, type ThemePref } from '../../app/theme';
import type { SaveFile } from '../../engine/types';

export function Settings() {
  const store = useStore();
  const fileRef = useRef<HTMLInputElement>(null);
  const [pending, setPending] = useState<SaveFile | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const theme = useTheme();

  const onFile = async (f: File | undefined) => {
    setImportError(null);
    if (!f) return;
    if (f.size > MAX_IMPORT_BYTES) return setImportError('Файл слишком большой (лимит 2 МБ).');
    try {
      setPending(parseSave(await f.text()));
    } catch (e) {
      setImportError((e as Error).message);
    }
    if (fileRef.current) fileRef.current.value = '';
  };

  return (
    <div className="page narrow">
      <h1>Настройки и данные</h1>

      <section className="card stack">
        <h2 className="h3">Оформление</h2>
        <Choice
          name="Тема оформления"
          value={theme.pref}
          onChange={(v: ThemePref) => theme.setPref(v)}
          options={(['dark', 'light', 'system'] as ThemePref[]).map((t) => ({
            value: t,
            label: THEME_LABELS[t],
            note: t === 'system' ? 'Следует настройке устройства' : undefined,
          }))}
        />
        <p className="small muted">Выбор хранится в этом браузере. Печать и PDF всегда в светлой теме.</p>
      </section>

      <section className="card stack">
        <h2 className="h3">Сохранение</h2>
        <p>
          Режим: <strong>{store.storageMode === 'local' ? `localStorage браузера (ключ ${STORAGE_KEY})` : 'только память вкладки'}</strong>. Кампаний: {store.save.campaigns.length}.
        </p>
        <Notice tone="warn">
          Локальные данные могут быть очищены браузером, не синхронизируются между устройствами и не являются резервной копией. Регулярно делайте экспорт.
        </Notice>
        {msg && <Notice tone="pos">{msg}</Notice>}
        <div className="row gap wrap">
          <button className="btn" onClick={() => download(`beforelaunch-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(store.save, null, 2))}>
            <Icon name="download" /> Экспорт всех данных (JSON)
          </button>
          <button className="btn" onClick={() => fileRef.current?.click()}>
            <Icon name="upload" /> Импорт JSON
          </button>
          <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => onFile(e.target.files?.[0])} aria-label="Файл для импорта" />
        </div>
        {importError && <Notice tone="neg">Импорт отклонён: {importError}</Notice>}
      </section>

      <section className="card stack">
        <h2 className="h3">Кампании</h2>
        {store.save.campaigns.length === 0 && <p className="muted">Нет сохранённых кампаний.</p>}
        <ul className="branch-list">
          {store.save.campaigns.map((c) => (
            <li key={c.id}>
              <div className="grow">
                <strong>{c.name}</strong>
                <div className="small muted">
                  {BUSINESSES[c.businessId].name} • {new Date(c.createdAt).toLocaleString('ru-KZ')} • {c.id}
                </div>
              </div>
              <button className="icon-btn" aria-label={`Удалить кампанию ${c.name}`} onClick={() => setToDelete(c.id)}>
                <Icon name="trash" />
              </button>
            </li>
          ))}
        </ul>
        <button className="btn btn-danger" onClick={() => setResetOpen(true)} disabled={!store.save.campaigns.length && !store.save.skillsEvidence.length}>
          Очистить все данные
        </button>
      </section>

      <section className="card stack">
        <h2 className="h3">О модели и данных</h2>
        <p className="small">
          Модель {MODEL_VERSION} • движок {ENGINE_VERSION} • данные: {DATA_VERSION}. {DISCLAIMER}
        </p>
        <ul className="bullets small">
          {MODEL_LIMITATIONS.map((l) => (
            <li key={l}>{l}</li>
          ))}
          <li>Приложение не запрашивает ФИО, адрес, телефон, документы и банковские данные и не отправляет данные на сервер.</li>
        </ul>
        <details>
          <summary>Глоссарий</summary>
          <dl className="case-dl">
            {Object.values(GLOSSARY).map((g) => (
              <div key={g.term}>
                <dt>{g.term}</dt>
                <dd>{g.def}</dd>
              </div>
            ))}
          </dl>
        </details>
        <p className="small muted">Язык: русский. Казахский (с проверкой носителем) и английский — в следующих версиях.</p>
      </section>

      {pending && (
        <Confirm
          title="Импортировать данные?"
          text={`Файл содержит кампаний: ${pending.campaigns.length}. Текущие данные на этом устройстве (кампаний: ${store.save.campaigns.length}) будут заменены. Сначала можно сделать экспорт.`}
          confirmLabel="Заменить данные"
          onCancel={() => setPending(null)}
          onConfirm={() => {
            store.replaceSave(pending);
            setPending(null);
            setMsg('Данные импортированы.');
          }}
        />
      )}
      {toDelete && (
        <Confirm
          title="Удалить кампанию?"
          danger
          text="Кампания со всеми ветками и подтверждениями навыков будет удалена с этого устройства. Это нельзя отменить."
          confirmLabel="Удалить"
          onCancel={() => setToDelete(null)}
          onConfirm={() => {
            store.deleteCampaign(toDelete);
            setToDelete(null);
          }}
        />
      )}
      {resetOpen && (
        <Confirm
          title="Очистить все данные?"
          danger
          text="Будут удалены все кампании, ответы, чек-листы и прогресс паспорта на этом устройстве. Это нельзя отменить."
          confirmLabel="Очистить всё"
          onCancel={() => setResetOpen(false)}
          onConfirm={() => {
            store.resetAll();
            setResetOpen(false);
            setMsg('Все данные удалены.');
          }}
        />
      )}
    </div>
  );
}
