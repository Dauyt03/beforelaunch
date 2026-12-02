import { navigate } from '../../app/router';
import { BUSINESS_LIST, FUTURE_BUSINESSES } from '../../data/businesses';
import { Icon, BUSINESS_ICON } from '../../components/ui';
import { fmtShortMoney } from '../../engine/util';

export function Scenarios() {
  return (
    <div className="page">
      <h1>Выберите направление</h1>
      <p className="lead">Три полностью проходимых сценария беты. Каждый — своя экономика, единицы продаж, кризисы и диалоги.</p>
      <div className="cards3">
        {BUSINESS_LIST.map((b) => (
          <article key={b.id} className="card">
            <div className="row gap">
              <div className="card-icon">
                <Icon name={BUSINESS_ICON[b.id]} size={22} />
              </div>
              <div>
                <h2 className="h3">{b.name}</h2>
                <span className="badge">{b.tagline}</span>
              </div>
            </div>
            <p className="muted">{b.description}</p>
            <dl className="facts">
              <div>
                <dt>Уровень</dt>
                <dd>{b.level}</dd>
              </div>
              <div>
                <dt>Длительность</dt>
                <dd>180 дней (6 мес.), ~15–25 мин</dd>
              </div>
              <div>
                <dt>Бюджет</dt>
                <dd>{fmtShortMoney(b.defaultBudget)}</dd>
              </div>
              <div>
                <dt>Единица продаж</dt>
                <dd>{b.unit.one}</dd>
              </div>
            </dl>
            <p className="small">
              <strong>Чему учит:</strong> {b.teaches.join(', ')}
            </p>
            <button className="btn btn-primary" onClick={() => navigate(`/setup?business=${b.id}`)}>
              Выбрать <Icon name="arrow" />
            </button>
          </article>
        ))}
      </div>
      <h2 className="section-title">Планируется</h2>
      <div className="cards3">
        {FUTURE_BUSINESSES.map((f) => (
          <div key={f.name} className="card card-muted" aria-disabled="true">
            <h3 className="h4">{f.name}</h3>
            <p className="muted small">{f.note}</p>
            <span className="badge badge-muted">Планируется ({f.priority})</span>
          </div>
        ))}
      </div>
    </div>
  );
}
