/**
 * App entry point: Redux store, MUI theme, router and toast messages.
 */
import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { HashRouter } from 'react-router-dom';
import { CssBaseline } from '@mui/material';
import { store } from './store';
import { BrandedTheme } from './components/layout/BrandedTheme';
import { NotifierProvider } from './components/common/Notifier';
import App from './App';
import { AppErrorBoundary, watchForNewBuild } from './components/common/AppErrorBoundary';
import './styles.css';

watchForNewBuild();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Provider store={store}>
      <BrandedTheme>
        <CssBaseline />
        <NotifierProvider>
          {/* HashRouter (#/page) works on any static host and inside the online demo. */}
          <HashRouter>
            <AppErrorBoundary>
              <App />
            </AppErrorBoundary>
          </HashRouter>
        </NotifierProvider>
      </BrandedTheme>
    </Provider>
  </React.StrictMode>,
);
