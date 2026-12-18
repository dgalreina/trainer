import { describe, expect, it } from "vitest";
import { isLanguagePreference, languageOfLocale, localeOf, resolveLanguage } from "../src/language";

describe("idioma de la interfaz", () => {
  it("lo que se elige a mano manda sobre el móvil", () => {
    expect(resolveLanguage("es", ["en-GB"])).toBe("es");
    expect(resolveLanguage("en", ["es-ES"])).toBe("en");
  });
  it("en automático usa el primer idioma del móvil que tengamos", () => {
    expect(resolveLanguage("auto", ["es-MX", "en-US"])).toBe("es");
    expect(resolveLanguage("auto", ["fr-FR", "en-US"])).toBe("en");
    expect(resolveLanguage("auto", ["fr-FR", "es-ES"])).toBe("es");
  });
  it("si el móvil está en un idioma que no tenemos, el de reserva (inglés)", () => {
    expect(resolveLanguage("auto", ["fr-FR"])).toBe("en");
    expect(resolveLanguage("auto", [])).toBe("en");
  });
  it("mientras el inglés no esté disponible solo, todo lo automático es español", () => {
    expect(resolveLanguage("auto", ["en-US"], ["es"])).toBe("es");
    expect(resolveLanguage("auto", ["fr-FR"], ["es"])).toBe("es");
    // Elegirlo a mano sigue funcionando.
    expect(resolveLanguage("en", ["es-ES"], ["es"])).toBe("en");
  });
  it("entiende las distintas formas de escribir un idioma", () => {
    expect(languageOfLocale("es_MX")).toBe("es");
    expect(languageOfLocale("EN")).toBe("en");
    expect(languageOfLocale("  pt-BR ")).toBe("pt");
  });
  it("da el formato de fechas y números de cada idioma", () => {
    expect(localeOf("es")).toBe("es-ES");
    expect(localeOf("en")).toBe("en-GB");
  });
  it("solo acepta preferencias conocidas", () => {
    expect(isLanguagePreference("auto")).toBe(true);
    expect(isLanguagePreference("fr")).toBe(false);
    expect(isLanguagePreference(undefined)).toBe(false);
  });
});
