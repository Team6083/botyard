import './zodSetup';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nextProvider } from 'react-i18next';
import { App } from './App';
import { Provider } from './components/Provider';
import { RuntimeConfigProvider } from './config';
import i18n from './i18n';

// Runtime config is loaded before anything else starts; a failure shows the config error page.
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <I18nextProvider i18n={i18n}>
      <Provider>
        <RuntimeConfigProvider>
          <App />
        </RuntimeConfigProvider>
      </Provider>
    </I18nextProvider>
  </StrictMode>,
);
