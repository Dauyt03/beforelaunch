import React from 'react';
import ReactDOM from 'react-dom/client';
import { App } from './app/App';
import { StoreProvider } from './app/store';
import './styles/app.css';
import { applyTheme, readThemePref } from './app/theme';

applyTheme(readThemePref());

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <StoreProvider>
      <App />
    </StoreProvider>
  </React.StrictMode>,
);
