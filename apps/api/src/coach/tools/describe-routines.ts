import { dayLabel, type Routine } from "@trainer/shared";

const kg = (n: number) => (Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10));

/** Una serie planeada: puede no tener repeticiones o peso previstos («8×—», «—×60»). */
export const plannedSetText = (s: { reps?: number; weightKg?: number }) =>
  `${s.reps ?? "—"}×${s.weightKg === undefined ? "—" : kg(s.weightKg)}`;

/** Las rutinas en texto compacto, para el entrenador. */
export function describeRoutines(routines: readonly Omit<Routine, "id">[], byId: ReadonlyMap<string, { name: string }>) {
  return routines.map((r, day) => ({
    day: dayLabel(day),
    name: r.name || null,
    restSeconds: r.restSeconds,
    exercises: r.slots.map(
      (slot) =>
        `${byId.get(slot.exerciseId)?.name ?? "Ejercicio"}: ${slot.sets.map(plannedSetText).join(", ")}` +
        `${slot.technique ? ` [${slot.technique}]` : ""}${slot.notes ? ` (${slot.notes})` : ""}`,
    ),
  }));
}
