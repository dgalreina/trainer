import { describe, expect, it } from "vitest";
import { hideRepliesMark, splitReplies } from "../src/coach";

describe("respuestas rápidas", () => {
  it("separa el texto de la marca final", () => {
    const r = splitReplies("¿Entrenas hoy?\n[[respuestas: Sí | No | Quizá]]");
    expect(r.text).toBe("¿Entrenas hoy?");
    expect(r.replies).toEqual(["Sí", "No", "Quizá"]);
  });
  it("quita duplicados y vacías", () => {
    expect(splitReplies("x [[respuestas: Sí | sí | | No]]").replies).toEqual(["Sí", "No"]);
  });
  it("no deja ver una marca cortada a medias", () => {
    expect(splitReplies("Hola [[respuestas: Muy bi").text).toBe("Hola");
  });
  it("sin marca no cambia nada", () => {
    expect(splitReplies("Hola")).toEqual({ text: "Hola", replies: [] });
  });
  it("oculta la marca mientras se escribe", () => {
    expect(hideRepliesMark("Hola [[resp")).toBe("Hola");
    expect(hideRepliesMark("Hola [")).toBe("Hola");
  });
});
