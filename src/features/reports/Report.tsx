import { useState } from 'react';
import { useStore } from '../../app/store';
import { navigate } from '../../app/router';
import { NotFound } from '../../app/App';
import { BUSINESSES, CITIES, MODE_INFO, unitWord } from '../../data/businesses';
import { breakevenQuiz, buildChecklist, DISCLAIMER, MODEL_LIMITATIONS, QUIZZES, SKILLS, type Quiz } from '../../data/content';
import { activeBranch, setActiveBranch } from '../../engine/branch';
import { cashSeries, summarize } from '../../engine/metrics';
import { startupCosts } from '../../engine/createCampaign';
import { CAMPAIGN_MONTHS } from '../../engine/calculateMonth';
import { fmtMoney, fmtMinus, fmtNum, fmtSigned, fmtPct } from '../../engine/util';
import { explainMonth } from '../mentor/rules';
import { passportStatus } from '../passport/passportStatus';
import { Icon, Metric, Notice, Term, download } from '../../components/ui';
import { BarChart, LineChart } from '../../components/charts';
import type { Campaign } from '../../engine/types';

export function Report({ id }: { id: string }) {
  const store = useStore();
  const c = store.getCampaign(id);
  if (!c) return <NotFound text="Такой игры нет на этом устройстве." />;
  const cfg = BUSINESSES[c.businessId];
  const branch = activeBranch(c);
  const s = summarize(c, branch);
  const costs = startupCosts(cfg, c.startup);
  const h = branch.history;
  const last = h[h.length - 1];
  const u = (n: number) => `${fmtNum(n)} ${unitWord(cfg, n)}`;
  const partial = h.length < CAMPAIGN_MONTHS;
  const checklist = buildChecklist(cfg, c.branches);
  const status = passportStatus(store.save);
  const generatedAt = new Date().toLocaleString('ru-KZ');

  const quizzes: Quiz[] = [
    breakevenQuiz(cfg, branch),
    QUIZZES.q_revenue_profit,
    QUIZZES.q_cashflow,
    QUIZZES.q_price_demand,
    QUIZZES.q_orders_change,
    QUIZZES.q_overload,
    QUIZZES.q_supplier_tradeoff,
    QUIZZES.q_reserve,
    QUIZZES.q_branches,
  ].filter((q): q is Quiz => !!q);

  const exportJson = () =>
    download(
      `beforelaunch-${c.id}.json`,
      JSON.stringify({ disclaimer: DISCLAIMER, exportedAt: new Date().toISOString(), schemaVersion: 1, campaigns: [c], skillsEvidence: [], quizAnswers: {}, checklist: {}, notes: {}, dialogsDone: {}, lastCampaignId: c.id }, null, 2),
    );
  const exportText = () => download(`beforelaunch-${c.id}.txt`, reportText(c, store.save.notes[c.id] ?? ''), 'text/plain;charset=utf-8');

  return (
    <div className="page report">
      <div className="no-print">
        <button className="link-back" onClick={() => navigate(`/game/${c.id}`)}>
          <Icon name="back" /> К игре
        </button>
      </div>
      <header className="stack">
        <h1>
          Отчёт: {c.name} {partial && <span className="badge badge-warn">частичный</span>}
        </h1>
        <div className="meta">
          <span>{cfg.name}</span>
          <span>{CITIES[c.cityId].name}</span>
          <span>{MODE_INFO[c.mode].name}</span>
          <span>Ветка: {branch.name}</span>
          <span>ID: {c.id}</span>
          <span>Модель {c.modelVersion}</span>
          <span>Данные: {c.dataVersion}</span>
          <span>Сформирован: {generatedAt}</span>
        </div>
        {c.branches.length > 1 && (
          <label className="field inline no-print">
            <span>Отчёт по ветке</span>
            <select value={branch.id} onChange={(e) => store.updateCampaign(c.id, (cur) => setActiveBranch(cur, e.target.value))}>
              {c.branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <Notice tone="warn">{DISCLAIMER}</Notice>
        {c.presetLabel && <Notice tone="info">{c.presetLabel}.</Notice>}
      </header>

      {h.length === 0 ? (
        <Notice tone="info">В этой ветке ещё нет рассчитанных месяцев — отчёт появится после первого месяца.</Notice>
      ) : (
        <>
          <div className="metrics">
            <Metric label="Деньги сейчас" value={fmtMoney(s.endCash)} tone={s.endCash < 0 ? 'neg' : undefined} sub={`после запуска было ${fmtMoney(s.startCash)}`} />
            <Metric label="Суммарная выручка" value={fmtMoney(s.totalRevenue)} term="revenue" sub="оборот, не прибыль" />
            <Metric label="Операционная прибыль" value={fmtSigned(s.totalProfit)} tone={s.totalProfit >= 0 ? 'pos' : 'neg'} term="profit" sub={`за ${h.length} мес.`} />
            <Metric label="Минимальный остаток" value={fmtMoney(s.minCash)} tone={s.minCash < 0 ? 'neg' : undefined} term="gap" />
            <Metric label="Худший месяц" value={s.worstMonth ? `М${s.worstMonth.month}: ${fmtSigned(s.worstMonth.operatingProfit)}` : '—'} sub={`кризисных месяцев: ${s.crisisMonths}`} />
          </div>
          {s.endCash < 0 && (
            <Notice tone="neg">Виртуальный дефицит финансирования {fmtMoney(-s.endCash)}. Это учебный результат, а не реальный долг.</Notice>
          )}

          <div className="two-col">
            <section className="card">
              <h2 className="h3">Деньги</h2>
              <LineChart series={[{ name: branch.name, color: '#3B82F6', points: cashSeries(c, branch).map((p) => ({ x: p.month, y: p.cash })) }]} xMax={CAMPAIGN_MONTHS} title="Остаток денег по месяцам" />
              {partial && <p className="small muted">Нерассчитанные месяцы не изображаются.</p>}
            </section>
            <section className="card">
              <h2 className="h3">Выручка и расходы</h2>
              <BarChart
                title="Выручка и все расходы по месяцам"
                rows={h.map((r) => ({ label: `М${r.month}`, revenue: r.revenue, costs: r.variableCost + r.fixedCost + r.eventExpense + r.trainingExpense }))}
              />
            </section>
          </div>

          <section className="card">
            <h2 className="h3">Запуск и месяцы</h2>
            <div className="two-col">
              <table className="table">
                <caption>Бюджет запуска</caption>
                <tbody>
                  <tr>
                    <td>Виртуальный капитал</td>
                    <td className="num">{fmtMoney(c.startup.budget)}</td>
                  </tr>
                  <tr>
                    <td>{cfg.labels.equipment}</td>
                    <td className="num">{fmtMinus(costs.equipment)}</td>
                  </tr>
                  <tr>
                    <td>{cfg.labels.setup}</td>
                    <td className="num">{fmtMinus(costs.setup)}</td>
                  </tr>
                  <tr>
                    <td>Депозит (актив)</td>
                    <td className="num">{fmtMinus(costs.deposit)}</td>
                  </tr>
                  <tr>
                    <td>Стартовый маркетинг</td>
                    <td className="num">{fmtMinus(costs.launchMarketing)}</td>
                  </tr>
                  <tr className="total">
                    <td>Свободные деньги после запуска</td>
                    <td className="num">{fmtMoney(costs.initialCash)}</td>
                  </tr>
                </tbody>
              </table>
              <table className="table">
                <caption>Итоги ветки</caption>
                <tbody>
                  <tr>
                    <td>Выручка</td>
                    <td className="num">{fmtMoney(s.totalRevenue)}</td>
                  </tr>
                  <tr>
                    <td>Переменные расходы</td>
                    <td className="num">{fmtMinus(s.totalVariable)}</td>
                  </tr>
                  <tr>
                    <td>Постоянные расходы</td>
                    <td className="num">{fmtMinus(s.totalFixed)}</td>
                  </tr>
                  <tr>
                    <td>Расходы событий и обучение</td>
                    <td className="num">{fmtMinus(s.totalEvent + s.totalTraining)}</td>
                  </tr>
                  <tr className="total">
                    <td>Операционная прибыль</td>
                    <td className="num">{fmtSigned(s.totalProfit)}</td>
                  </tr>
                  <tr>
                    <td>Обслужено / потеряно</td>
                    <td className="num">
                      {u(s.served)} / {u(s.unmet)}
                    </td>
                  </tr>
                  <tr>
                    <td>
                      <Term id="breakeven">Безубыточность</Term> при текущих настройках
                    </td>
                    <td className="num">{last?.breakEvenUnits != null ? u(last.breakEvenUnits) : 'недостижима'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="table-scroll">
              <table className="table">
                <thead>
                  <tr>
                    <th>Месяц</th>
                    <th>Событие</th>
                    <th className="num">Продажи</th>
                    <th className="num">Выручка</th>
                    <th className="num">Прибыль</th>
                    <th className="num">Деньги</th>
                    <th className="num">Загрузка</th>
                  </tr>
                </thead>
                <tbody>
                  {h.map((r) => (
                    <tr key={r.month}>
                      <td>М{r.month}</td>
                      <td>{c.schedule.find((e) => e.id === r.eventId)?.title ?? '—'}</td>
                      <td className="num">{fmtNum(r.sold)}</td>
                      <td className="num">{fmtMoney(r.revenue)}</td>
                      <td className={`num ${r.operatingProfit < 0 ? 'neg' : 'pos'}`}>{fmtSigned(r.operatingProfit)}</td>
                      <td className="num">{fmtMoney(r.cashEnd)}</td>
                      <td className="num">{fmtPct(r.load * 100)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="card">
            <h2 className="h3">Разбор решений по месяцам</h2>
            {h.map((r) => (
              <details key={r.month}>
                <summary>
                  Месяц {r.month}: {fmtSigned(r.operatingProfit)}
                </summary>
                <ul className="bullets">
                  {explainMonth(cfg, r, c.schedule.find((e) => e.id === r.eventId)?.title ?? null).map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              </details>
            ))}
            <div className="row gap wrap no-print">
              <button className="btn" onClick={() => navigate(`/game/${c.id}/compare`)}>
                <Icon name="branch" /> Сравнить ветки ({c.branches.length})
              </button>
            </div>
          </section>

          <section className="card stack no-print">
            <h2 className="h3">Проверь себя</h2>
            <p className="small muted">Ответы проверяются по ключу и подтверждают навыки в паспорте. Можно отвечать повторно.</p>
            {quizzes.map((q) => (
              <QuizCard key={q.id} q={q} campaignId={c.id} />
            ))}
          </section>
        </>
      )}

      <section className="card stack">
        <h2 className="h3">Навыки (Founder Passport)</h2>
        <div className="skills-mini">
          {SKILLS.map((sk) => {
            const done = sk.criteria.filter((cr) => status[cr.id].state === 'done').length;
            const tested = sk.criteria.filter((cr) => status[cr.id].state !== 'untested').length;
            return (
              <div key={sk.id} className="skill-mini">
                <strong>{sk.name}</strong>
                <span>{tested === 0 ? 'Не проверялось' : `${done} из 3 критериев`}</span>
              </div>
            );
          })}
        </div>
        <button className="btn no-print" onClick={() => navigate('/passport')}>
          Открыть паспорт
        </button>
      </section>

      <section className="card stack">
        <h2 className="h3">Game to Reality — что проверить до реального запуска</h2>
        <ul className="checklist">
          {checklist.map((it) => {
            const key = `${c.id}:${it.id}`;
            return (
              <li key={it.id}>
                <label className="check">
                  <input type="checkbox" checked={!!store.save.checklist[key]} onChange={(e) => store.setChecklist(key, e.target.checked)} />
                  <span>
                    {it.text} {it.reason && <span className="badge badge-warn">{it.reason}</span>}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
        <label className="field">
          <span>Заметки (до 500 символов, без личных данных)</span>
          <textarea rows={3} maxLength={500} value={store.save.notes[c.id] ?? ''} onChange={(e) => store.setNote(c.id, e.target.value)} />
        </label>
      </section>

      <section className="card stack">
        <h2 className="h3">Ограничения модели</h2>
        <ul className="bullets small">
          {MODEL_LIMITATIONS.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
      </section>

      <div className="row gap wrap no-print">
        <button className="btn" onClick={exportJson}>
          <Icon name="download" /> Экспорт JSON
        </button>
        <button className="btn" onClick={exportText}>
          <Icon name="download" /> Экспорт текста
        </button>
        <button className="btn" onClick={() => window.print()}>
          <Icon name="print" /> Печать / PDF
        </button>
        <button className="btn btn-primary" onClick={() => navigate(`/setup?business=${c.businessId}&role=${c.role}&mode=${c.mode}`)}>
          Новая попытка
        </button>
      </div>
    </div>
  );
}

function QuizCard({ q, campaignId }: { q: Quiz; campaignId: string }) {
  const store = useStore();
  const [picked, setPicked] = useState<number | null>(null);
  const prev = store.save.quizAnswers[q.id];
  return (
    <fieldset className="quiz">
      <legend>{q.question}</legend>
      {q.options.map((o, i) => (
        <label key={i} className={`check ${picked !== null && i === q.correct ? 'correct' : ''} ${picked === i && i !== q.correct ? 'wrong' : ''}`}>
          <input
            type="radio"
            name={q.id}
            checked={picked === i}
            onChange={() => {
              setPicked(i);
              store.answerQuiz(q, i, campaignId);
            }}
          />
          <span>{o}</span>
        </label>
      ))}
      {picked !== null && (
        <Notice tone={picked === q.correct ? 'pos' : 'warn'}>
          {picked === q.correct ? 'Верно. ' : 'Пока нет. '}
          {q.explanation}
        </Notice>
      )}
      {picked === null && prev && <p className="small muted">Ранее: {prev.correct ? 'верный ответ' : 'неверный ответ'}.</p>}
    </fieldset>
  );
}

function reportText(c: Campaign, note: string) {
  const cfg = BUSINESSES[c.businessId];
  const lines: string[] = [];
  lines.push(`BeforeLaunch — отчёт кампании`);
  lines.push(DISCLAIMER);
  lines.push(`ID: ${c.id} | Модель ${c.modelVersion} | Данные: ${c.dataVersion} | Дата: ${new Date().toISOString()}`);
  lines.push(`${c.name} — ${cfg.name}, ${CITIES[c.cityId].name}, режим «${MODE_INFO[c.mode].name}»`);
  lines.push(`Капитал ${fmtMoney(c.startup.budget)}, свободные деньги после запуска ${fmtMoney(c.initialCash)}`);
  for (const b of c.branches) {
    const s = summarize(c, b);
    lines.push('');
    lines.push(`Ветка «${b.name}»: ${b.history.length}/${CAMPAIGN_MONTHS} мес., выручка ${fmtMoney(s.totalRevenue)}, прибыль ${fmtSigned(s.totalProfit)}, деньги ${fmtMoney(s.endCash)}, минимум ${fmtMoney(s.minCash)}`);
    for (const r of b.history) {
      const ev = c.schedule.find((e) => e.id === r.eventId);
      lines.push(`  М${r.month}${ev ? ` [${ev.title}]` : ''}: продано ${r.sold}, выручка ${fmtMoney(r.revenue)}, прибыль ${fmtSigned(r.operatingProfit)}, деньги ${fmtMoney(r.cashEnd)}`);
    }
  }
  lines.push('');
  lines.push('Ограничения модели:');
  MODEL_LIMITATIONS.forEach((l) => lines.push(`- ${l}`));
  if (note) {
    lines.push('');
    lines.push(`Заметки: ${note}`);
  }
  return lines.join('\n');
}
