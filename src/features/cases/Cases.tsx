import { navigate } from '../../app/router';
import { CASES } from '../../data/content';
import { BUSINESSES } from '../../data/businesses';
import { Icon, BUSINESS_ICON } from '../../components/ui';

export function Cases() {
  return (
    <div className="page">
      <h1>Библиотека кейсов</h1>
      <p className="lead">
        В будущем — истории реальных предпринимателей Казахстана с их согласия. Сейчас в бете три вымышленных учебных кейса; реальные интервью ещё предстоит собрать.
      </p>
      <div className="cards3">
        {CASES.map((cs) => (
          <article key={cs.caseId} className="card stack">
            <div className="synthetic-banner">Учебный сценарий — не реальная история</div>
            <div className="row gap">
              <div className="card-icon">
                <Icon name={BUSINESS_ICON[cs.businessId]} size={22} />
              </div>
              <h2 className="h3">{cs.title}</h2>
            </div>
            <dl className="case-dl">
              <dt>Контекст</dt>
              <dd>{cs.context}</dd>
              <dt>Дилемма</dt>
              <dd>{cs.dilemma}</dd>
              <dt>Миссия</dt>
              <dd>{cs.mission}</dd>
              <dt>Ограничения</dt>
              <dd className="small muted">{cs.limitations}</dd>
            </dl>
            <p className="small muted">
              {BUSINESSES[cs.businessId].name} • источник: synthetic • версия {cs.version}
            </p>
            <button className="btn btn-primary" onClick={() => navigate(`/setup?case=${cs.caseId}`)}>
              Запустить кейс <Icon name="arrow" />
            </button>
          </article>
        ))}
      </div>
      <p className="small muted">P1: редактор кейсов и первые согласованные интервью; P2: кабинет наставника и модерируемые консультации.</p>
    </div>
  );
}
