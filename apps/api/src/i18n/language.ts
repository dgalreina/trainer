import { AsyncLocalStorage } from "node:async_hooks";
import { LANGS, languageOfLocale, type Lang } from "@trainer/shared";

/** El idioma de la petición en curso: así cualquier servicio puede saberlo sin pasarlo de mano en mano. */
const store = new AsyncLocalStorage<Lang>();

/** El idioma que manda la app en `Accept-Language` («es» o «en»). Nada si no viene o no lo tenemos. */
export function langFromHeader(header: string | string[] | undefined): Lang | null {
  const first = (Array.isArray(header) ? header[0] : header)?.split(",")[0] ?? "";
  const code = languageOfLocale(first.split(";")[0] ?? "");
  return LANGS.find((lang) => lang === code) ?? null;
}

export function runWithLanguage<T>(lang: Lang, run: () => T): T {
  return store.run(lang, run);
}

/** El idioma de la petición en curso (español si no hay ninguna o no dice cuál). */
export function requestLang(): Lang {
  return store.getStore() ?? "es";
}

/** Un idioma guardado de una persona (cualquier cosa rara se queda en español). */
export function asLang(value: unknown): Lang {
  return LANGS.find((lang) => lang === value) ?? "es";
}
