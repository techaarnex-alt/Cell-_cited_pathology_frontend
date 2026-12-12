import React from 'react';
import { createRoot } from 'react-dom/client';
import { AppProvider } from './context/AppContext';
import App from './App';
import './styles.css';

const rootElement = document.getElementById('root');
if (rootElement) {
  for (const storage of [localStorage, sessionStorage]) {
    for (const suffix of ['token', 'user', 'session', 'pathology-workflow-v1']) {
      storage.removeItem('cell-cited-' + suffix);
    }
  }
  const root = createRoot(rootElement);
  let account = 0;
  const render = () => root.render(
    <React.StrictMode>
      <AppProvider key={++account}>
        <App />
      </AppProvider>
    </React.StrictMode>
  );
  window.addEventListener('session-end', render);
  render();
}

