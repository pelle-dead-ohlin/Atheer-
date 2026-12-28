import { createContext, ReactNode, useContext, useEffect, useState } from 'react';
import { recall, remember } from './store';
import { Lang, Words, WORDS } from './words';

const SCREEN = 'atheer_language'; // index.html reads it too, before the first paint
const VOICE = 'atheer_voice_language';

interface Language {
  lang: Lang;
  w: Words;
  setLang: (lang: Lang) => void;
  /** What people speak to Atheer. The same as the screen, unless they chose otherwise. */
  voiceLang: Lang;
  setVoiceLang: (lang: Lang) => void;
}

const LanguageContext = createContext<Language | undefined>(undefined);

const isLang = (value: string): value is Lang => value === 'en' || value === 'ar';

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, showLang] = useState<Lang>(document.documentElement.lang === 'ar' ? 'ar' : 'en');
  const [voice, showVoice] = useState(() => recall(VOICE));
  const w = WORDS[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = w.dir;
    document.title = w.title;
  }, [lang, w]);

  const setVoiceLang = (next: Lang | '') => {
    remember(VOICE, next);
    showVoice(next);
  };
  const setLang = (next: Lang) => {
    remember(SCREEN, next);
    showLang(next);
    setVoiceLang(''); // the round language button has always changed the voice as well
  };

  return (
    <LanguageContext.Provider value={{ lang, w, setLang, voiceLang: isLang(voice) ? voice : lang, setVoiceLang }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const language = useContext(LanguageContext);
  if (!language) throw new Error('useLanguage must be used within LanguageProvider');
  return language;
}

/** Everything inside is in this language, whichever one the screen is in */
export function InLanguage({ lang, children }: { lang: Lang; children: ReactNode }) {
  const outside = useLanguage();
  return (
    <LanguageContext.Provider value={{ ...outside, lang, w: WORDS[lang] }}>
      <div lang={lang} dir={WORDS[lang].dir}>{children}</div>
    </LanguageContext.Provider>
  );
}
