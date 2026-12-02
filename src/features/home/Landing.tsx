import { useStore } from '../../app/store';
import { navigate } from '../../app/router';
import { BUSINESS_LIST, BUSINESSES } from '../../data/businesses';
import { Icon, BUSINESS_ICON } from '../../components/ui';
import { buildDemoFork, buildQuickDemo } from '../demo';
import { DISCLAIMER } from '../../data/content';
import { fmtShortMoney } from '../../engine/util';
import { hasLegacySave } from '../../storage/storage';

export function Landing() {
  const store = useStore();
  const last = store.save.lastCampaignId ? store.getCampaign(store.save.lastCampaignId) : undefined;

  const quickDemo = () => {
    const c = buildQuickDemo();
    store.addCampaign(c);
    navigate(`/game/${c.id}`);
  };
  const forkDemo = () => {
    const c = buildDemoFork();
    store.addCampaign(c);
    navigate(`/game/${c.id}/compare`);
  };

  return (
    <div className="page">
      <section className="hero">
        <div className="hero-text">
          <p className="eyebrow">Симулятор предпринимательства • бета</p>
          <h1>Сначала попробуй. Потом запускай.</h1>
          <p className="lead">
            Проживите 180 дней виртуальной компании — день за днём. Каждый день что-то происходит: подъёмы и спады, жалобы, поломки, выгодные
            предложения. Решайте, переживите кризис, вернитесь к любому дню и сравните последствия. Рискуете только виртуальными тенге.
          </p>
          <div className="row gap wrap">
            <button className="btn btn-primary btn-lg" onClick={() => navigate('/scenarios')}>
              Начать симуляцию <Icon name="arrow" />
            </button>
            <button className="btn btn-lg" onClick={quickDemo}>
              <Icon name="play" /> Быстрое демо
            </button>
            <button className="btn btn-ghost" onClick={forkDemo} title="Создаёт контрольную кампанию через настоящий движок">
              <Icon name="branch" /> Демо с готовой развилкой
            </button>
          </div>
          <p className="muted small">Быстрое демо: кофейня в Павлодаре, 5 млн ₸. Без регистрации, данные хранятся в вашем браузере.</p>
          {hasLegacySave() && !store.save.campaigns.length && (
            <p className="small muted">Прошлые игры старой помесячной версии несовместимы с дневной моделью и не загружены; они остались в браузере нетронутыми.</p>
          )}
          {last && (
            <button className="continue" onClick={() => navigate(`/game/${last.id}`)}>
              <Icon name={BUSINESS_ICON[last.businessId]} /> Продолжить: <strong>{last.name}</strong>
              <span className="muted"> — {BUSINESSES[last.businessId].name}</span>
              <Icon name="arrow" />
            </button>
          )}
        </div>
        <div className="hero-art" aria-hidden="true">
          <HeroArt />
        </div>
      </section>

      <section className="section">
        <h2>Как это работает</h2>
        <ol className="steps">
          <li>
            <strong>Запуск</strong>
            <span>Выберите бизнес, город и бюджет. Посмотрите, сколько денег уходит до открытия и сколько остаётся в резерве.</span>
          </li>
          <li>
            <strong>180 дней решений</strong>
            <span>Каждый день — событие: подъём, спад или ситуация, где решаете вы. Цена, команда, маркетинг, поставщик — расчёт по прозрачным формулам.</span>
          </li>
          <li>
            <strong>Краш-тест</strong>
            <span>Падение спроса, рост цен, поломки. События одинаковы для всех веток и не подстраиваются под игрока.</span>
          </li>
          <li>
            <strong>Time Machine</strong>
            <span>Вернитесь к утру любого дня, измените решение и сравните две истории на одном графике.</span>
          </li>
          <li>
            <strong>Отчёт и план</strong>
            <span>Что сработало, где ошибки, какие навыки подтверждены и что проверить в реальности.</span>
          </li>
        </ol>
      </section>

      <section className="section">
        <h2>Сценарии беты</h2>
        <div className="cards3">
          {BUSINESS_LIST.map((b) => (
            <button key={b.id} className="card card-click" onClick={() => navigate(`/setup?business=${b.id}`)}>
              <div className="card-icon">
                <Icon name={BUSINESS_ICON[b.id]} size={22} />
              </div>
              <h3>{b.name}</h3>
              <p className="muted">{b.description}</p>
              <p className="small">Бюджет по умолчанию: {fmtShortMoney(b.defaultBudget)}</p>
            </button>
          ))}
        </div>
      </section>

      <p className="disclaimer">
        {DISCLAIMER} Проект — учебная бета для Pavlodar Hub; партнёрства и реальные кейсы ещё предстоит собрать.
      </p>
    </div>
  );
}

function HeroArt() {
  return (
    <svg viewBox="0 0 320 240" width="100%">
      <rect x="10" y="20" width="300" height="200" rx="16" fill="#101827" />
      <text x="30" y="52" fill="#93a4c3" fontSize="12">Деньги, ₸</text>
      <polyline points="30,170 75,160 120,190 165,175 210,120 255,140 290,110" fill="none" stroke="#60a5fa" strokeWidth="3" />
      <polyline points="120,190 165,165 210,108 255,124 290,92" fill="none" stroke="#fbbf24" strokeWidth="3" strokeDasharray="7 5" />
      <circle cx="120" cy="190" r="6" fill="#fff" />
      <text x="128" y="210" fill="#e2e8f0" fontSize="11">развилка</text>
      <rect x="30" y="64" width="80" height="34" rx="8" fill="#1e293b" />
      <text x="40" y="86" fill="#e2e8f0" fontSize="12">Месяц 2/6</text>
      <rect x="120" y="64" width="110" height="34" rx="8" fill="#1e293b" />
      <text x="130" y="86" fill="#fca5a5" fontSize="12">▼ спрос −30%</text>
    </svg>
  );
}
