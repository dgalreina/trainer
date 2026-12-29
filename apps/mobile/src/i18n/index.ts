import type { Lang } from '@trainer/shared';
import { useMemo } from 'react';

import { getLanguage, getLocale, useLanguage } from '@/lib/language';

import { plural as pluralOf, type Zone } from './zone';
import { GENERATED } from './generated';
import { auth } from './zones/auth';
import { common } from './zones/common';
import { onboarding } from './zones/onboarding';
import { profile } from './zones/profile';
import { sharedLabels } from './zones/sharedLabels';
import { tabs } from './zones/tabs';
import { trainingRadar } from './zones/trainingRadar';

/**
 * Todas las zonas de textos. Para añadir una: crear `zones/<nombre>.ts` con `zone(es, en)` y añadirla aquí. Se usan
 * con `useT()` en los componentes (`t.tabs.index`) o con `tr()` fuera de ellos (funciones, errores).
 */
const ZONES = { tabs, auth, common, onboarding, profile, sharedLabels, trainingRadar, ...GENERATED };

type Messages = { [K in keyof typeof ZONES]: (typeof ZONES)[K] extends Zone<infer T> ? T : never };

const cache = new Map<Lang, Messages>();

function messagesFor(lang: Lang): Messages {
  let found = cache.get(lang);
  if (!found) {
    found = Object.fromEntries(Object.entries(ZONES).map(([name, z]) => [name, z[lang]])) as Messages;
    cache.set(lang, found);
  }
  return found;
}

/** Los textos en el idioma en uso, para un componente (se vuelve a pintar al cambiar de idioma). */
export function useT(): Messages {
  const { language } = useLanguage();
  return useMemo(() => messagesFor(language), [language]);
}

/** Los textos en el idioma en uso, fuera de un componente (se leen al llamar, no al cargar el módulo). */
export function tr(): Messages {
  return messagesFor(getLanguage());
}

/** Singular o plural en el idioma en uso. */
export function plural(count: number, one: string, other: string): string {
  return pluralOf(count, one, other, getLocale());
}
