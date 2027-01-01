import { describe, expect, it } from "vitest";
import type { CoachProposal } from "@trainer/shared";
import { actionRecord } from "../src/coach/card-note.js";

const card = (id: string, sets: number): CoachProposal => ({
  kind: "training",
  id,
  status: "pending",
  training: {
    name: "Brazos",
    durationWeeks: 8,
    routines: [
      {
        name: "Brazos",
        restSeconds: 90,
        slots: [{ exerciseId: "curl", exerciseName: `Curl ${id}`, sets: Array.from({ length: sets }, () => ({ reps: 10 })) }],
      },
    ],
  },
});

describe("actionRecord", () => {
  it("lleva el contenido y las series contadas solo de la última tarjeta de entrenamiento", () => {
    const cards = new Map([
      ["a", card("a", 2)],
      ["b", card("b", 3)],
    ]);
    const done = [
      { proposalId: "a", actions: [] },
      { proposalId: "b", actions: [] },
    ];
    const text = actionRecord(done, cards, () => "biceps");
    expect(text).toContain("Curl b 10-10-10");
    expect(text).toContain("biceps 3");
    expect(text).not.toContain("Curl a");
  });
});
