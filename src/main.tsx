import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/barlow-condensed/400.css';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import App from './App';
import { I18nProvider } from './i18n';
import './styles.css';

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><I18nProvider>
    <React.Suspense fallback={<div className="study-loading" role="status">Smartplay</div>}><App/></React.Suspense>
  </I18nProvider></React.StrictMode>);
