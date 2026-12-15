import { describe, expect, it } from "vitest";
import { balanceZone, maintenanceBand, paceLevel, thermicKcal, weeklyPaceKg } from "../src/energy";

describe("balance", () => {
  it("la banda de mantenimiento es ±5 % del gasto, mínimo 100", () => {
    expect(maintenanceBand(1000)).toBe(100);
    expect(maintenanceBand(3000)).toBe(150);
  });
  it("clasifica déficit, mantenimiento y superávit", () => {
    expect(balanceZone(-500, 2500)).toBe("deficit");
    expect(balanceZone(100, 2500)).toBe("maintenance");
    expect(balanceZone(400, 2500)).toBe("surplus");
  });
  it("7700 kcal diarias ×7 son 7 kg por semana", () => {
    expect(weeklyPaceKg(1100)).toBeCloseTo(1, 5);
  });
  it("avisa de ritmos altos según el objetivo", () => {
    expect(paceLevel(0.05, "mantener")).toBe("maintenance");
    expect(paceLevel(0.5, "ganar_musculo")).toBe("surplus");
    expect(paceLevel(0.9, "ganar_musculo")).toBe("surplus_high");
    expect(paceLevel(-1, "perder_grasa")).toBe("deficit_high");
  });
});

describe("digestión", () => {
  it("proteína gasta más que grasa por kcal", () => {
    expect(thermicKcal({ protein: 100, carbs: 0, fat: 0 })).toBe(100);
    expect(thermicKcal({ protein: 0, carbs: 100, fat: 0 })).toBeCloseTo(28);
    expect(thermicKcal({ protein: 0, carbs: 0, fat: 100 })).toBeCloseTo(18);
  });
});
