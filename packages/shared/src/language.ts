/** Idiomas de la interfaz. El español es el original; se irán añadiendo más. */
export const LANGS = ["es", "en"] as const;
export type Lang = (typeof LANGS)[number];

/** Lo que elige la persona en Ajustes: un idioma o «automático» (el del móvil). */
export const LANGUAGE_PREFERENCES = ["auto", ...LANGS] as const;
export type LanguagePreference = (typeof LANGUAGE_PREFERENCES)[number];

/** El idioma de reserva: el que se usa si el móvil está en uno que no tenemos. */
export const FALLBACK_LANG: Lang = "en";

export function isLanguagePreference(value: unknown): value is LanguagePreference {
  return typeof value === "string" && (LANGUAGE_PREFERENCES as readonly string[]).includes(value);
}

/** "es-ES" / "es_MX" / "ES" → "es". Vacío si no se entiende. */
export function languageOfLocale(locale: string): string {
  return locale.trim().toLowerCase().split(/[-_]/)[0] ?? "";
}

/**
 * Qué idioma usar. Si la persona eligió uno, ese. En automático, el primero de los idiomas del móvil que
 * tengamos (entre `available`); si el móvil no está en ninguno, el de reserva (inglés) si está disponible y,
 * si no, el español. `available` deja decidir qué idiomas pueden elegirse solos mientras no estén todos los
 * textos traducidos.
 */
export function resolveLanguage(
  preference: LanguagePreference,
  deviceLocales: readonly string[],
  available: readonly Lang[] = LANGS,
): Lang {
  if (preference !== "auto") return preference;
  for (const locale of deviceLocales) {
    const found = available.find((lang) => lang === languageOfLocale(locale));
    if (found) return found;
  }
  return available.includes(FALLBACK_LANG) ? FALLBACK_LANG : "es";
}

/** El «locale» de Intl para dar formato a fechas y números (24 h y día antes que mes también en inglés). */
export function localeOf(lang: Lang): string {
  return lang === "en" ? "en-GB" : "es-ES";
}
