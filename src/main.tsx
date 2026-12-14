/**
 * App entry point: Redux store, MUI theme, router and toast messages.
 */
import React from 'react';
import ReactDOM from 'react-dom/client';
import { Provider } from 'react-redux';
import { HashRouter } from 'react-router-dom';
import { CssBaseline, ThemeProvider } from '@mui/material';
import { store } from './store';
import { theme } from './theme';
import { NotifierProvider } from './components/common/Notifier';
import App from './App';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <Provider store={store}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <NotifierProvider>
          {/* HashRouter (#/page) works on any static host and inside the online demo. */}
          <HashRouter>
            <App />
          </HashRouter>
        </NotifierProvider>
      </ThemeProvider>
    </Provider>
  </React.StrictMode>,
);
