import { useEffect, useState } from 'react';
import { useStore } from '../../app/store';
import { navigate } from '../../app/router';
import { NotFound } from '../../app/App';
import { BUSINESSES, unitWord } from '../../data/businesses';
import { createBranch, deleteBranch, getBranch, MAX_BRANCHES, setActiveBranch } from '../../engine/branch';
import { cashSeries, compareBranches } from '../../engine/metrics';
import { CAMPAIGN_MONTHS } from '../../engine/calculateMonth';
import type { BusinessConfig, Decision } from '../../engine/types';
import { fmtMoney, fmtNum, fmtSigned } from '../../engine/util';
import { Confirm, Icon, Notice } from '../../components/ui';
import { LineChart } from '../../components/charts';

const COLORS = ['#3B82F6', '#D97706', '#7C3AED', '#0F766E', '#BE185D'];
const DASH = [undefined, '7 5', '2 4', '10 3 2 3', '4 2'];

function fmtDecisionValue(cfg: BusinessConfig, key: keyof Decision, v: unknown) {
  if (key === 'price') return fmtMoney(v as number);
  if (key === 'team') return cfg.team[v as Decision['team']].label;
  if (key === 'marketing') return cfg.marketing[v as Decision['marketing']].label;
  if (key === 'supplier') return cfg.supplier[v as Decision['supplier']].label;
  return v ? 'да' : 'нет';
}

export function Compare({ id }: { id: string }) {
  const store = useStore();
  const c = store.getCampaign(id);
  const [aId, setAId] = useState<string>('');
  const [bId, setBId] = useState<string>('');
  const [srcId, setSrcId] = useState<string>('');
  const [forkMonthSel, setForkMonth] = useState<number | null>(null);
  const [toDelete, setToDelete] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const branches = c?.branches ?? [];
  const a = branches.find((x) => x.id === aId) ?? branches[0];
  const b = branches.find((x) => x.id === bId) ?? branches.find((x) => x.id !== a?.id);
  const src = branches.find((x) => x.id === srcId) ?? (c ? getBranch(c, c.activeBranchId) : undefined);
  const cmp = c && a && b ? compareBranches(c, a, b) : null;
  const forkMonth = Math.min(forkMonthSel ?? src?.history.length ?? 1, Math.max(1, src?.history.length ?? 1));

  // Подтверждения навыков: сравнение двух рассчитанных веток
  useEffect(() => {
    if (!c || !cmp || !a || !b || cmp.common === 0 || !cmp.diffs.length) return;
    store.recordEvidence('r_branches', c.id, b.id, `Сравнение «${a.name}» и «${b.name}»`);
    const keys = new Set(cmp.diffs.flatMap((d) => d.changes.map((x) => x.key)));
    if (keys.has('marketing') || keys.has('price')) store.recordEvidence('m_compare', c.id, b.id, 'Сравнены ветки с разным маркетингом/ценой');
    if (keys.has('team')) store.recordEvidence('p_team', c.id, b.id, 'Сравнены ветки с разной командой');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [c?.id, a?.id, b?.id, cmp?.common, cmp?.diffs.length]);

  if (!c) return <NotFound text="Такой игры нет на этом устройстве." />;
  const cfg = BUSINESSES[c.businessId];
  const u = (n: number) => `${fmtNum(n)} ${unitWord(cfg, n)}`;

  const doFork = () => {
    if (!src) return;
    try {
      store.updateCampaign(c.id, (cur) => createBranch(cur, src.id, forkMonth).campaign);
      navigate(`/game/${c.id}`);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const series = branches.map((br, i) => ({
    name: br.name,
    color: COLORS[i % COLORS.length],
    dash: DASH[i % DASH.length],
    points: cashSeries(c, br).map((p) => ({ x: p.month, y: p.cash })),
  }));

  const row = (label: string, fa: (s: NonNullable<typeof cmp>['a']) => string, better?: (x: NonNullable<typeof cmp>['a']) => number) => {
    if (!cmp) return null;
    const va = better?.(cmp.a);
    const vb = better?.(cmp.b);
    return (
      <tr>
        <td>{label}</td>
        <td className="num">
          {fa(cmp.a)} {va !== undefined && vb !== undefined && va > vb && <span className="badge badge-pos">выше</span>}
        </td>
        <td className="num">
          {fa(cmp.b)} {va !== undefined && vb !== undefined && vb > va && <span className="badge badge-pos">выше</span>}
        </td>
      </tr>
    );
  };

  return (
    <div className="page">
      <button className="link-back" onClick={() => navigate(`/game/${c.id}`)}>
        <Icon name="back" /> К игре
      </button>
      <h1>
        <Icon name="clock" size={26} /> Time Machine — {c.name}
      </h1>
      <p className="lead">
        Вернитесь к снимку до решения любого рассчитанного месяца, измените решение и сравните. Внешние события в ветках одинаковы, исходная ветка не удаляется.
      </p>
      {c.presetLabel && <Notice tone="info">{c.presetLabel}. Ветки рассчитаны настоящим движком; вы можете создать собственную альтернативу.</Notice>}

      <div className="two-col">
        <section className="card stack">
          <h2 className="h3">Ветки ({branches.length}/{MAX_BRANCHES})</h2>
          <ul className="branch-list">
            {branches.map((br, i) => (
              <li key={br.id} className={br.id === c.activeBranchId ? 'active' : ''}>
                <span className="swatch-line" style={{ background: COLORS[i % COLORS.length] }} aria-hidden="true" />
                <div className="grow">
                  <strong>{br.name}</strong> {br.id === c.activeBranchId && <span className="badge">активная</span>}
                  <div className="small muted">
                    {br.forkMonth ? `Ответвлена от «${branches.find((x) => x.id === br.parentId)?.name ?? 'удалённой ветки'}» до месяца ${br.forkMonth}` : 'Исходная история'} •
                    рассчитано {br.history.length}/{CAMPAIGN_MONTHS} • деньги {fmtMoney(br.state.cash)}
                    {br.state.status === 'cash_shortfall' && ' • дефицит'}
                  </div>
                </div>
                <div className="row gap">
                  {br.id !== c.activeBranchId && (
                    <button className="btn btn-sm" onClick={() => store.updateCampaign(c.id, (cur) => setActiveBranch(cur, br.id))}>
                      Сделать активной
                    </button>
                  )}
                  <button
                    className="btn btn-sm"
                    onClick={() => {
                      store.updateCampaign(c.id, (cur) => setActiveBranch(cur, br.id));
                      navigate(`/game/${c.id}`);
                    }}
                  >
                    Открыть
                  </button>
                  {br.id !== c.activeBranchId && (
                    <button className="icon-btn" aria-label={`Удалить ветку ${br.name}`} onClick={() => setToDelete(br.id)}>
                      <Icon name="trash" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </section>

        <section className="card stack">
          <h2 className="h3">Создать альтернативу</h2>
          {src && src.history.length > 0 ? (
            <>
              <label className="field">
                <span>Из ветки</span>
                <select
                  value={src.id}
                  onChange={(e) => {
                    setSrcId(e.target.value);
                    setForkMonth(null);
                  }}
                >
                  {branches.map((br) => (
                    <option key={br.id} value={br.id} disabled={!br.history.length}>
                      {br.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span>Вернуться к снимку до решения месяца</span>
                <select value={forkMonth} onChange={(e) => setForkMonth(Number(e.target.value))}>
                  {src.history.map((r) => {
                    const ev = c.schedule.find((e) => e.id === r.eventId);
                    return (
                      <option key={r.month} value={r.month}>
                        Месяц {r.month} — деньги на старте {fmtMoney(r.cashStart)}
                        {ev ? ` • ${ev.title}` : ''}
                      </option>
                    );
                  })}
                </select>
              </label>
              <p className="small muted">
                Новая ветка начнёт месяц {forkMonth} с той же наличностью и репутацией. Месяцы до {forkMonth} копируются; результат месяца {forkMonth} не копируется. Решение
                месяца будет предзаполнено — измените его в игре.
              </p>
              {error && <Notice tone="neg">{error}</Notice>}
              <button className="btn btn-primary" onClick={doFork} disabled={branches.length >= MAX_BRANCHES}>
                <Icon name="branch" /> Создать альтернативу
              </button>
              {branches.length >= MAX_BRANCHES && <p className="small">Достигнут лимит {MAX_BRANCHES} веток — удалите неактивную ветку.</p>}
            </>
          ) : (
            <p className="muted">Сначала рассчитайте хотя бы один месяц: снимки сохраняются перед каждым расчётом.</p>
          )}
        </section>
      </div>

      <section className="card">
        <h2 className="h3">Деньги по месяцам — все ветки</h2>
        <LineChart series={series} xMax={CAMPAIGN_MONTHS} title="Остаток денег по месяцам в каждой ветке" />
      </section>

      {branches.length >= 2 && cmp && a && b && (
        <section className="card stack">
          <div className="row gap wrap">
            <h2 className="h3 grow">Сравнение</h2>
            <label className="field inline">
              <span>A</span>
              <select value={a.id} onChange={(e) => setAId(e.target.value)}>
                {branches.map((br) => (
                  <option key={br.id} value={br.id}>
                    {br.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field inline">
              <span>B</span>
              <select value={b.id} onChange={(e) => setBId(e.target.value)}>
                {branches.map((br) => (
                  <option key={br.id} value={br.id}>
                    {br.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {a.id === b.id ? (
            <Notice tone="warn">Выберите две разные ветки.</Notice>
          ) : (
            <>
              {cmp.partial && (
                <Notice tone="warn">
                  Неполное сравнение: «{a.name}» — {a.history.length} мес., «{b.name}» — {b.history.length} мес. Таблица сравнивает только первые {cmp.common} мес.; пропуски не
                  заполняются нулями.
                </Notice>
              )}
              {cmp.common === 0 ? (
                <p className="muted">В одной из веток ещё нет рассчитанных месяцев.</p>
              ) : (
                <table className="table">
                  <thead>
                    <tr>
                      <th>За месяцы 1–{cmp.common}</th>
                      <th className="num">{a.name}</th>
                      <th className="num">{b.name}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {row('Деньги в конце', (s) => fmtMoney(s.endCash), (s) => s.endCash)}
                    {row('Суммарная выручка', (s) => fmtMoney(s.totalRevenue), (s) => s.totalRevenue)}
                    {row('Операционная прибыль', (s) => fmtSigned(s.totalProfit), (s) => s.totalProfit)}
                    {row('Минимальный остаток', (s) => fmtMoney(s.minCash), (s) => s.minCash)}
                    {row('Месяцев с убытком', (s) => String(s.lossMonths), (s) => -s.lossMonths)}
                    {row('Обслужено', (s) => u(s.served), (s) => s.served)}
                    {row('Не обслужено (потерянный спрос)', (s) => u(s.unmet), (s) => -s.unmet)}
                  </tbody>
                </table>
              )}
              <div>
                <h3 className="h4">Что изменено в решениях</h3>
                {cmp.diffs.length ? (
                  <ul className="bullets">
                    {cmp.diffs.map((d) => (
                      <li key={d.month}>
                        Месяц {d.month}:{' '}
                        {d.changes.map((ch) => `${ch.label}: ${fmtDecisionValue(cfg, ch.key, ch.a)} → ${fmtDecisionValue(cfg, ch.key, ch.b)}`).join('; ')}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted small">В общих месяцах решения совпадают.</p>
                )}
                {cmp.diffs.length > 1 && (
                  <p className="small">Решения различаются в нескольких месяцах — не приписывайте весь эффект одному решению.</p>
                )}
              </div>
              <Notice tone="info" icon="bulb">
                Улучшение одного показателя может ухудшать другой. Например, меньшая команда экономит зарплату в слабый месяц, но при росте спроса теряет заказы (смотрите строку
                «Не обслужено») и рискует перегрузкой. Это учебная модель, а не рекомендация.
              </Notice>
            </>
          )}
        </section>
      )}

      {toDelete && (
        <Confirm
          title="Удалить ветку?"
          danger
          text={`Ветка «${branches.find((x) => x.id === toDelete)?.name}» и её история будут удалены без возможности восстановления. Остальные ветки не изменятся.`}
          confirmLabel="Удалить ветку"
          onCancel={() => setToDelete(null)}
          onConfirm={() => {
            store.updateCampaign(c.id, (cur) => deleteBranch(cur, toDelete));
            if (aId === toDelete) setAId('');
            if (bId === toDelete) setBId('');
            if (srcId === toDelete) setSrcId('');
            setToDelete(null);
          }}
        />
      )}
    </div>
  );
}
