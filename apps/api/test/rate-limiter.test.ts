import { describe, expect, it } from "vitest";
import { RateLimiter } from "../src/common/rate-limiter";

describe("RateLimiter", () => {
  it("deja pasar hasta el tope y corta después", () => {
    const limiter = new RateLimiter(2, 1000);
    expect([limiter.take("a", 0), limiter.take("a", 10), limiter.take("a", 20)]).toEqual([true, true, false]);
  });
  it("cuenta a cada persona por separado", () => {
    const limiter = new RateLimiter(1, 1000);
    expect(limiter.take("a", 0)).toBe(true);
    expect(limiter.take("b", 0)).toBe(true);
  });
  it("vuelve a dejar pasar al salir de la ventana, y los rechazados no la alargan", () => {
    const limiter = new RateLimiter(1, 1000);
    limiter.take("a", 0);
    expect(limiter.take("a", 999)).toBe(false);
    expect(limiter.take("a", 1000)).toBe(true);
  });
});
