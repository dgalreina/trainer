import { describe, expect, it } from "vitest";
import { trainingProgress } from "../src/training";

const training = { startDate: "2026-11-27", durationWeeks: 4 };

describe("ciclo del entrenamiento", () => {
  it("no depende del calendario: el ciclo es el guardado", () => {
    // 22 días después de empezar: por fecha serían «4», pero va por el ciclo 3.
    expect(trainingProgress({ ...training, cycle: 3 }, "2026-12-19")).toMatchObject({ status: "active", week: 3, totalWeeks: 4 });
    expect(trainingProgress(training, "2026-12-19")).toMatchObject({ status: "active", week: 1 });
  });
  it("antes de la fecha de inicio aún no ha empezado", () => {
    expect(trainingProgress({ ...training, cycle: 1 }, "2026-11-20").status).toBe("upcoming");
  });
  it("pasarse de la fecha de fin orientativa no lo termina", () => {
    const late = trainingProgress({ ...training, cycle: 4 }, "2027-03-01");
    expect(late).toMatchObject({ status: "active", week: 4, endDate: "2026-12-24" });
  });
  it("termina al pasar del último ciclo", () => {
    expect(trainingProgress({ ...training, cycle: 5 }, "2026-12-20")).toMatchObject({ status: "finished", week: 4 });
  });
});
