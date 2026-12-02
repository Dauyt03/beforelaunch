import { useMemo, useState } from 'react';
import { useStore } from '../../app/store';
import { navigate } from '../../app/router';
import { NotFound } from '../../app/App';
import { BUSINESSES, CITIES, MARKETINGS, MODE_INFO, ROLE_INFO, TEAMS, TIERS, unitWord } from '../../data/businesses';
import { DIALOGS, type DialogSpec } from '../../data/content';
import {
  activeBranch,
  advanceDays,
  createBranch,
  finishEarly,
  MAX_BRANCHES,
  needsChoice,
  setActiveBranch,
  setChoice,
  updatePending,
} from '../../engine/branch';
import { copingStats, dayEvent, dayOfMonth, DAYS_IN_MONTH, forecastDay, monthOf, streakFor, TOTAL_DAYS } from '../../engine/day';
import { validateDecision, priceBounds } from '../../engine/validate';
import type { Branch, BusinessConfig, Campaign, DayResult, Decision, MonthResult } from '../../engine/types';
import { fmtMinus, fmtMoney, fmtNum, fmtNum1, fmtPct, fmtSigned } from '../../engine/util';
import { Choice, Confirm, Icon, Metric, Modal, Notice, Term, BUSINESS_ICON } from '../../components/ui';
import { explainMonth, mentorTips } from '../mentor/rules';

type Tab = 'price' | 'team' | 'marketing' | 'supplier' | 'ops';

const toneMark = (t: string | null) => (t === 'up' ? '▲' : t === 'down' ? '▼' : '•');
const toneLabel = (t: string | null) => (t === 'up' ? 'подъём' : t === 'down' ? 'спад' : 'обычно');

export function Game({ id }: { id: string }) {
  const store = useStore();
  const c = store.getCampaign(id);
  const [tab, setTab] = useState<Tab>('price');
  const [monthReport, setMonthReport] = useState<number | null>(null);
  const [dayDetail, setDayDetail] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tipsShownFor, setTipsShownFor] = useState<string | null>(null);
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [dialog, setDialog] = useState<DialogSpec | null>(null);
  const [viewMonth, setViewMonth] = useState<number | null>(null);

  if (!c) return <NotFound text="Такой игры нет на этом устройстве. Возможно, она была удалена или сохранена в другом браузере." />;
  const cfg = BUSINESSES[c.businessId];
  const branch = activeBranch(c);
  const draft = branch.pendingDecision;
  const st = branch.state;
  const active = st.status === 'active';
  const day = Math.min(st.day, TOTAL_DAYS);
  const month = monthOf(day);
  const dom = dayOfMonth(day);
  const lastDay: DayResult | undefined = branch.days[branch.days.length - 1];
  const todayEvent = active ? dayEvent(c, st.day) : null;
  const choiceNeeded = active && needsChoice(c, branch);
  const monthDays = branch.days.filter((d) => d.month === month);
  const mtd = {
    revenue: monthDays.reduce((a, d) => a + d.revenue, 0),
    profit: monthDays.reduce((a, d) => a + d.operatingProfit, 0),
  };
  const tipsKey = `${branch.id}:${st.day}`;
  const showTips = c.mode === 'tutorial' || tipsShownFor === tipsKey;
  const trainingDone = st.trainingMonth === month;
  const setDraft = (d: Decision) => store.updateCampaign(c.id, (cur) => updatePending(cur, branch.id, d));

  const run = (maxDays: number) => {
    if (busy || !active) return;
    const err = validateDecision(cfg, draft);
    if (err) return setError(err);
    if (choiceNeeded) return setError('Сначала выберите, как ответить на событие дня.');
    setError(null);
    setBusy(true);
    const decision = { ...draft };
    const startDay = st.day;
    try {
      const r = advanceDays(c, cfg, branch.id, decision, maxDays);
      store.updateCampaign(c.id, (cur) => {
        const b = activeBranch(cur);
        // защита от двойного клика: применяем, только если день не сдвинулся
        return b.id === branch.id && b.state.day === startDay ? r.campaign : cur;
      });
      const endDay = startDay + r.count - 1;
      if (r.count > 0 && dayOfMonth(endDay) === DAYS_IN_MONTH) setMonthReport(monthOf(endDay));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setTimeout(() => setBusy(false), 200);
    }
  };

  const fork = (forkDay: number) => {
    try {
      store.updateCampaign(c.id, (cur) => createBranch(cur, branch.id, forkDay).campaign);
      setMonthReport(null);
      setDayDetail(null);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const daysLeftInMonth = DAYS_IN_MONTH - dom + 1;
  const shownMonth = viewMonth ?? month;
  const monthStats = copingStats(branch.days.filter((d) => d.month === shownMonth));
  const fixedMonthly = cfg.location[c.startup.location].rent + cfg.team[draft.team].payroll + cfg.marketing[draft.marketing].spend + cfg.utilities + cfg.otherFixed;

  return (
    <div className="page game">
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
          <div className="month-pill" aria-label={`День ${day} из ${TOTAL_DAYS}`}>
            {active ? `День ${day}/${TOTAL_DAYS} · М${month}, д${dom}` : st.status === 'finished' ? 'Кампания завершена' : 'Нехватка средств'}
          </div>
          <label className="branch-select">
            <Icon name="branch" size={16} />
            <span className="sr-only">Активная ветка</span>
            <select value={branch.id} onChange={(e) => store.updateCampaign(c.id, (cur) => setActiveBranch(cur, e.target.value))}>
              {c.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                  {b.forkDay ? ` (с дня ${b.forkDay})` : ''}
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

      <div className="metrics">
        <Metric
          label="Доступные деньги"
          value={fmtMoney(st.cash)}
          tone={st.cash < 0 ? 'neg' : undefined}
          term="cashflow"
          example={`После запуска было ${fmtMoney(c.initialCash)}, сейчас ${fmtMoney(st.cash)}.`}
          sub={lastDay ? `вчера ${fmtSigned(lastDay.operatingProfit)}` : `депозит ${fmtMoney(st.deposit)} недоступен`}
        />
        <Metric label={`Выручка за месяц ${month}`} value={fmtMoney(mtd.revenue)} term="revenue" sub={`${monthDays.length} из ${DAYS_IN_MONTH} дней`} />
        <Metric
          label={`Прибыль за месяц ${month}`}
          value={fmtSigned(mtd.profit)}
          tone={monthDays.length ? (mtd.profit >= 0 ? 'pos' : 'neg') : undefined}
          term="profit"
          sub="операционная, без налогов"
        />
        <Metric label="Репутация" value={`${fmtNum1(st.reputation)}/100`} term="reputation" example={`Множитель спроса: ×${(0.75 + st.reputation / 200).toFixed(2)}`} sub="меняется каждый день" />
        <Metric
          label="Резерв / постоянные"
          value={`${fmtNum1(Math.max(0, st.cash) / fixedMonthly)} мес.`}
          term="reserve"
          tone={st.cash / fixedMonthly < 2 ? 'warn' : undefined}
          sub={`постоянные ${fmtMoney(fixedMonthly)}/мес`}
        />
      </div>

      {!active && (
        <Notice tone={st.status === 'finished' ? 'pos' : 'neg'}>
          {st.status === 'finished' ? (
            <>Ветка «{branch.name}» завершена{branch.days.length < TOTAL_DAYS ? ' досрочно (частичный отчёт)' : ''}. </>
          ) : (
            <>
              <strong>Нехватка средств в день {branch.days.length}:</strong> виртуальный дефицит финансирования {fmtMoney(-st.cash)}. Это не настоящий долг. Новые дни не
              рассчитываются.{' '}
            </>
          )}
          <span className="row gap wrap inline-actions">
            <button className="btn btn-sm btn-primary" onClick={() => navigate(`/game/${c.id}/report`)}>
              Открыть отчёт
            </button>
            <button className="btn btn-sm" onClick={() => navigate(`/game/${c.id}/compare`)}>
              Вернуться к прошлому дню
            </button>
          </span>
        </Notice>
      )}

      <div className="game-grid">
        {/* Левая колонка: календарь месяца и итоги дня */}
        <section className="col-left stack">
          <div className="card stack">
            <div className="row gap">
              <h2 className="h4 grow">Месяц {shownMonth}: подъёмы и спады</h2>
              <select aria-label="Месяц календаря" value={shownMonth} onChange={(e) => setViewMonth(Number(e.target.value))} className="select-sm">
                {Array.from({ length: Math.max(month, ...branch.days.map((d) => d.month)) }, (_, i) => i + 1).map((m) => (
                  <option key={m} value={m}>
                    М{m}
                  </option>
                ))}
              </select>
            </div>
            <MonthCalendar branch={branch} month={shownMonth} onPick={setDayDetail} />
            <div className="legend small">
              <span>
                <span className="cal-dot up" /> ▲ подъём
              </span>
              <span>
                <span className="cal-dot down" /> ▼ спад
              </span>
              <span>
                <span className="cal-dot choice" /> ваш выбор
              </span>
            </div>
          </div>
          {lastDay && <DayCard cfg={cfg} c={c} d={lastDay} heading={`Итоги дня ${lastDay.day} (М${lastDay.month}, д${lastDay.dayOfMonth})`} />}
        </section>

        {/* Центр: событие дня, решения, прогноз */}
        <section className="col-center stack">
          {active && todayEvent?.options && (
            <div className={`card stack today-choice tone-${todayEvent.tone}`} aria-live="polite">
              <div className="row gap">
                <span className="badge">Сегодня · день {day}</span>
                <span className="badge badge-warn">нужно решение</span>
              </div>
              <h2 className="h3">{todayEvent.title}</h2>
              <p>{todayEvent.text}</p>
              <div className="choice-list" role="radiogroup" aria-label={todayEvent.title}>
                {todayEvent.options.map((o) => (
                  <button
                    key={o.id}
                    role="radio"
                    aria-checked={branch.pendingChoice === o.id}
                    className={`btn btn-option ${branch.pendingChoice === o.id ? 'selected' : ''}`}
                    onClick={() => store.updateCampaign(c.id, (cur) => setChoice(cur, branch.id, o.id))}
                  >
                    {o.label}
                    <span className="small muted">{o.note}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {active && !todayEvent?.options && c.mode === 'tutorial' && todayEvent && (todayEvent.id === '@month' || todayEvent.id === '@incident') && (
            <Notice tone={todayEvent.tone === 'up' ? 'pos' : 'warn'}>
              <strong>Сегодня начинается: {todayEvent.title}.</strong> {todayEvent.text}
              <div className="small muted">Режим «Обучение» предупреждает о крупных событиях заранее.</div>
            </Notice>
          )}

          <div className="card">
            <div className="tabs" role="tablist" aria-label="Решения">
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
              <Decisions tab={tab} cfg={cfg} draft={draft} setDraft={setDraft} disabled={!active} trainingDone={trainingDone} />
              <p className="small muted">Решения действуют со следующего дня и до тех пор, пока вы их не поменяете. Зарплаты, аренда и реклама списываются по дням (1/30 в день).</p>
            </div>
          </div>

          {active && <DayForecast cfg={cfg} c={c} branch={branch} draft={draft} />}

          {active && (
            <div className="finish-bar">
              {error && <Notice tone="neg">{error}</Notice>}
              <div className="row gap wrap">
                <button className="btn btn-primary btn-lg" onClick={() => run(1)} disabled={busy || choiceNeeded} aria-busy={busy}>
                  {busy ? 'Расчёт…' : `Завершить день ${day}`} <Icon name="arrow" />
                </button>
                <button className="btn" onClick={() => run(7)} disabled={busy || choiceNeeded}>
                  +7 дней
                </button>
                <button className="btn" onClick={() => run(daysLeftInMonth)} disabled={busy || choiceNeeded}>
                  До конца месяца ({daysLeftInMonth})
                </button>
              </div>
              <div className="small muted">
                {choiceNeeded
                  ? 'Сегодня нужно ваше решение — выберите вариант выше.'
                  : 'Пропуск дней останавливается на событии с выбором и в конце месяца. Прошлые дни можно переиграть через Time Machine.'}
              </div>
              <button className="btn btn-ghost btn-sm align-start" onClick={() => setConfirmFinish(true)}>
                Завершить кампанию досрочно
              </button>
            </div>
          )}
        </section>

        {/* Правая колонка: как справляетесь, наставник, разговоры */}
        <aside className="col-right stack">
          <div className="card stack">
            <h2 className="h4">
              <Icon name="flag" /> Как вы справляетесь · М{shownMonth}
            </h2>
            {monthStats.best ? (
              <dl className="facts">
                <div>
                  <dt>Дней подъёма</dt>
                  <dd className="pos">▲ {monthStats.ups}</dd>
                </div>
                <div>
                  <dt>Дней спада</dt>
                  <dd className="neg">▼ {monthStats.downs}</dd>
                </div>
                <div>
                  <dt>Прибыль в день подъёма</dt>
                  <dd>{monthStats.avgUp !== null ? fmtSigned(monthStats.avgUp) : '—'}</dd>
                </div>
                <div>
                  <dt>Прибыль в день спада</dt>
                  <dd>{monthStats.avgDown !== null ? fmtSigned(monthStats.avgDown) : '—'}</dd>
                </div>
                <div>
                  <dt>Убыточных дней</dt>
                  <dd>
                    {monthStats.lossDays} (подряд до {monthStats.longestLoss})
                  </dd>
                </div>
                <div>
                  <dt>Ваших решений</dt>
                  <dd>{monthStats.choices}</dd>
                </div>
                <div>
                  <dt>Лучший день</dt>
                  <dd>
                    д{monthStats.best.dayOfMonth}: {fmtSigned(monthStats.best.operatingProfit)}
                  </dd>
                </div>
                <div>
                  <dt>Худший день</dt>
                  <dd>
                    д{monthStats.worst!.dayOfMonth}: {fmtSigned(monthStats.worst!.operatingProfit)}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="small muted">Статистика появится после первого дня месяца.</p>
            )}
          </div>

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
                .filter((d) => d.id === 'supplier' || st.day > 7)
                .map((d) => {
                  const key = `${c.id}:${branch.id}:${d.id}:m${month}`;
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
          trainingDone={trainingDone}
          onClose={() => setDialog(null)}
          onChoose={(optId) => {
            const o = dialog.options.find((x) => x.id === optId)!;
            const effect = { ...o.effect };
            if (effect.training && trainingDone) delete effect.training;
            setDraft({ ...draft, ...effect });
            store.markDialog(`${c.id}:${branch.id}:${dialog.id}:m${month}`, optId);
            store.recordEvidence(dialog.id === 'supplier' ? 'o_supplier' : 'p_dialog', c.id, branch.id, `Диалог: ${dialog.npc}`);
          }}
        />
      )}

      {monthReport !== null && branch.history[monthReport - 1] && (
        <MonthReport
          cfg={cfg}
          c={c}
          branch={branch}
          r={branch.history[monthReport - 1]}
          onClose={() => setMonthReport(null)}
          onFork={() => fork((monthReport - 1) * DAYS_IN_MONTH + 1)}
          canFork={c.branches.length < MAX_BRANCHES}
        />
      )}

      {dayDetail !== null && branch.days[dayDetail - 1] && (
        <Modal title={`День ${dayDetail} · ${branch.name}`} onClose={() => setDayDetail(null)}>
          <div className="stack">
            <DayCard cfg={cfg} c={c} d={branch.days[dayDetail - 1]} heading={null} />
            <div className="row gap wrap end">
              {branch.days[dayDetail - 1].dayOfMonth === DAYS_IN_MONTH && branch.history[branch.days[dayDetail - 1].month - 1] && (
                <button className="btn" onClick={() => (setMonthReport(branch.days[dayDetail - 1].month), setDayDetail(null))}>
                  Итоги месяца
                </button>
              )}
              <button className="btn btn-primary" onClick={() => fork(dayDetail)} disabled={c.branches.length >= MAX_BRANCHES}>
                <Icon name="branch" /> Переиграть с этого дня
              </button>
            </div>
            {c.branches.length >= MAX_BRANCHES && <p className="small muted">Достигнут лимит веток — удалите неактивную в Time Machine.</p>}
          </div>
        </Modal>
      )}

      {confirmFinish && (
        <Confirm
          title="Завершить кампанию досрочно?"
          text="Ветка будет помечена завершённой, вы получите частичный отчёт. Рассчитанные дни сохранятся, и вы сможете создать альтернативную ветку."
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

function MonthCalendar({ branch, month, onPick }: { branch: Branch; month: number; onPick: (day: number) => void }) {
  const cells = Array.from({ length: DAYS_IN_MONTH }, (_, i) => (month - 1) * DAYS_IN_MONTH + i + 1);
  const maxAbs = Math.max(1, ...branch.days.filter((d) => d.month === month).map((d) => Math.abs(d.operatingProfit)));
  return (
    <div className="calendar" role="grid" aria-label={`Календарь месяца ${month}`}>
      {cells.map((day) => {
        const d = branch.days[day - 1];
        const isToday = branch.state.status === 'active' && branch.state.day === day;
        if (!d)
          return (
            <div key={day} className={`cal-cell future ${isToday ? 'today' : ''}`} role="gridcell" aria-label={`День ${dayOfMonth(day)}${isToday ? ', сегодня' : ', ещё не наступил'}`}>
              <span className="cal-num">{dayOfMonth(day)}</span>
            </div>
          );
        const tone = d.streak ?? (d.tone === 'neutral' ? null : d.tone);
        const intensity = Math.min(1, Math.abs(d.operatingProfit) / maxAbs);
        return (
          <button
            key={day}
            className={`cal-cell ${tone ?? 'neutral'} ${d.choice ? 'chosen' : ''}`}
            style={{ ['--i' as string]: String(0.25 + intensity * 0.75) }}
            onClick={() => onPick(day)}
            aria-label={`День ${d.dayOfMonth}: ${d.title}, ${toneLabel(tone)}, прибыль ${fmtSigned(d.operatingProfit)}`}
            title={`${d.title} · ${fmtSigned(d.operatingProfit)}`}
          >
            <span className="cal-num">{d.dayOfMonth}</span>
            <span className="cal-mark" aria-hidden="true">
              {toneMark(tone)}
            </span>
            <span className={`cal-bar ${d.operatingProfit >= 0 ? 'pos' : 'neg'}`} aria-hidden="true" />
          </button>
        );
      })}
    </div>
  );
}

function DayCard({ cfg, c, d, heading }: { cfg: BusinessConfig; c: Campaign; d: DayResult; heading: string | null }) {
  const ev = dayEvent(c, d.day);
  const streak = streakFor(c, d.day);
  const opt = ev.options?.find((o) => o.id === d.choice);
  const u = (n: number) => `${fmtNum(n)} ${unitWord(cfg, n)}`;
  return (
    <div className={heading ? 'card stack' : 'stack'}>
      {heading && <h2 className="h4">{heading}</h2>}
      <div className={`day-event tone-${d.tone}`}>
        <div className="row gap wrap">
          <strong>
            {toneMark(d.tone)} {ev.title}
          </strong>
          {d.monthEventId && (ev.id === '@month' || ev.id === '@incident') && <span className="badge badge-warn">крупное событие месяца</span>}
        </div>
        <div className="small">{ev.text}</div>
        {opt && <div className="small">Ваш выбор: <strong>{opt.label}</strong> — {opt.note}</div>}
        {streak && (
          <div className={`small streak ${streak.tone}`}>
            {streak.tone === 'up' ? '▲' : '▼'} {streak.title}: {streak.text}
          </div>
        )}
      </div>
      <table className="table">
        <tbody>
          <tr>
            <td>Спрос / мощность / продано</td>
            <td className="num">
              {fmtNum(d.demand)} / {fmtNum(d.capacity)} / {u(d.sold)}
            </td>
          </tr>
          {d.unmetDemand > 0 && (
            <tr>
              <td>Не обслужено</td>
              <td className="num neg">{u(d.unmetDemand)}</td>
            </tr>
          )}
          <tr>
            <td>Выручка</td>
            <td className="num">{fmtMoney(d.revenue)}</td>
          </tr>
          <tr>
            <td>Переменные ({fmtMoney(d.unitCost)} × {fmtNum(d.sold)})</td>
            <td className="num">{fmtMinus(d.variableCost)}</td>
          </tr>
          <tr>
            <td>Постоянные (доля дня)</td>
            <td className="num">{fmtMinus(d.fixedCost)}</td>
          </tr>
          {d.eventExpense + d.trainingExpense > 0 && (
            <tr>
              <td>Разовые расходы</td>
              <td className="num">{fmtMinus(d.eventExpense + d.trainingExpense)}</td>
            </tr>
          )}
          <tr className="total">
            <td>Прибыль дня</td>
            <td className={`num ${d.operatingProfit >= 0 ? 'pos' : 'neg'}`}>{fmtSigned(d.operatingProfit)}</td>
          </tr>
          <tr>
            <td>Деньги на конец дня</td>
            <td className="num">{fmtMoney(d.cashEnd)}</td>
          </tr>
          <tr>
            <td>Репутация</td>
            <td className="num">
              {fmtNum1(d.reputationBefore)} → {fmtNum1(d.reputationAfter)}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function Decisions({
  tab,
  cfg,
  draft,
  setDraft,
  disabled,
  trainingDone,
}: {
  tab: Tab;
  cfg: BusinessConfig;
  draft: Decision;
  setDraft: (d: Decision) => void;
  disabled: boolean;
  trainingDone: boolean;
}) {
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
            note: `${cfg.labels.payroll}: ${fmtMoney(cfg.team[t].payroll)}/мес • мощность ${fmtNum(cfg.team[t].capacity)} ${unitWord(cfg, cfg.team[t].capacity)}/мес × оборудование`,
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
      <label className={`check ${disabled || trainingDone ? 'disabled' : ''}`}>
        <input
          type="checkbox"
          checked={draft.training}
          disabled={disabled || trainingDone}
          onChange={(e) => setDraft({ ...draft, training: e.target.checked })}
        />
        <span>
          <strong>Провести обучение команды сегодня</strong> — разовый расход {fmtMoney(cfg.trainingCost)}, репутация +2. Не чаще раза в месяц.
          {trainingDone && <span className="muted"> В этом месяце уже проводилось.</span>}
        </span>
      </label>
      <p className="small muted">Профилактика оборудования, процессы доставки и управление загрузкой — в разработке (P1), в бете не влияют на расчёт.</p>
    </div>
  );
}

function DayForecast({ cfg, c, branch, draft }: { cfg: BusinessConfig; c: Campaign; branch: Branch; draft: Decision }) {
  const fc = useMemo(() => {
    if (validateDecision(cfg, draft)) return null;
    if (draft.training && branch.state.trainingMonth === monthOf(branch.state.day)) return null;
    return forecastDay(cfg, c, branch.state, draft, branch.pendingChoice);
  }, [cfg, c, branch.state, draft, branch.pendingChoice]);
  if (!fc) return null;
  const { base, low, high } = fc;
  const u = (n: number) => `${fmtNum(n)} ${unitWord(cfg, n)}`;
  const range = (a: number, b: number, f: (n: number) => string) => (a === b ? f(a) : `${f(a)} … ${f(b)}`);
  return (
    <div className="card forecast">
      <h2 className="h4">Оценка дня {branch.state.day} — ещё не результат</h2>
      <p className="small muted">
        Что именно случится сегодня, станет известно после завершения дня. Диапазон — обычный разброс дня (спрос −20%…+30%).
        {fc.monthEventKnown ? ' Учтено уже известное событие месяца.' : ''}
      </p>
      <table className="table">
        <tbody>
          <tr>
            <td>Ожидаемый спрос</td>
            <td className="num">{range(low.demand, high.demand, u)}</td>
          </tr>
          <tr>
            <td>
              <Term id="capacity">Мощность</Term> на сегодня
            </td>
            <td className="num">{u(base.capacity)}</td>
          </tr>
          <tr>
            <td>
              <Term id="revenue">Выручка</Term>
            </td>
            <td className="num">{range(low.revenue, high.revenue, fmtMoney)}</td>
          </tr>
          <tr>
            <td>
              <Term id="fixed">Постоянные расходы</Term> (доля дня)
            </td>
            <td className="num">{fmtMoney(base.fixedCost)}</td>
          </tr>
          {base.eventExpense + base.trainingExpense > 0 && (
            <tr>
              <td>Разовые расходы (выбор, обучение)</td>
              <td className="num">{fmtMoney(base.eventExpense + base.trainingExpense)}</td>
            </tr>
          )}
          <tr className="total">
            <td>Прибыль дня (оценка)</td>
            <td className="num">{range(low.operatingProfit, high.operatingProfit, fmtSigned)}</td>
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

function DialogModal({ d, onClose, onChoose, trainingDone }: { d: DialogSpec; onClose: () => void; onChoose: (id: string) => void; trainingDone: boolean }) {
  const [picked, setPicked] = useState<string | null>(null);
  const opt = d.options.find((o) => o.id === picked);
  return (
    <Modal title={`${d.npc} — ${d.npcRole}`} onClose={onClose}>
      <div className="chat">
        <div className="bubble npc">{d.intro}</div>
        {opt && (
          <>
            <div className="bubble me">{opt.text}</div>
            <div className="bubble npc">{opt.reply}</div>
            <Notice tone="info">
              Решение записано в план: {opt.consequence}
              {opt.effect.training && trainingDone ? ' Обучение в этом месяце уже было — повторно не назначено.' : ''}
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
    </Modal>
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
  const days = branch.days.filter((d) => d.month === r.month);
  const st = copingStats(days);
  const isLast = r.month === branch.history.length;
  return (
    <Modal title={`Итоги месяца ${r.month} • ${branch.name}`} onClose={onClose} wide>
      <div className="stack">
        {ev ? (
          <Notice tone={ev.positive ? 'pos' : 'warn'}>
            <strong>Крупное событие: {ev.title}.</strong> {ev.description} <em>Чему учит: {ev.lesson.toLowerCase()}.</em>
          </Notice>
        ) : (
          <Notice tone="info">В этом месяце не было крупного события — только ежедневные подъёмы и спады.</Notice>
        )}
        <div className="metrics metrics-sm">
          <Metric label="Выручка" value={fmtMoney(r.revenue)} sub={`${u(r.sold)} продано`} />
          <Metric label="Опер. прибыль" value={fmtSigned(r.operatingProfit)} tone={r.operatingProfit >= 0 ? 'pos' : 'neg'} sub={r.marginPct !== null ? `маржа ${fmtPct(r.marginPct)}` : 'выручки нет'} />
          <Metric label="Деньги" value={fmtMoney(r.cashEnd)} tone={r.cashEnd < 0 ? 'neg' : undefined} sub={`было ${fmtMoney(r.cashStart)}`} />
          <Metric label="Загрузка" value={fmtPct(r.load * 100)} tone={r.load > 0.9 ? 'warn' : undefined} sub={`репутация ${fmtNum1(r.reputationBefore)} → ${fmtNum1(r.reputationAfter)}`} />
        </div>
        <div className="card coping">
          <h3 className="h4">
            <Icon name="flag" /> Как вы справлялись
          </h3>
          <ul className="bullets">
            <li>
              Дней подъёма: <strong className="pos">▲ {st.ups}</strong>, дней спада: <strong className="neg">▼ {st.downs}</strong>.
            </li>
            <li>
              Средняя прибыль в день подъёма — {st.avgUp !== null ? fmtSigned(st.avgUp) : '—'}, в день спада — {st.avgDown !== null ? fmtSigned(st.avgDown) : '—'}.
            </li>
            <li>
              Убыточных дней: {st.lossDays}, самая длинная серия — {st.longestLoss} {st.longestLoss === 1 ? 'день' : 'дн.'}.
            </li>
            <li>
              Ваших решений по событиям: {st.choices}.{' '}
              {days
                .filter((d) => d.choice)
                .map((d) => {
                  const o = dayEvent(c, d.day).options?.find((x) => x.id === d.choice);
                  return `д${d.dayOfMonth} «${d.title}» → ${o?.label ?? d.choice}`;
                })
                .join('; ')}
            </li>
            {st.best && st.worst && (
              <li>
                Лучший день — д{st.best.dayOfMonth} ({st.best.title}, {fmtSigned(st.best.operatingProfit)}), худший — д{st.worst.dayOfMonth} ({st.worst.title},{' '}
                {fmtSigned(st.worst.operatingProfit)}).
              </li>
            )}
          </ul>
        </div>
        <div className="two-col">
          <table className="table">
            <caption>Постатейно за месяц</caption>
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
                <td>{cfg.labels.variable}</td>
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
                <td>{cfg.labels.utilities} / прочие</td>
                <td className="num">{fmtMinus(r.fixedBreakdown.utilities + r.fixedBreakdown.other)}</td>
              </tr>
              {r.eventExpense > 0 && (
                <tr>
                  <td>Расходы событий и выборов</td>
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
            <p className="small muted">Налоги и амортизация не моделируются. Ежедневные события и полосы одинаковы для всех веток; различаются только ваши решения и выборы.</p>
          </div>
        </div>
        <div className="row gap wrap end">
          {isLast && branch.state.status === 'active' && (
            <button className="btn btn-primary" onClick={onClose}>
              Следующий месяц <Icon name="arrow" />
            </button>
          )}
          <button className="btn" onClick={onFork} disabled={!canFork} title={canFork ? '' : 'Достигнут лимит веток'}>
            <Icon name="branch" /> Переиграть месяц {r.month}
          </button>
          <button className="btn btn-ghost" onClick={() => navigate(`/game/${c.id}/report`)}>
            Отчёт кампании
          </button>
        </div>
      </div>
    </Modal>
  );
}
