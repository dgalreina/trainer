import { describe, expect, it } from "vitest";
import { messagePush } from "../src/push";

describe("avisos de mensajes", () => {
  it("en español por defecto", () => {
    expect(messagePush("name", "ana", "hola", false)).toEqual({ title: "Mensaje nuevo", body: "@ana te ha escrito" });
    expect(messagePush("none", "ana", "hola", false)).toEqual({ title: "Mensaje nuevo", body: "Tienes un mensaje nuevo" });
  });
  it("en inglés, en los tres modos", () => {
    expect(messagePush("name", "ana", "hi", false, false, "en")).toEqual({ title: "New message", body: "@ana wrote to you" });
    expect(messagePush("name", "ana", "", true, false, "en").body).toBe("@ana sent you a photo");
    expect(messagePush("none", "ana", "hi", false, false, "en").body).toBe("You have a new message");
    expect(messagePush("full", "ana", "see you at 7", false, false, "en").body).toBe("@ana: see you at 7");
    expect(messagePush("full", "ana", "", true, false, "en").body).toBe("@ana: 📷 Photo");
  });
  it("la cuenta oficial va sin arroba", () => {
    expect(messagePush("name", "Horyzon Admin", "x", false, true, "en").body).toBe("Horyzon Admin wrote to you");
  });
});
