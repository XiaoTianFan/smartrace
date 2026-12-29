import React from 'react';
import ReactDOM from 'react-dom/client';
import '@fontsource/barlow-condensed/400.css';
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import App from './App';
import { readViewPreference } from './components/ViewModeControls';
import { I18nProvider } from './i18n';
import './styles.css';

// Start the optional renderer while the initial study is being prepared.
// The lazy component owns error presentation and the return-to-map action.
if (readViewPreference().view==='drive') void import('./components/DriveViewport').catch(()=>{});

ReactDOM.createRoot(document.getElementById('root')!).render(<React.StrictMode><I18nProvider>
    <React.Suspense fallback={<div className="study-loading" role="status">SmartRace</div>}><App/></React.Suspense>
  </I18nProvider></React.StrictMode>);
