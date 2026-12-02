import { useStore } from '../../app/store';
import { navigate } from '../../app/router';
import { SKILLS } from '../../data/content';
import { BUSINESSES } from '../../data/businesses';
import { CAMPAIGN_MONTHS } from '../../engine/calculateMonth';
import { fmtMoney } from '../../engine/util';
import { Icon, Notice } from '../../components/ui';
import { passportStatus } from './passportStatus';

export function Passport() {
  const { save } = useStore();
  const status = passportStatus(save);
  return (
    <div className="page">
      <h1>Founder Passport</h1>
      <Notice tone="info">
        Паспорт — образовательная обратная связь по наблюдаемым действиям в сценариях. Это не психологический тест, не оценка личности и не сертификат готовности к
        предпринимательству.
      </Notice>
      <div className="cards3">
        {SKILLS.map((sk) => {
          const done = sk.criteria.filter((c) => status[c.id].state === 'done').length;
          return (
            <article key={sk.id} className="card stack">
              <div className="row gap">
                <h2 className="h3 grow">{sk.name}</h2>
                <span className="badge">{done}/3</span>
              </div>
              <div className="progress" role="img" aria-label={`${done} из 3 критериев`}>
                {[0, 1, 2].map((i) => (
                  <span key={i} className={i < done ? 'on' : ''} />
                ))}
              </div>
              <ul className="criteria">
                {sk.criteria.map((cr) => {
                  const st = status[cr.id];
                  return (
                    <li key={cr.id} className={`crit-${st.state}`}>
                      <span className="crit-mark" aria-hidden="true">
                        {st.state === 'done' ? '✓' : st.state === 'failed' ? '✗' : '–'}
                      </span>
                      <div>
                        <div>
                          {cr.label}{' '}
                          <span className="small muted">({st.state === 'done' ? 'выполнено' : st.state === 'failed' ? 'не выполнено' : 'не проверялось'})</span>
                        </div>
                        {st.evidence.map((e) => (
                          <div key={e} className="small muted">
                            Подтверждение: {e}
                          </div>
                        ))}
                        {st.state !== 'done' && <div className="small muted">Как: {cr.how}</div>}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <p className="small">
                <strong>Совет на следующую попытку:</strong> {sk.advice}
              </p>
            </article>
          );
        })}
      </div>

      <h2 className="section-title">История прохождений</h2>
      {save.campaigns.length === 0 ? (
        <div className="empty">
          <p>Пока нет кампаний.</p>
          <button className="btn btn-primary" onClick={() => navigate('/scenarios')}>
            Начать симуляцию
          </button>
        </div>
      ) : (
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>Кампания</th>
                <th>Сценарий</th>
                <th>Дата</th>
                <th>Ветки</th>
                <th className="num">Деньги (активная)</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {save.campaigns.map((c) => {
                const b = c.branches.find((x) => x.id === c.activeBranchId)!;
                return (
                  <tr key={c.id}>
                    <td>{c.name}</td>
                    <td>{BUSINESSES[c.businessId].name}</td>
                    <td>{new Date(c.createdAt).toLocaleDateString('ru-KZ')}</td>
                    <td>
                      {c.branches.length} • {b.history.length}/{CAMPAIGN_MONTHS} мес.
                    </td>
                    <td className="num">{fmtMoney(b.state.cash)}</td>
                    <td>
                      <div className="row gap">
                        <button className="btn btn-sm" onClick={() => navigate(`/game/${c.id}`)}>
                          <Icon name="play" /> Игра
                        </button>
                        <button className="btn btn-sm" onClick={() => navigate(`/game/${c.id}/report`)}>
                          Отчёт
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
