import { describe, expect, it } from "vitest";
import type { ExerciseCategory } from "../src/exercise";
import { muscleVolume } from "../src/training-chart";

const categories: Record<string, ExerciseCategory> = { banca: "pecho", remo: "espalda", sentadilla: "piernas", thruster: "funcional" };
const slot = (exerciseId: string, sets: number) => ({ exerciseId, sets: Array.from({ length: sets }, () => ({})) });

describe("series por grupo muscular", () => {
  it("suma las series de todas las rutinas y aparta lo que no tiene eje", () => {
    const volume = muscleVolume(
      [{ slots: [slot("banca", 4), slot("thruster", 3)] }, { slots: [slot("banca", 3), slot("remo", 5), slot("borrado", 2)] }],
      (id) => categories[id],
    );
    expect(volume.sets).toEqual({ pecho: 7, espalda: 5, hombros: 0, biceps: 0, triceps: 0, piernas: 0, core: 0 });
    expect(volume.other).toBe(5);
  });
});
