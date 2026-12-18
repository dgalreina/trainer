import { describe, expect, it } from "vitest";
import { planAddDays, planMarks, planProblem, planProgress, type CoachPlan, type PlanDesign } from "../src/coach-plan";

const design = (over: Partial<PlanDesign> = {}): PlanDesign => ({
  goal: "Llegar al verano",
  checkEveryWeeks: 4,
  phases: [
    { name: "Volumen", kind: "volumen", startDate: "2027-01-01", endDate: "2027-02-28" },
    { name: "Definición", kind: "definicion", startDate: "2027-03-01", endDate: "2027-05-31" },
  ],
  ...over,
});

describe("planProblem", () => {
  it("acepta un plan correcto", () => {
    expect(planProblem(design(), "2026-12-15")).toBeNull();
  });
  it("rechaza fechas que no existen", () => {
    const d = design();
    d.phases[0].endDate = "2027-02-30";
    expect(planProblem(d, "2026-12-15")).toMatch(/no existe/);
  });
  it("rechaza fases con hueco o solape", () => {
    const d = design();
    d.phases[1].startDate = "2027-03-05";
    expect(planProblem(d, "2026-12-15")).toMatch(/siguiente/);
  });
  it("rechaza una fase que acaba antes de empezar", () => {
    const d = design();
    d.phases[0].endDate = "2026-12-31";
    expect(planProblem(d, "2026-12-15")).toMatch(/acaba antes/);
  });
  it("rechaza empezar en el pasado si no hay un plan en marcha", () => {
    expect(planProblem(design(), "2027-01-10")).toMatch(/pasado/);
  });
  it("con un plan en marcha, deja conservar lo ya empezado", () => {
    const current = { ...design(), startDate: "2027-01-01", endDate: "2027-05-31" } as unknown as CoachPlan;
    expect(planProblem(design(), "2027-01-10", current)).toBeNull();
  });
  it("con un plan en marcha, no deja cambiar el inicio de la fase en curso", () => {
    const current = { ...design(), startDate: "2027-01-01", endDate: "2027-05-31" } as unknown as CoachPlan;
    const changed = design();
    changed.phases[0].startDate = "2027-01-05";
    expect(planProblem(changed, "2027-01-10", current)).toMatch(/en curso/);
  });
  it("rechaza planes demasiado cortos", () => {
    const d = design({ phases: [{ name: "x", kind: "otro", startDate: "2027-01-01", endDate: "2027-01-03" }] });
    expect(planProblem(d, "2026-12-15")).not.toBeNull();
  });
});

describe("planMarks y planProgress", () => {
  const plan = { goal: "g", checkEveryWeeks: 4, ...design(), endDate: "2027-05-31" };
  it("pone inicio, cambio de fase, controles y meta, sin control el último día", () => {
    const marks = planMarks(plan);
    expect(marks[0].kind).toBe("inicio");
    expect(marks.at(-1)).toMatchObject({ kind: "meta", day: "2027-05-31" });
    expect(marks.filter((m) => m.kind === "fase")).toHaveLength(1);
    expect(marks.find((m) => m.day === "2027-01-29")?.kind).toBe("control");
    expect(marks.filter((m) => m.kind === "control").every((m) => m.day < plan.endDate)).toBe(true);
    expect(marks.map((m) => m.day)).toEqual([...marks.map((m) => m.day)].sort());
  });
  it("calcula estado, semana y días que quedan", () => {
    expect(planProgress(plan, "2026-12-01").status).toBe("upcoming");
    const p = planProgress(plan, "2027-01-09");
    expect(p).toMatchObject({ status: "active", phase: { name: "Volumen", week: 2 } });
    expect(planProgress(plan, "2027-05-31").daysLeft).toBe(0);
    expect(planProgress(plan, "2027-06-01").status).toBe("finished");
  });
  it("suma días a través de cambios de mes", () => {
    expect(planAddDays("2027-02-28", 1)).toBe("2027-03-01");
  });
});
