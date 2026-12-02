import { useStore } from '../../app/store';
import { navigate } from '../../app/router';
import { CAREERS } from '../../data/content';
import { Notice } from '../../components/ui';
import { passportStatus } from './passportStatus';

export function Careers() {
  const { save } = useStore();
  const status = passportStatus(save);
  return (
    <div className="page">
      <h1>Карьерные треки</h1>
      <p className="lead">
        В бете вы всегда основатель и управляете всеми функциями. Выбранный фокус меняет порядок подсказок и задания, но не даёт скрытых бонусов.
      </p>
      <Notice tone="info">Навыки в симуляторе не связаны с трудоустройством или профессиональной сертификацией.</Notice>
      <div className="cards3">
        {CAREERS.map((cr) => {
          const done = cr.missions.filter((m) => status[m.criterionId]?.state === 'done').length;
          return (
            <article key={cr.role} className="card stack">
              <div className="row gap">
                <h2 className="h3 grow">{cr.name}</h2>
                <span className="badge">
                  {done}/{cr.missions.length}
                </span>
              </div>
              <p className="muted">{cr.focus}</p>
              <ul className="criteria">
                {cr.missions.map((m) => {
                  const st = status[m.criterionId]?.state ?? 'untested';
                  return (
                    <li key={m.title} className={`crit-${st}`}>
                      <span className="crit-mark" aria-hidden="true">
                        {st === 'done' ? '✓' : st === 'failed' ? '✗' : '–'}
                      </span>
                      <span>
                        {m.title} <span className="small muted">({st === 'done' ? 'выполнено' : st === 'failed' ? 'не выполнено' : 'не проверялось'})</span>
                      </span>
                    </li>
                  );
                })}
              </ul>
              <button className="btn btn-primary" onClick={() => navigate(`/setup?business=coffee&role=${cr.role}`)}>
                Запустить сценарий с этим фокусом
              </button>
            </article>
          );
        })}
      </div>
      <p className="small muted">P1: отдельные задания на 5–10 минут для каждой роли; P2: совместное управление компанией в учебной группе.</p>
    </div>
  );
}
