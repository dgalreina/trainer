import type { Lang } from '@trainer/shared';

/** Los textos de una zona de la app en cada idioma. El español es el original y el inglés debe tener lo mismo. */
export interface Zone<T> {
  es: T;
  en: T;
}

/**
 * Define una zona de textos. El tipo sale del español y el inglés tiene que cumplirlo: si falta un texto, sobra o
 * cambia la forma de uno (por ejemplo, una función con otros parámetros), no compila. Los textos con datos dentro son
 * funciones: `addAt: (time: string) => \`Añadir a las ${time}\``.
 */
export function zone<T>(es: T, en: T): Zone<T> {
  return { es, en };
}

/** Singular o plural según el idioma en uso: `plural(n, 'serie', 'series')`. */
export function plural(count: number, one: string, other: string, locale: string): string {
  return new Intl.PluralRules(locale).select(count) === 'one' ? one : other;
}

export type { Lang };
