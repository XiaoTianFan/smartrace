/// <reference types="vite/client" />
import {createRoot} from 'react-dom/client';
import '@fontsource/barlow-condensed/latin-700.css';
import '@fontsource/barlow-condensed/latin-700-italic.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-600.css';
import './studio.css';
import {readLanguagePreference} from '../i18n/preferences';
import {Studio} from './Studio';

// Vite emits independent, content-hashed URLs. Only the two selected
// photographs are assigned to images, even when a link opens a rear view.
const imports=import.meta.glob<string>('../../studio/profiles/*.jpg',{eager:true,query:'?url',import:'default'});
const photos=Object.fromEntries(Object.entries(imports).map(([file,url])=>[file.split('/').pop()!,url]));
createRoot(document.getElementById('studio')!).render(
  <Studio initialLanguage={readLanguagePreference()} search={location.search} photos={photos}/>
);
