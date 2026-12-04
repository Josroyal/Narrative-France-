import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { LangProvider } from './i18n/i18n';
import { PhoneSite } from './components/phone/PhoneSite';

/* ?view=phone is the hidden phone site, reached only from the QR code on the deck */
const phone = new URLSearchParams(window.location.search).get('view') === 'phone';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LangProvider>
      {phone ? <PhoneSite /> : <App />}
    </LangProvider>
  </StrictMode>
);
