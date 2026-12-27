import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css'; // before everything that reads its colours
import App from './App.tsx';
import { AskProvider } from './components/Ask';
import { FirebaseProvider } from './components/FirebaseProvider';
import { LanguageProvider } from './lib/language';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LanguageProvider>
      <FirebaseProvider>
        <AskProvider>
          <App />
        </AskProvider>
      </FirebaseProvider>
    </LanguageProvider>
  </StrictMode>,
);
