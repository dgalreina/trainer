import {
  isLanguagePreference,
  localeOf,
  resolveLanguage,
  type Lang,
  type LanguagePreference,
} from '@trainer/shared';
import { createContext, Fragment, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';

import { getItem, setItem } from '@/lib/storage';

const KEY = 'trainer.language';

/**
 * Los idiomas que se eligen solos al seguir al móvil. El inglés se elige a mano en Ajustes, pero NO se activa solo hasta
 * que estén traducidos los textos de la app: si no, alguien con el móvil en inglés vería las fechas en inglés y el resto
 * en español. Al terminar la traducción, añadir 'en' aquí (y el francés, etc., cuando lo haya).
 */
const AUTO_LANGS: Lang[] = ['es'];

/** El idioma o idiomas del móvil, por orden de preferencia. */
function deviceLocales(): string[] {
  try {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined') {
      return navigator.languages?.length ? [...navigator.languages] : [navigator.language].filter(Boolean);
    }
    // En iOS y Android (Hermes) Intl da el idioma del móvil.
    return [Intl.DateTimeFormat().resolvedOptions().locale];
  } catch {
    return [];
  }
}

// El idioma en uso, para los textos y formatos que se calculan fuera de un componente (fechas, números).
let current: Lang = 'es';

/** El «locale» de Intl del idioma en uso: `date.toLocaleDateString(getLocale(), …)`. */
export function getLocale(): string {
  return localeOf(current);
}

/** El idioma en uso. */
export function getLanguage(): Lang {
  return current;
}

interface LanguageValue {
  /** Lo que se eligió en Ajustes. */
  preference: LanguagePreference;
  /** El idioma que resulta de eso (y del móvil, en automático). */
  language: Lang;
  setPreference: (value: LanguagePreference) => void;
}

const LanguageContext = createContext<LanguageValue>({ preference: 'auto', language: 'es', setPreference: () => {} });

// En la web localStorage es síncrono: se lee ya en el primer render para no pintar nada en un idioma y luego cambiarlo.
function readInitial(): LanguagePreference {
  if (Platform.OS !== 'web') return 'auto';
  try {
    const saved = globalThis.localStorage?.getItem(KEY);
    return isLanguagePreference(saved) ? saved : 'auto';
  } catch {
    return 'auto';
  }
}

/**
 * El idioma de la interfaz: el que se elige en Ajustes o, en automático, el del móvil. Se guarda en el dispositivo (no en
 * el servidor: aún no hace falta). Los formatos de fecha y número se calculan al pintar, así que al cambiar de idioma
 * hay que volver a pintar las pantallas: eso lo hace `LanguageBoundary`, solo alrededor de la navegación (la sesión, los
 * datos y la conversación con el entrenador no se reinician).
 */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<LanguagePreference>(readInitial);
  // En el móvil el llavero es asíncrono: hasta recuperar lo guardado no se pinta nada, para no arrancar en un idioma y
  // cambiar enseguida a otro.
  const [loaded, setLoaded] = useState(Platform.OS === 'web');
  // Si la persona elige un idioma antes de que termine esa lectura, manda su elección.
  const chosen = useRef(false);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    getItem(KEY).then((saved) => {
      if (!chosen.current && isLanguagePreference(saved)) setPreferenceState(saved);
      setLoaded(true);
    });
  }, []);

  const language = resolveLanguage(preference, deviceLocales(), AUTO_LANGS);
  // Antes de pintar nada de lo de dentro, para que todo salga ya en este idioma.
  current = language;

  useEffect(() => {
    if (Platform.OS === 'web') document.documentElement.lang = language;
  }, [language]);

  const setPreference = useCallback((value: LanguagePreference) => {
    chosen.current = true;
    setPreferenceState(value);
    void setItem(KEY, value);
  }, []);

  const value = useMemo(() => ({ preference, language, setPreference }), [preference, language, setPreference]);
  return <LanguageContext.Provider value={value}>{loaded ? children : null}</LanguageContext.Provider>;
}

/** Vuelve a montar lo de dentro al cambiar de idioma, para que todo se pinte con los formatos nuevos. */
export function LanguageBoundary({ children }: { children: ReactNode }) {
  const { language } = useLanguage();
  return <Fragment key={language}>{children}</Fragment>;
}

export function useLanguage(): LanguageValue {
  return useContext(LanguageContext);
}

