import { useStore } from './store';
import { nextTheme, THEME_LABELS, useTheme } from './theme';
import { navigate, useRoute, type Route } from './router';
import { Icon, Notice, download } from '../components/ui';
import { Landing } from '../features/home/Landing';
import { Scenarios } from '../features/setup/Scenarios';
import { Setup } from '../features/setup/Setup';
import { Game } from '../features/simulation/Game';
import { Compare } from '../features/time-machine/Compare';
import { Report } from '../features/reports/Report';
import { Careers } from '../features/passport/Careers';
import { Cases } from '../features/cases/Cases';
import { Passport } from '../features/passport/Passport';
import { Settings } from '../features/settings/Settings';

const NAV = [
  { to: '/', label: 'Главная', icon: 'home', match: ['home'] },
  { to: '__game', label: 'Игра', icon: 'play', match: ['game', 'compare', 'report'] },
  { to: '/scenarios', label: 'Сценарии', icon: 'grid', match: ['scenarios', 'setup'] },
  { to: '/careers', label: 'Карьеры', icon: 'briefcase', match: ['careers'] },
  { to: '/cases', label: 'Кейсы', icon: 'book', match: ['cases'] },
  { to: '/passport', label: 'Паспорт', icon: 'user', match: ['passport'] },
  { to: '/settings', label: 'Настройки', icon: 'settings', match: ['settings'] },
];
const MOBILE = ['__game', '/scenarios', '/cases', '/passport'];

export function App() {
  const route = useRoute();
  const store = useStore();
  const gameTarget = () => {
    const id = store.save.lastCampaignId ?? store.save.campaigns[0]?.id;
    return id && store.getCampaign(id) ? `/game/${id}` : '/scenarios';
  };
  const go = (to: string) => navigate(to === '__game' ? gameTarget() : to);
  const theme = useTheme();
  const themeIcon = theme.resolved === 'dark' ? 'moon' : 'sun';
  const themeLabel = `Тема: ${THEME_LABELS[theme.pref]}. Нажмите, чтобы переключить на «${THEME_LABELS[nextTheme(theme.pref)]}»`;

  return (
    <div className="shell">
      <a className="skip" href="#main">
        К содержимому
      </a>
      <aside className="sidebar" aria-label="Основная навигация">
        <button className="brand" onClick={() => go('/')}>
          <span className="brand-mark" aria-hidden="true">
            BL
          </span>
          <span>
            <strong>BeforeLaunch</strong>
            <small>Simulate. Learn. Launch.</small>
          </span>
        </button>
        <nav>
          {NAV.map((n) => (
            <button key={n.to} className={`nav-item ${n.match.includes(route.name) ? 'active' : ''}`} onClick={() => go(n.to)} aria-current={n.match.includes(route.name) ? 'page' : undefined}>
              <Icon name={n.icon} /> {n.label}
            </button>
          ))}
        </nav>
        <button className="theme-btn" onClick={() => theme.setPref(nextTheme(theme.pref))} aria-label={themeLabel} title={themeLabel}>
          <Icon name={themeIcon} /> Тема: {THEME_LABELS[theme.pref]}
        </button>
        <div className="sidebar-foot">
          Бета • учебная модель
          <br />
          Виртуальные тенге, без реальных платежей
        </div>
      </aside>
      <header className="mobile-top">
        <button className="brand" onClick={() => go('/')}>
          <span className="brand-mark" aria-hidden="true">
            BL
          </span>
          <strong>BeforeLaunch</strong>
        </button>
        <div className="row gap">
          <button onClick={() => theme.setPref(nextTheme(theme.pref))} aria-label={themeLabel} title={themeLabel}>
            <Icon name={themeIcon} size={20} />
          </button>
          <button onClick={() => go('/settings')} aria-label="Настройки">
            <Icon name="settings" size={20} />
          </button>
        </div>
      </header>
      <main id="main" className="main">
        {store.storageMode === 'memory' && (
          <Notice tone="warn">
            Локальное хранилище браузера недоступно: прогресс хранится только в памяти и пропадёт при закрытии вкладки. Используйте экспорт JSON в настройках.
          </Notice>
        )}
        {store.saveStatus === 'error' && <Notice tone="neg">Не удалось сохранить прогресс локально. Экспортируйте JSON в настройках, чтобы не потерять данные.</Notice>}
        {store.recovery ? <Recovery /> : <Screen route={route} />}
      </main>
      <nav className="bottom-nav" aria-label="Мобильная навигация">
        {NAV.filter((n) => MOBILE.includes(n.to)).map((n) => (
          <button key={n.to} className={n.match.includes(route.name) ? 'active' : ''} onClick={() => go(n.to)} aria-current={n.match.includes(route.name) ? 'page' : undefined}>
            <Icon name={n.icon} size={20} />
            <span>{n.to === '/passport' ? 'Профиль' : n.label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

function Screen({ route }: { route: Route }) {
  switch (route.name) {
    case 'home':
      return <Landing />;
    case 'scenarios':
      return <Scenarios />;
    case 'setup':
      return <Setup params={route.params} />;
    case 'game':
      return <Game id={route.id} />;
    case 'compare':
      return <Compare id={route.id} />;
    case 'report':
      return <Report id={route.id} />;
    case 'careers':
      return <Careers />;
    case 'cases':
      return <Cases />;
    case 'passport':
      return <Passport />;
    case 'settings':
      return <Settings />;
    default:
      return <NotFound text="Такой страницы нет." />;
  }
}

export function NotFound({ text }: { text: string }) {
  return (
    <div className="empty">
      <h1>Не найдено</h1>
      <p>{text}</p>
      <button className="btn btn-primary" onClick={() => navigate('/scenarios')}>
        К каталогу сценариев
      </button>
    </div>
  );
}

function Recovery() {
  const { recovery, resetAll, resolveRecovery } = useStore();
  if (!recovery) return null;
  return (
    <div className="page narrow stack">
      <h1>Сохранение повреждено</h1>
      <Notice tone="warn">
        Не удалось прочитать локальное сохранение: {recovery.error}. Исходные данные не перезаписаны.
      </Notice>
      <p>Вы можете скачать исходный файл, чтобы не потерять его, а затем начать заново или импортировать резервную копию.</p>
      <div className="row gap wrap">
        <button className="btn" onClick={() => download('beforelaunch-corrupted.json', recovery.raw)}>
          <Icon name="download" /> Скачать исходные данные
        </button>
        <button
          className="btn btn-danger"
          onClick={() => {
            if (window.confirm('Удалить повреждённое сохранение и начать заново? Это нельзя отменить.')) resetAll();
          }}
        >
          Начать заново
        </button>
        <button
          className="btn"
          onClick={() => {
            resolveRecovery();
            navigate('/settings');
          }}
        >
          Импортировать резервную копию
        </button>
      </div>
    </div>
  );
}
