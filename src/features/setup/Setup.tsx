import { useMemo, useState } from 'react';
import { useStore } from '../../app/store';
import { navigate } from '../../app/router';
import { BUSINESSES, BUSINESS_LIST, CITIES, MODE_INFO, ROLE_INFO, TIERS } from '../../data/businesses';
import { CASES } from '../../data/content';
import { createCampaign, defaultDecision, defaultStartup, monthlyFixedEstimate, startupCosts } from '../../engine/createCampaign';
import { LAUNCH_LIFT } from '../../engine/calculateMonth';
import { BUDGET_MAX, BUDGET_MIN, normalizePrice } from '../../engine/validate';
import type { BusinessId, CityId, LaunchMarketing, Mode, Role, StartupPlan } from '../../engine/types';
import { Choice, Icon, Notice, Term } from '../../components/ui';
import { fmtMoney, fmtMinus, fmtNum1 } from '../../engine/util';

export function Setup({ params }: { params: URLSearchParams }) {
  const store = useStore();
  const caseSpec = CASES.find((c) => c.caseId === params.get('case'));
  const initialBiz = (caseSpec?.businessId ?? params.get('business') ?? 'coffee') as BusinessId;
  const [businessId, setBusinessId] = useState<BusinessId>(BUSINESSES[initialBiz] ? initialBiz : 'coffee');
  const cfg = BUSINESSES[businessId];
  const [city, setCity] = useState<CityId>('pavlodar');
  const [experience, setExperience] = useState<'novice' | 'experienced'>('novice');
  const [mode, setMode] = useState<Mode>((params.get('mode') as Mode) in MODE_INFO ? (params.get('mode') as Mode) : 'tutorial');
  const roleParam = params.get('role') as Role;
  const [role, setRole] = useState<Role>(roleParam in ROLE_INFO ? roleParam : 'ceo');
  const [name, setName] = useState('');
  const [plan, setPlan] = useState<StartupPlan>(() => ({ ...defaultStartup(cfg), ...(caseSpec?.startup ?? {}) }));
  const [budgetText, setBudgetText] = useState(String(plan.budget));
  const [error, setError] = useState<string | null>(null);

  const changeBusiness = (b: BusinessId) => {
    setBusinessId(b);
    const p = defaultStartup(BUSINESSES[b]);
    setPlan(p);
    setBudgetText(String(p.budget));
  };

  const budgetNum = Number(budgetText.replace(/\s/g, ''));
  const budgetValid = Number.isSafeInteger(budgetNum) && budgetNum >= BUDGET_MIN && budgetNum <= BUDGET_MAX;
  const effPlan = { ...plan, budget: budgetValid ? budgetNum : plan.budget };
  const costs = useMemo(() => startupCosts(cfg, effPlan), [cfg, effPlan.budget, effPlan.location, effPlan.equipment, effPlan.launchMarketing]);
  const fixed = monthlyFixedEstimate(cfg, effPlan);
  const reserveMonths = costs.initialCash > 0 ? costs.initialCash / fixed : 0;
  const canStart = budgetValid && costs.initialCash >= 0;

  const create = () => {
    setError(null);
    try {
      const firstDecision = { ...defaultDecision(cfg), ...(caseSpec?.businessId === businessId ? caseSpec.decision : {}) };
      firstDecision.price = normalizePrice(cfg, firstDecision.price);
      const c = createCampaign({
        config: cfg,
        cityId: city,
        role,
        mode,
        name: name || `${cfg.name} — ${CITIES[city].name}`,
        startup: effPlan,
        firstDecision,
        caseId: caseSpec?.businessId === businessId ? caseSpec.caseId : undefined,
      });
      store.addCampaign(c);
      navigate(`/game/${c.id}`);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="page">
      <button className="link-back" onClick={() => navigate('/scenarios')}>
        <Icon name="back" /> Каталог
      </button>
      <h1>Планирование запуска</h1>
      {caseSpec && (
        <Notice tone="info" icon="book">
          <strong>Учебный кейс: {caseSpec.title}.</strong> Учебный сценарий — не реальная история. Миссия: {caseSpec.mission}
        </Notice>
      )}
      <Notice tone="info">
        <strong>Виртуальная экономика.</strong> Все деньги — виртуальные тенге, все цифры учебные и придуманы для демо. Цены и условия городов не проверены. Симуляция не
        прогнозирует успех реальной компании и не требует платежей или личных данных.
      </Notice>

      <div className="setup-grid">
        <div className="stack">
          <section className="card stack">
            <h2 className="h3">1. Бизнес и город</h2>
            <Choice name="Направление" value={businessId} onChange={changeBusiness} options={BUSINESS_LIST.map((b) => ({ value: b.id, label: b.name, note: b.tagline }))} />
            <Choice
              name="Город"
              value={city}
              onChange={setCity}
              options={(Object.keys(CITIES) as CityId[]).map((c) => ({ value: c, label: CITIES[c].name }))}
            />
            <p className="small muted">Учебная модель. Фактические цены и условия города не проверены (коэффициент города = 1).</p>
            <label className="field">
              <span>Название компании (до 60 символов)</span>
              <input value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder={`${cfg.name} — ${CITIES[city].name}`} />
            </label>
          </section>

          <section className="card stack">
            <h2 className="h3">2. Опыт, режим и роль</h2>
            <Choice
              name="Уровень опыта"
              value={experience}
              onChange={(v) => {
                setExperience(v);
                setMode(v === 'novice' ? 'tutorial' : 'standard');
              }}
              options={[
                { value: 'novice', label: 'Новичок', note: 'Предложим режим «Обучение»' },
                { value: 'experienced', label: 'Есть опыт', note: 'Предложим реалистичный режим' },
              ]}
            />
            <Choice name="Режим" value={mode} onChange={setMode} options={(Object.keys(MODE_INFO) as Mode[]).map((m) => ({ value: m, label: MODE_INFO[m].name, note: MODE_INFO[m].note }))} />
            <label className="field">
              <span>Карьерный фокус (меняет порядок подсказок, без скрытых бонусов)</span>
              <select value={role} onChange={(e) => setRole(e.target.value as Role)}>
                {(Object.keys(ROLE_INFO) as Role[]).map((r) => (
                  <option key={r} value={r}>
                    {ROLE_INFO[r].name} — {ROLE_INFO[r].note}
                  </option>
                ))}
              </select>
            </label>
          </section>

          <section className="card stack">
            <h2 className="h3">3. Запуск</h2>
            <label className="field">
              <span>Виртуальный капитал, ₸ (от 100 000 до 100 000 000)</span>
              <input inputMode="numeric" value={budgetText} onChange={(e) => setBudgetText(e.target.value.replace(/[^\d\s]/g, ''))} aria-invalid={!budgetValid} />
              {!budgetValid && <span className="field-error">Введите целое число от 100 000 до 100 000 000</span>}
            </label>
            <div>
              <h3 className="h4">{cfg.labels.location}</h3>
              <Choice
                name={cfg.labels.location}
                value={plan.location}
                onChange={(v) => setPlan({ ...plan, location: v })}
                options={TIERS.map((t) => ({ value: t, label: cfg.location[t].label, note: `${fmtMoney(cfg.location[t].rent)}/мес • ${cfg.location[t].note}` }))}
              />
            </div>
            <div>
              <h3 className="h4">{cfg.labels.equipment}</h3>
              <Choice
                name={cfg.labels.equipment}
                value={plan.equipment}
                onChange={(v) => setPlan({ ...plan, equipment: v })}
                options={TIERS.map((t) => ({ value: t, label: cfg.equipment[t].label, note: `${fmtMoney(cfg.equipment[t].cost)} • ${cfg.equipment[t].note}` }))}
              />
            </div>
            <div>
              <h3 className="h4">Стартовый маркетинг</h3>
              <Choice
                name="Стартовый маркетинг"
                value={plan.launchMarketing}
                onChange={(v) => setPlan({ ...plan, launchMarketing: v })}
                options={(['none', 'basic', 'boost'] as LaunchMarketing[]).map((m) => ({
                  value: m,
                  label: m === 'none' ? 'Без запуска' : m === 'basic' ? 'Базовый' : 'Громкий запуск',
                  note: `${fmtMoney(startupCosts(cfg, { ...effPlan, launchMarketing: m }).launchMarketing)} • спрос 1-го месяца ${LAUNCH_LIFT[m] > 0 ? '+' : ''}${LAUNCH_LIFT[m] * 100}%`,
                }))}
              />
            </div>
            <p className="small muted">Локация и оборудование в бете не меняются после запуска. Чтобы попробовать другой запуск, начните новую попытку.</p>
          </section>
        </div>

        <aside className="card stack sticky">
          <h2 className="h3">Бюджет запуска</h2>
          <table className="table">
            <tbody>
              <tr>
                <td>Виртуальный капитал</td>
                <td className="num">{fmtMoney(effPlan.budget)}</td>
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
                <td>Депозит (актив, недоступен для платежей)</td>
                <td className="num">{fmtMinus(costs.deposit)}</td>
              </tr>
              <tr>
                <td>Стартовый маркетинг</td>
                <td className="num">{fmtMinus(costs.launchMarketing)}</td>
              </tr>
              <tr className="total">
                <td>
                  Свободные деньги — <Term id="reserve">резерв</Term>
                </td>
                <td className={`num ${costs.initialCash < 0 ? 'neg' : ''}`}>{fmtMoney(costs.initialCash)}</td>
              </tr>
            </tbody>
          </table>
          <div className="small">
            <Term id="fixed">Постоянные расходы</Term> при стандартной команде и маркетинге: <strong>{fmtMoney(fixed)}</strong>/мес.
          </div>
          {costs.initialCash < 0 ? (
            <Notice tone="neg">
              Запуск стоит {fmtMoney(costs.total)} — не хватает <strong>{fmtMoney(costs.deficit)}</strong>. Увеличьте виртуальный капитал или выберите более дешёвые варианты.
              Кредиты в симуляции не предлагаются.
            </Notice>
          ) : reserveMonths < 2 ? (
            <Notice tone="warn">
              Резерв покрывает ~{fmtNum1(reserveMonths)} мес. постоянных расходов. Учебная эвристика: меньше двух месяцев — мало места для плохого месяца.
            </Notice>
          ) : (
            <Notice tone="pos">Резерв покрывает ~{fmtNum1(reserveMonths)} мес. постоянных расходов (учебная эвристика, не норма).</Notice>
          )}
          {error && <Notice tone="neg">{error}</Notice>}
          <button className="btn btn-primary btn-lg" disabled={!canStart} onClick={create}>
            Создать кампанию <Icon name="arrow" />
          </button>
        </aside>
      </div>
    </div>
  );
}
