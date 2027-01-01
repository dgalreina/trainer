import type { CoachProposal, ProposalStatus } from "@trainer/shared";

const STATE: Record<ProposalStatus, string> = {
  pending: "aún sin guardar",
  accepted: "guardada por el usuario",
  rejected: "descartada o sustituida por otra",
};

function cardLine(proposal: CoachProposal): string {
  const state = STATE[proposal.status];
  // El análisis va en la tarjeta: sin esto no sabría de qué le hablan si pide cambiar algo de lo que dice.
  if (proposal.kind === "training" && proposal.analysis) return `Tarjeta de entrenamiento (${state}), con este análisis tuyo: ${proposal.analysis.slice(0, 900)}`;
  if (proposal.kind !== "meals") return `Tarjeta de ${proposal.kind === "diet" ? "dieta" : proposal.kind === "plan" ? "plan hasta una fecha" : "entrenamiento"} (${state}).`;
  const changes = proposal.meals.changes
    // Con la acción, la hora y los ids: si rehace la tarjeta, que no cambie ni pierda nada de la anterior.
    .map((c) => {
      const ids = [c.dietMealId ? `dietMealId ${c.dietMealId}` : "", c.mealLogId ? `mealLogId ${c.mealLogId}` : ""].filter(Boolean).join(" ");
      const items = c.items.map((i) => `${i.foodName} ${i.grams} g (foodId ${i.foodId})`).join(", ");
      return `${c.day}: ${c.action} «${c.name}» a las ${c.time} ${ids}${c.action === "skip" ? "" : `: ${items} (${c.kcal} kcal)`}`.trim();
    })
    .join("; ");
  return `Tarjeta de comidas (${state}): ${changes}.`;
}

/**
 * El registro de lo que el entrenador ha hecho de verdad en la conversación, para el `system`: las consultas con
 * herramientas no se guardan y, sin esto, creía haberse inventado sus propias tarjetas. Dentro de sus mensajes no
 * se fiaba (parecía texto escrito por él); aquí es un dato de la app.
 */
export function actionRecord(done: { proposalId: string | null; actions: string[] }[], cards: Map<string, CoachProposal>): string {
  const lines = done.flatMap((d) => {
    const card = d.proposalId ? cards.get(d.proposalId) : undefined;
    return [...d.actions.map((a) => `Apuntaste ${a}.`), ...(card ? [cardLine(card)] : [])];
  });
  if (lines.length === 0) return "";
  return `\n\nRegistro de la app (cierto y comprobado) de lo que ya has hecho en esta conversación, de lo más antiguo a lo más reciente:\n${lines.map((l) => `- ${l}`).join("\n")}`;
}
