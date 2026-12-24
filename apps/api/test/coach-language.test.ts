import { describe, expect, it } from "vitest";
import { ACTIVITIES, activityFor } from "../src/coach/coach-job-progress.js";
import { coachTexts } from "../src/coach/coach-texts.js";
import { detectLang } from "../src/coach/voice/google-voice.js";
import { cardPrompt, languageLine } from "../src/coach/prompts/index.js";
import { translateError } from "../src/i18n/errors.js";

describe("idioma del entrenador de IA", () => {
  it("la línea de idioma pide inglés o español", () => {
    expect(languageLine("en")).toContain("inglés");
    expect(languageLine("es")).toContain("español");
    expect(cardPrompt("Nombre: Ana", "en")).toMatch(/^Ficha del usuario:\nNombre: Ana\n\n.*inglés/s);
    // Sin idioma, español (como antes).
    expect(cardPrompt("x")).toContain("español");
  });
  it("todos los avisos de actividad tienen traducción al inglés", () => {
    for (const tool of [...Object.keys(ACTIVITIES), "otra"]) {
      const spanish = activityFor(tool);
      expect(translateError(spanish, "en"), spanish).not.toBe(spanish);
    }
  });
  it("la voz se elige por el idioma del texto y, si no está claro, por el de la petición", () => {
    expect(detectLang("Hoy has hecho un buen entreno, ¡sigue así!", "en")).toBe("es");
    expect(detectLang("You did a great workout today, keep it up and rest well.", "es")).toBe("en");
    expect(detectLang("OK", "en")).toBe("en");
    expect(detectLang("OK", "es")).toBe("es");
  });
  it("los textos fijos del entrenador cumplen la forma en los dos idiomas", () => {
    const es = coachTexts("es"), en = coachTexts("en");
    expect(Object.keys(en.prepared)).toEqual(Object.keys(es.prepared));
    expect(en.noted(["a", "b"])).toBe("I've logged a and b.");
    expect(en.actions.weight(80, "2026-12-01")).toContain("80 kg");
  });
});
