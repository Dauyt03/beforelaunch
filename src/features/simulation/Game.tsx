import { useMemo, useState } from 'react';
import { useStore } from '../../app/store';
import { navigate } from '../../app/router';
import { NotFound } from '../../app/App';
import { BUSINESSES, CITIES, MARKETINGS, MODE_INFO, ROLE_INFO, TEAMS, TIERS, unitWord } from '../../data/businesses';
import { DIALOGS, type DialogSpec } from '../../data/content';
import { activeBranch, advanceMonth, createBranch, finishEarly, MAX_BRANCHES, setActiveBranch, updatePending } from '../../engine/branch';
import { CAMPAIGN_MONTHS, forecastMonth } from '../../engine/calculateMonth';
import { eventForMonth } from '../../engine/eventSchedule';
import { priceBounds, validateDecision } from '../../engine/validate';
import type { Branch, BusinessConfig, Campaign, Decision, MonthResult } from '../../engine/types';
import { fmtMoney, fmtMinus, fmtNum, fmtNum1, fmtPct, fmtSigned } from '../../engine/util';
import { Choice, Confirm, Icon, Metric, Modal as ModalLite, Notice, Term, BUSINESS_ICON } from '../../components/ui';
import { explainMonth, mentorTips } from '../mentor/rules';

type Tab = 'price' | 'team' | 'marketing' | 'supplier' | 'ops';

export function Game({ id }: { id: string }) {
  const store = useStore();
  const c = store.getCampaign(id);
  const [tab, setTab] = useState<Tab>('price');
  const [resultMonth, setResultMonth] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tipsShownFor, setTipsShownFor] = useState<string | null>(null);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [dialog, setDialog] = useState<DialogSpec | null>(null);

  if (!c) return <NotFound text="Такой игры нет на этом устройстве. Возможно, она была удалена или сохранена в другом браузере." />;
  const cfg = BUSINESSES[c.businessId];
  const branch = activeBranch(c);
  const draft = branch.pendingDecision;
  const st = branch.state;
  const active = st.status === 'active';
  const last = branch.history[branch.history.length - 1];
  const tipsKey = `${branch.id}:${st.month}`;
  const showTips = c.mode === 'tutorial' || tipsShownFor === tipsKey;
  const knownEvent = c.mode === 'tutorial' && active ? eventForMonth(c.schedule, st.month) : null;

  const setDraft = (d: Decision) => store.updateCampaign(c.id, (cur) => updatePending(cur, branch.id, d));

  const finishMonth = () => {
    if (busy || !active) return;
    const err = validateDecision(cfg, draft);
    if (err) return setError(err);
    setError(null);
    setBusy(true);
    const expected = st.month;
    const decision = { ...draft };
    try {
      store.updateCampaign(c.id, (cur) => advanceMonth(cur, cfg, branch.id, decision, expected).campaign);
      setResultMonth(expected);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setTimeout(() => setBusy(false), 250);
    }
  };

  const fork = (month: number) => {
    try {
      store.updateCampaign(c.id, (cur) => createBranch(cur, branch.id, month).campaign);
      setResultMonth(null);
      setTab('team');
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const unit = (n: number) => `${fmtNum(n)} ${unitWord(cfg, n)}`;
  const fixedNow = last ? last.fixedCost : null;

  return (
    <div className="page game">
      {/* Верхняя панель */}
      <header className="game-head">
        <div className="row gap">
          <div className="card-icon">
            <Icon name={BUSINESS_ICON[c.businessId]} size={22} />
          </div>
          <div>
            <h1 className="h2">{c.name}</h1>
            <div className="meta">
              <span>{cfg.name}</span>
              <span>{CITIES[c.cityId].name}</span>
              <span className="badge">{MODE_INFO[c.mode].name}</span>
              <span>{ROLE_INFO[c.role].name}</span>
              <span className="save-state" aria-live="polite">
                <Icon name={store.saveStatus === 'saved' ? 'check' : 'alert'} size={14} />
                {store.saveStatus === 'saved' ? 'Сохранено локально' : store.saveStatus === 'memory' ? 'Только в памяти' : 'Ошибка сохранения'}
              </span>
            </div>
          </div>
        </div>
        <div className="head-right">
          <div className="month-pill" aria-label={`Месяц ${Math.min(st.month, CAMPAIGN_MONTHS)} из ${CAMPAIGN_MONTHS}`}>
            {active ? `Месяц ${st.month}/${CAMPAIGN_MONTHS}` : st.status === 'finished' ? 'Кампания завершена' : 'Нехватка средств'}
          </div>
          <label className="branch-select">
            <Icon name="branch" size={16} />
            <span className="sr-only">Активная ветка</span>
            <select value={branch.id} onChange={(e) => store.updateCampaign(c.id, (cur) => setActiveBranch(cur, e.target.value))}>
              {c.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                  {b.forkMonth ? ` (с М${b.forkMonth})` : ''}
                </option>
              ))}
            </select>
          </label>
          <button className="btn btn-sm" onClick={() => navigate(`/game/${c.id}/compare`)}>
            <Icon name="clock" /> Time Machine
          </button>
          <button className="btn btn-sm" onClick={() => navigate(`/game/${c.id}/report`)}>
            <Icon name="chart" /> Отчёт
          </button>
        </div>
      </header>

      {c.presetLabel && <Notice tone="info">{c.presetLabel}: кампания рассчитана настоящим движком. Вы можете продолжить её или изменить решения.</Notice>}

      {/* Показатели */}
      <div className="metrics">
        <Metric
          label="Доступные деньги"
          value={fmtMoney(st.cash)}
          tone={st.cash < 0 ? 'neg' : undefined}
          term="cashflow"
          example={`После запуска было ${fmtMoney(c.initialCash)}, сейчас ${fmtMoney(st.cash)}. Депозит ${fmtMoney(st.deposit)} не входит в доступные деньги.`}
          sub={`Депозит (недоступен): ${fmtMoney(st.deposit)}`}
        />
        <Metric
          label="Выручка (посл. месяц)"
          value={last ? fmtMoney(last.revenue) : '—'}
          term="revenue"
          example={last ? `${unit(last.sold)} × ${fmtMoney(last.price)} = ${fmtMoney(last.revenue)}` : 'Появится после первого месяца.'}
          sub={last ? `${unit(last.sold)} продано` : 'Ещё не рассчитано'}
        />
        <Metric
          label="Операционная прибыль"
          value={last ? fmtSigned(last.operatingProfit) : '—'}
          tone={last ? (last.operatingProfit >= 0 ? 'pos' : 'neg') : undefined}
          term="profit"
          example={last ? `${fmtMoney(last.revenue)} − ${fmtMoney(last.variableCost)} − ${fmtMoney(last.fixedCost)} − ${fmtMoney(last.eventExpense + last.trainingExpense)} = ${fmtSigned(last.operatingProfit)}` : undefined}
          sub={last && last.marginPct !== null ? `маржа ${fmtPct(last.marginPct)}` : 'Без налогов (не моделируются)'}
        />
        <Metric label="Репутация" value={`${st.reputation}/100`} term="reputation" example={`Множитель спроса: ×${fmtNum1(0.75 + st.reputation / 200)}`} sub={last ? `было ${last.reputationBefore}` : 'стартовая'} />
        <Metric
          label="Резерв / постоянные"
          value={fixedNow ? `${fmtNum1(Math.max(0, st.cash) / fixedNow)} мес.` : `${fmtNum1(st.cash / (cfg.location[c.startup.location].rent + cfg.team.standard.payroll + cfg.marketing.basic.spend + cfg.utilities + cfg.otherFixed))} мес.`}
          term="reserve"
          example="Сколько месяцев постоянных расходов покрывают доступные деньги."
          tone={(fixedNow ? st.cash / fixedNow : 3) < 2 ? 'warn' : undefined}
          sub="учебная эвристика: ≥ 2 мес."
        />
      </div>

      {!active && (
        <Notice tone={st.status === 'finished' ? 'pos' : 'neg'}>
          {st.status === 'finished' ? (
            <>Ветка «{branch.name}» завершена{branch.history.length < CAMPAIGN_MONTHS ? ' досрочно (частичный отчёт)' : ''}. </>
          ) : (
            <>
              <strong>Нехватка средств:</strong> виртуальный дефицит финансирования {fmtMoney(-st.cash)}. Это не настоящий долг. Новые месяцы не рассчитываются.{' '}
            </>
          )}
          <span className="row gap wrap inline-actions">
            <button className="btn btn-sm btn-primary" onClick={() => navigate(`/game/${c.id}/report`)}>
              Открыть отчёт
            </button>
            <button className="btn btn-sm" onClick={() => navigate(`/game/${c.id}/compare`)}>
              Вернуться к прошлому решению
            </button>
          </span>
        </Notice>
      )}

      <div className="game-grid">
        {/* Левая колонка: компания и новости */}
        <section className="col-left stack">
          <CompanyCard cfg={cfg} c={c} branch={branch} />
          <div className="card stack">
            <h2 className="h4">Новости</h2>
            {active &&
              (knownEvent ? (
                <Notice tone={knownEvent.positive ? 'pos' : 'warn'}>
                  <strong>Ожидается в этом месяце: {knownEvent.title}.</strong> {knownEvent.description}
                  <div className="small muted">Режим «Обучение» предупреждает о событии заранее.</div>
                </Notice>
              ) : (
                <p className="small muted">Событие месяца (если есть) раскроется после нажатия «Завершить месяц». Расписание одинаково для всех веток.</p>
              ))}
            <ul className="news">
              {[...branch.history].reverse().map((r) => {
                const ev = c.schedule.find((e) => e.id === r.eventId);
                return (
                  <li key={r.month}>
                    <span className="badge">М{r.month}</span> {ev ? <><strong>{ev.title}</strong> — {ev.lesson.toLowerCase()}</> : 'Спокойный месяц'}
                    <span className={r.operatingProfit >= 0 ? 'pos' : 'neg'}> {fmtSigned(r.operatingProfit)}</span>
                    <button className="link" onClick={() => setResultMonth(r.month)}>
                      разбор
                    </button>
                  </li>
                );
              })}
              {!branch.history.length && <li className="muted">Пока нет рассчитанных месяцев.</li>}
            </ul>
          </div>
        </section>

        {/* Центр: решения и прогноз */}
        <section className="col-center stack">
          <div className="card">
            <div className="tabs" role="tablist" aria-label="Решения месяца">
              {(
                [
                  ['price', 'Цена'],
                  ['team', 'Команда'],
                  ['marketing', 'Маркетинг'],
                  ['supplier', cfg.id === 'studio' ? 'Подрядчик' : 'Поставщик'],
                  ['ops', 'Операции'],
                ] as [Tab, string][]
              ).map(([t, l]) => (
                <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
                  {l}
                </button>
              ))}
            </div>
            <div className="tab-body" role="tabpanel">
              <Decisions tab={tab} cfg={cfg} draft={draft} setDraft={setDraft} disabled={!active} />
            </div>
          </div>
          {active && <Forecast cfg={cfg} c={c} branch={branch} draft={draft} />}
          {active && (
            <div className="finish-bar">
              <div className="small">
                <Icon name="info" size={14} /> После подтверждения решения месяца {st.month} блокируются и рассчитывается результат. Вернуться можно через Time Machine.
              </div>
              {error && <Notice tone="neg">{error}</Notice>}
              <div className="row gap wrap">
                <button className="btn btn-primary btn-lg" onClick={finishMonth} disabled={busy} aria-busy={busy}>
                  {busy ? 'Расчёт…' : 'Завершить месяц'} <Icon name="arrow" />
                </button>
                <button className="btn btn-ghost btn-sm" onClick={() => setConfirmFinish(true)}>
                  Завершить кампанию досрочно
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Правая колонка: наставник и диалоги */}
        <aside className="col-right stack">
          <div className="card stack mentor">
            <h2 className="h4">
              <Icon name="bulb" /> Наставник
            </h2>
            <p className="small muted">Подсказки по правилам на основе ваших чисел. Это не искусственный интеллект и не «правильный ответ».</p>
            {showTips ? (
              <MentorList cfg={cfg} c={c} branch={branch} draft={draft} />
            ) : (
              <button className="btn" onClick={() => setTipsShownFor(tipsKey)}>
                Показать подсказку
              </button>
            )}
          </div>
          {active && (
            <div className="card stack">
              <h2 className="h4">
                <Icon name="chat" /> Разговоры
              </h2>
              {DIALOGS[c.businessId]
                .filter((d) => d.id === 'supplier' || st.month >= 2)
                .map((d) => {
                  const key = `${c.id}:${branch.id}:${d.id}:${st.month}`;
                  const done = store.save.dialogsDone[key];
                  const opt = d.options.find((o) => o.id === done);
                  return (
                    <div key={d.id} className="dialog-row">
                      <div>
                        <strong>{d.npc}</strong> <span className="muted small">({d.npcRole})</span>
                        <div className="small">{opt ? `Договорились: ${opt.consequence}` : d.id === 'supplier' ? 'Предлагает условия поставки' : 'Хочет обсудить жалобу'}</div>
                      </div>
                      <button className="btn btn-sm" onClick={() => setDialog(d)}>
                        {opt ? 'Изменить' : 'Поговорить'}
                      </button>
                    </div>
                  );
                })}
            </div>
          )}
        </aside>
      </div>

      {dialog && (
        <DialogModal
          d={dialog}
          onClose={() => setDialog(null)}
          onChoose={(optId) => {
            const o = dialog.options.find((x) => x.id === optId)!;
            setDraft({ ...draft, ...o.effect });
            store.markDialog(`${c.id}:${branch.id}:${dialog.id}:${st.month}`, optId);
            store.recordEvidence(dialog.id === 'supplier' ? 'o_supplier' : 'p_dialog', c.id, branch.id, `Диалог: ${dialog.npc}`);
          }}
        />
      )}

      {resultMonth !== null && branch.history[resultMonth - 1] && (
        <MonthReport
          cfg={cfg}
          c={c}
          branch={branch}
          r={branch.history[resultMonth - 1]}
          onClose={() => setResultMonth(null)}
          onFork={() => fork(resultMonth)}
          canFork={c.branches.length < MAX_BRANCHES}
        />
      )}

      {confirmFinish && (
        <Confirm
          title="Завершить кампанию досрочно?"
          text="Ветка будет помечена завершённой, вы получите частичный отчёт. Рассчитанные месяцы сохранятся, и вы сможете создать альтернативную ветку."
          confirmLabel="Завершить и открыть отчёт"
          onCancel={() => setConfirmFinish(false)}
          onConfirm={() => {
            store.updateCampaign(c.id, (cur) => finishEarly(cur, branch.id));
            setConfirmFinish(false);
            navigate(`/game/${c.id}/report`);
          }}
        />
      )}
    </div>
  );
}

function CompanyCard({ cfg, c, branch }: { cfg: BusinessConfig; c: Campaign; branch: Branch }) {
  const d = branch.pendingDecision;
  return (
    <div className="card company">
      <div className="company-art" aria-hidden="true">
        <Icon name={BUSINESS_ICON[c.businessId]} size={40} />
      </div>
      <dl className="facts">
        <div>
          <dt>{cfg.labels.location}</dt>
          <dd>{cfg.location[c.startup.location].label}</dd>
        </div>
        <div>
          <dt>{cfg.labels.equipment}</dt>
          <dd>{cfg.equipment[c.startup.equipment].label}</dd>
        </div>
        <div>
          <dt>Команда</dt>
          <dd>{cfg.team[d.team].label}</dd>
        </div>
        <div>
          <dt>Цена</dt>
          <dd>{fmtMoney(d.price)}</dd>
        </div>
        <div>
          <dt>Ветка</dt>
          <dd>{branch.name}</dd>
        </div>
        <div>
          <dt>Капитал</dt>
          <dd>{fmtMoney(c.startup.budget)}</dd>
        </div>
      </dl>
    </div>
  );
}

function Decisions({ tab, cfg, draft, setDraft, disabled }: { tab: Tab; cfg: BusinessConfig; draft: Decision; setDraft: (d: Decision) => void; disabled: boolean }) {
  const { min, max } = priceBounds(cfg);
  const step = cfg.basePrice >= 50_000 ? 1000 : cfg.basePrice >= 5_000 ? 100 : 10;
  if (tab === 'price') {
    const pct = Math.round((draft.price / cfg.basePrice - 1) * 100);
    return (
      <div className="stack">
        <label className="field">
          <span>
            Цена за {cfg.unit.one}: <strong>{fmtMoney(draft.price)}</strong> ({pct > 0 ? '+' : ''}
            {pct}% к базовой {fmtMoney(cfg.basePrice)})
          </span>
          <input type="range" min={min} max={max} step={step} value={draft.price} disabled={disabled} onChange={(e) => setDraft({ ...draft, price: Number(e.target.value) })} />
        </label>
        <label className="field inline">
          <span>Точное значение, ₸</span>
          <input
            type="number"
            min={min}
            max={max}
            step={10}
            value={draft.price}
            disabled={disabled}
            onChange={(e) => {
              const v = Math.round(Number(e.target.value) / 10) * 10;
              if (Number.isFinite(v)) setDraft({ ...draft, price: Math.min(max, Math.max(min, v)) });
            }}
          />
        </label>
        <p className="small muted">
          Диапазон {fmtMoney(min)} – {fmtMoney(max)} (70–150% базовой). <Term id="margin">Эластичность</Term> спроса в модели: {cfg.elasticity}.
        </p>
      </div>
    );
  }
  if (tab === 'team')
    return (
      <div className="stack">
        <Choice
          name="Размер команды"
          value={draft.team}
          disabled={disabled}
          onChange={(v) => setDraft({ ...draft, team: v })}
          options={TEAMS.map((t) => ({
            value: t,
            label: cfg.team[t].label,
            note: `${cfg.labels.payroll}: ${fmtMoney(cfg.team[t].payroll)}/мес • мощность ${fmtNum(cfg.team[t].capacity)} ${unitWord(cfg, cfg.team[t].capacity)} × оборудование`,
          }))}
        />
        <p className="small muted">Смена пакета — это другой размер команды с заранее заданными справедливыми условиями, а не сокращение зарплат конкретным людям.</p>
      </div>
    );
  if (tab === 'marketing')
    return (
      <Choice
        name="Маркетинг"
        value={draft.marketing}
        disabled={disabled}
        onChange={(v) => setDraft({ ...draft, marketing: v })}
        options={MARKETINGS.map((m) => ({ value: m, label: cfg.marketing[m].label, note: `${fmtMoney(cfg.marketing[m].spend)}/мес • ${cfg.marketing[m].note}` }))}
      />
    );
  if (tab === 'supplier')
    return (
      <Choice
        name={cfg.labels.supplier}
        value={draft.supplier}
        disabled={disabled}
        onChange={(v) => setDraft({ ...draft, supplier: v })}
        options={TIERS.map((t) => ({
          value: t,
          label: cfg.supplier[t].label,
          note: `Себестоимость ~${fmtMoney(Math.round(cfg.referenceUnitCost * cfg.supplier[t].costFactor))} • ${cfg.supplier[t].note}`,
        }))}
      />
    );
  return (
    <div className="stack">
      <label className={`check ${disabled ? 'disabled' : ''}`}>
        <input type="checkbox" checked={draft.training} disabled={disabled} onChange={(e) => setDraft({ ...draft, training: e.target.checked })} />
        <span>
          <strong>Обучение команды</strong> — разовый расход {fmtMoney(cfg.trainingCost)} в этом месяце, репутация +2 со следующего месяца.
        </span>
      </label>
      <p className="small muted">Профилактика оборудования, процессы доставки и управление загрузкой — в разработке (P1), в бете не влияют на расчёт.</p>
    </div>
  );
}

function Forecast({ cfg, c, branch, draft }: { cfg: BusinessConfig; c: Campaign; branch: Branch; draft: Decision }) {
  const known = c.mode === 'tutorial' ? eventForMonth(c.schedule, branch.state.month) : null;
  const fc = useMemo(() => {
    if (validateDecision(cfg, draft)) return null;
    return forecastMonth(cfg, branch.state, draft, c.startup, known);
  }, [cfg, branch.state, draft, c.startup, known]);
  if (!fc) return null;
  const { base, low, high } = fc;
  const u = (n: number) => `${fmtNum(n)} ${unitWord(cfg, n)}`;
  const range = (a: number, b: number, f: (n: number) => string) => (a === b ? f(a) : `${f(a)} … ${f(b)}`);
  return (
    <div className="card forecast">
      <h2 className="h4">Оценка месяца {branch.state.month} — ещё не результат</h2>
      <p className="small muted">
        {fc.eventKnown ? 'Учтено объявленное событие.' : 'Базовая оценка без события; диапазон — от падения спроса −30% до роста +25%. Разовые расходы событий не включены.'}
      </p>
      <table className="table">
        <tbody>
          <tr>
            <td>Ожидаемый спрос</td>
            <td className="num">{fc.eventKnown ? u(base.demand) : `~${u(base.demand)} (${range(low.demand, high.demand, u)})`}</td>
          </tr>
          <tr>
            <td>
              <Term id="capacity">Мощность</Term>
            </td>
            <td className="num">{u(base.capacity)}</td>
          </tr>
          <tr>
            <td>
              <Term id="revenue">Выручка</Term>
            </td>
            <td className="num">{fc.eventKnown ? fmtMoney(base.revenue) : range(low.revenue, high.revenue, fmtMoney)}</td>
          </tr>
          <tr>
            <td>
              <Term id="unitCost">Себестоимость</Term> единицы
            </td>
            <td className="num">{fmtMoney(base.unitCost)}</td>
          </tr>
          <tr>
            <td>
              <Term id="fixed">Постоянные расходы</Term>
            </td>
            <td className="num">{fmtMoney(base.fixedCost)}</td>
          </tr>
          {draft.training && (
            <tr>
              <td>Обучение (разово)</td>
              <td className="num">{fmtMoney(cfg.trainingCost)}</td>
            </tr>
          )}
          <tr>
            <td>
              <Term id="breakeven">Точка безубыточности</Term>
            </td>
            <td className="num">{base.breakEvenUnits === null ? 'недостижима (цена ≤ себестоимости)' : u(base.breakEvenUnits)}</td>
          </tr>
          <tr className="total">
            <td>Операционная прибыль (оценка)</td>
            <td className="num">{fc.eventKnown ? fmtSigned(base.operatingProfit) : range(low.operatingProfit, high.operatingProfit, fmtSigned)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function MentorList({ cfg, c, branch, draft }: { cfg: BusinessConfig; c: Campaign; branch: Branch; draft: Decision }) {
  const tips = useMemo(() => (validateDecision(cfg, draft) ? [] : mentorTips(cfg, c, branch, draft)), [cfg, c, branch, draft]);
  return (
    <ul className="tips">
      {tips.slice(0, 4).map((t) => (
        <li key={t.id} className={`tip tip-${t.level}`}>
          <div className="tip-title">
            <span aria-hidden="true">{t.level === 'warn' ? '!' : t.level === 'good' ? '✓' : 'i'}</span> {t.title}
            {t.roles.includes(c.role) && <span className="badge badge-role">Фокус роли</span>}
          </div>
          <dl>
            <dt>Что</dt>
            <dd>{t.what}</dd>
            <dt>Почему</dt>
            <dd>{t.why}</dd>
            <dt>Проверьте</dt>
            <dd>{t.check}</dd>
            <dt>Попробуйте</dt>
            <dd>{t.alt}</dd>
          </dl>
        </li>
      ))}
    </ul>
  );
}

function DialogModal({ d, onClose, onChoose }: { d: DialogSpec; onClose: () => void; onChoose: (id: string) => void }) {
  const [picked, setPicked] = useState<string | null>(null);
  const opt = d.options.find((o) => o.id === picked);
  return (
    <ModalLite title={`${d.npc} — ${d.npcRole}`} onClose={onClose}>
      <div className="chat">
        <div className="bubble npc">{d.intro}</div>
        {opt && (
          <>
            <div className="bubble me">{opt.text}</div>
            <div className="bubble npc">{opt.reply}</div>
            <Notice tone="info">
              Решение записано в план текущего месяца: {opt.consequence}
            </Notice>
            <button className="btn btn-primary" onClick={onClose}>
              Готово
            </button>
          </>
        )}
      </div>
      {!opt && (
        <div className="stack">
          {d.options.map((o) => (
            <button
              key={o.id}
              className="btn btn-option"
              onClick={() => {
                setPicked(o.id);
                onChoose(o.id);
              }}
            >
              {o.text}
              <span className="small muted">{o.consequence}</span>
            </button>
          ))}
        </div>
      )}
    </ModalLite>
  );
}


function MonthReport({
  cfg,
  c,
  branch,
  r,
  onClose,
  onFork,
  canFork,
}: {
  cfg: BusinessConfig;
  c: Campaign;
  branch: Branch;
  r: MonthResult;
  onClose: () => void;
  onFork: () => void;
  canFork: boolean;
}) {
  const ev = c.schedule.find((e) => e.id === r.eventId) ?? null;
  const u = (n: number) => `${fmtNum(n)} ${unitWord(cfg, n)}`;
  const explanations = explainMonth(cfg, r, ev?.title ?? null);
  const isLast = r.month === branch.history.length;
  return (
    <ModalLite title={`Отчёт месяца ${r.month} • ${branch.name}`} onClose={onClose} wide>
      <div className="stack">
        {ev ? (
          <Notice tone={ev.positive ? 'pos' : 'warn'}>
            <strong>{ev.title}.</strong> {ev.description} <em>Чему учит: {ev.lesson.toLowerCase()}.</em>
          </Notice>
        ) : (
          <Notice tone="info">Без внешнего события.</Notice>
        )}
        <div className="metrics metrics-sm">
          <Metric label="Выручка" value={fmtMoney(r.revenue)} sub={`${u(r.sold)} × ${fmtMoney(r.price)}`} />
          <Metric label="Опер. прибыль" value={fmtSigned(r.operatingProfit)} tone={r.operatingProfit >= 0 ? 'pos' : 'neg'} sub={r.marginPct !== null ? `маржа ${fmtPct(r.marginPct)}` : 'выручки нет'} />
          <Metric label="Деньги" value={fmtMoney(r.cashEnd)} tone={r.cashEnd < 0 ? 'neg' : undefined} sub={`было ${fmtMoney(r.cashStart)}`} />
          <Metric label="Загрузка" value={fmtPct(r.load * 100)} tone={r.load > 0.9 ? 'warn' : undefined} sub={`репутация ${r.reputationBefore} → ${r.reputationAfter}`} />
        </div>
        <div className="two-col">
          <table className="table">
            <caption>Постатейно</caption>
            <tbody>
              <tr>
                <td>Спрос / мощность</td>
                <td className="num">
                  {u(r.demand)} / {u(r.capacity)}
                </td>
              </tr>
              <tr>
                <td>Не обслужено</td>
                <td className="num">{u(r.unmetDemand)}</td>
              </tr>
              <tr>
                <td>Выручка</td>
                <td className="num">{fmtMoney(r.revenue)}</td>
              </tr>
              <tr>
                <td>
                  {cfg.labels.variable} ({u(r.sold)} × {fmtMoney(r.unitCost)})
                </td>
                <td className="num">{fmtMinus(r.variableCost)}</td>
              </tr>
              <tr>
                <td>{cfg.labels.rent}</td>
                <td className="num">{fmtMinus(r.fixedBreakdown.rent)}</td>
              </tr>
              <tr>
                <td>{cfg.labels.payroll}</td>
                <td className="num">{fmtMinus(r.fixedBreakdown.payroll)}</td>
              </tr>
              <tr>
                <td>Маркетинг</td>
                <td className="num">{fmtMinus(r.fixedBreakdown.marketing)}</td>
              </tr>
              <tr>
                <td>
                  {cfg.labels.utilities} / прочие
                </td>
                <td className="num">{fmtMinus(r.fixedBreakdown.utilities + r.fixedBreakdown.other)}</td>
              </tr>
              {r.eventExpense > 0 && (
                <tr>
                  <td>Расход события</td>
                  <td className="num">{fmtMinus(r.eventExpense)}</td>
                </tr>
              )}
              {r.trainingExpense > 0 && (
                <tr>
                  <td>Обучение</td>
                  <td className="num">{fmtMinus(r.trainingExpense)}</td>
                </tr>
              )}
              <tr className="total">
                <td>Операционная прибыль</td>
                <td className="num">{fmtSigned(r.operatingProfit)}</td>
              </tr>
            </tbody>
          </table>
          <div className="stack">
            <h3 className="h4">Почему так</h3>
            <ul className="bullets">
              {explanations.map((e, i) => (
                <li key={i}>{e}</li>
              ))}
            </ul>
            <p className="small muted">
              Спрос = база {fmtNum(cfg.baseDemand)} × локация {fmtNum1(r.factors.location)} × цена {r.factors.price.toFixed(2)} × маркетинг {r.factors.marketing.toFixed(2)} × репутация{' '}
              {r.factors.reputation.toFixed(2)} × событие {r.factors.event.toFixed(2)}. Налоги и амортизация не моделируются.
            </p>
          </div>
        </div>
        <div className="row gap wrap end">
          {isLast && branch.state.status === 'active' && (
            <button className="btn btn-primary" onClick={onClose}>
              Следующий месяц <Icon name="arrow" />
            </button>
          )}
          <button className="btn" onClick={onFork} disabled={!canFork} title={canFork ? '' : 'Достигнут лимит веток'}>
            <Icon name="branch" /> Попробовать иначе с месяца {r.month}
          </button>
          <button className="btn btn-ghost" onClick={() => navigate(`/game/${c.id}/report`)}>
            Отчёт кампании
          </button>
        </div>
      </div>
    </ModalLite>
  );
}
