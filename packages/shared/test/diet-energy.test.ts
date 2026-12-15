import { describe, expect, it } from "vitest";
import { dietLimitProblem, dietLimits, calculateTargets } from "../src/diet";
import { dayEnergy } from "../src/energy";

const person = {
  sex: "hombre" as const,
  birthDate: "1990-06-01",
  heightCm: 180,
  activityLevel: "moderado" as const,
  weightKg: 80,
  today: "2026-12-15",
};

describe("calculateTargets (Mifflin-St Jeor)", () => {
  it("calcula el basal de un hombre de 36 años, 180 cm, 80 kg", () => {
    // 10*80 + 6.25*180 - 5*36 + 5 = 1750
    expect(calculateTargets({ ...person, goal: "mantener" })?.bmr).toBe(1750);
  });
  it("devuelve null si faltan datos", () => {
    expect(calculateTargets({ ...person, heightCm: null, goal: "mantener" })).toBeNull();
  });
});

describe("topes de la dieta", () => {
  it("nunca deja bajar del mínimo seguro y avisa", () => {
    const limits = dietLimits({ ...person, goal: "perder_grasa" })!;
    expect(limits.minKcal).toBeGreaterThanOrEqual(1500);
    expect(dietLimitProblem(limits, { kcal: 900, protein: 0, carbs: 0, fat: 0 })).toMatch(/mínimo seguro/);
    expect(dietLimitProblem(limits, { kcal: limits.minKcal, protein: 0, carbs: 0, fat: 0 })).toBeNull();
  });
  it("ganar músculo no baja del gasto", () => {
    const t = calculateTargets({ ...person, goal: "ganar_musculo" })!;
    expect(dietLimits({ ...person, goal: "ganar_musculo" })!.minKcal).toBeGreaterThanOrEqual(Math.floor(t.tdee));
  });
});

describe("dayEnergy", () => {
  const dayStart = new Date(2026, 11, 15).getTime();
  const at = (h: number) => dayStart + h * 3600_000;
  it("sin comidas el balance es el gasto basal en negativo", () => {
    const e = dayEnergy({ dayStart, bmr: 1800, weightKg: 80, workouts: [], meals: [] });
    expect(e.totals.burn).toBeCloseTo(1800, 0);
    expect(e.totals.balance).toBeCloseTo(-1800, 0);
  });
  it("una comida suma su ingesta y la digestión sube el gasto", () => {
    const e = dayEnergy({ dayStart, bmr: 1800, weightKg: 80, workouts: [], meals: [{ at: at(13), kcal: 800, digestion: 100 }] });
    expect(e.totals.intake).toBeCloseTo(800, 0);
    expect(e.totals.burn).toBeCloseTo(1900, 0);
  });
  it("sin datos del perfil no hay gasto", () => {
    const e = dayEnergy({ dayStart, bmr: null, weightKg: null, workouts: [], meals: [] });
    expect(e.totals.burn).toBe(0);
  });
});
