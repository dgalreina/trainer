import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { translateError } from "../src/i18n/errors.js";
import { asLang, langFromHeader } from "../src/i18n/language.js";
import { pushTexts } from "../src/i18n/push-texts.js";

const SRC = join(import.meta.dirname, "..", "src");
const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? files(path) : path.endsWith(".ts") ? [path] : [];
  });

/** Los mensajes de error escritos en el código: `new XException("…")`, `HttpException("…")`, `fail(code, "…")` y `message: "…"` con `code`. */
function literalMessages(): { file: string; text: string }[] {
  const found: { file: string; text: string }[] = [];
  const patterns = [
    /(?:Exception|HttpException)\(\s*([`"])((?:(?!\1).)+)\1/g,
    /fail\(\s*"[a-z_]+",\s*([`"])((?:(?!\1).)+)\1/g,
    /code:\s*"[a-z_]+",\s*message:\s*([`"])((?:(?!\1).)+)\1/g,
  ];
  for (const file of files(SRC)) {
    const code = readFileSync(file, "utf8");
    for (const pattern of patterns) for (const m of code.matchAll(pattern)) found.push({ file: file.slice(SRC.length + 1), text: m[2]! });
  }
  return found;
}

describe("traducción de los errores", () => {
  it("traduce lo exacto y lo que lleva números", () => {
    expect(translateError("Tu cuenta está suspendida", "en")).toBe("Your account is suspended");
    expect(translateError("Ya tienes 50 dietas: borra alguna antes de guardar otra", "en")).toBe("You already have 50 diets: delete one before saving another");
    expect(translateError("«from» no es una fecha válida", "en")).toBe("“from” is not a valid date");
  });
  it("en español, y lo que no conoce, queda igual", () => {
    expect(translateError("Tu cuenta está suspendida", "es")).toBe("Tu cuenta está suspendida");
    expect(translateError("Algo que no está", "en")).toBe("Algo que no está");
  });
  it("todos los mensajes de error del código tienen traducción", () => {
    const found = literalMessages();
    expect(found.length).toBeGreaterThan(80);
    const missing = found
      // Las partes con `${…}` se rellenan con un número o un nombre de prueba, como en las plantillas del código.
      .map((m) => ({ ...m, sample: m.text.replace(/\$\{[^}]+\}/g, "5") }))
      .filter((m) => translateError(m.sample, "en") === m.sample)
      .map((m) => `${m.file}: ${m.text}`);
    expect(missing).toEqual([]);
  });
});

describe("idioma de la petición", () => {
  it("lee la cabecera", () => {
    expect(langFromHeader("en")).toBe("en");
    expect(langFromHeader("es")).toBe("es");
    expect(langFromHeader("en-GB,en;q=0.9")).toBe("en");
    expect(langFromHeader("fr-FR")).toBeNull();
    expect(langFromHeader(undefined)).toBeNull();
    expect(langFromHeader(["en"])).toBe("en");
  });
  it("un idioma guardado raro es español", () => {
    expect(asLang("en")).toBe("en");
    expect(asLang("klingon")).toBe("es");
    expect(asLang(null)).toBe("es");
  });
});

describe("textos de los avisos", () => {
  it("hay en los dos idiomas", () => {
    expect(pushTexts("es").friendRequest.body("ana")).toBe("@ana quiere ser tu amigo");
    expect(pushTexts("en").friendRequest.body("ana")).toBe("@ana wants to be your friend");
    expect(pushTexts("en").photoApproved).not.toBe(pushTexts("es").photoApproved);
  });
});
