import { Injectable } from "@nestjs/common";
import { EQUIPMENT_LABELS, ageFromBirthDate, mayUseStudy, planSummaryLine, trainingProgress } from "@trainer/shared";
import { CoachPlanService } from "./plan/coach-plan.service.js";
import { ProfileService } from "../profile/profile.service.js";
import { SettingsService } from "../settings/settings.service.js";
import { TrainingsService } from "../trainings/trainings.service.js";
import { WeightsService } from "../weights/weights.service.js";
import { localParts } from "./local-time.js";

const label = (value: string | null) => (value ? value.replaceAll("_", " ") : null);

/**
 * La «ficha del usuario»: un texto corto y siempre al día con lo esencial (objetivo, peso, entrenamiento actual...).
 * La construye el código con datos de Mongo; a Claude le llega pegada en el prompt de sistema. Lo que no esté aquí,
 * el entrenador no lo sabe. Las cifras salen de aquí, nunca de lo que «recuerde» el modelo.
 */
@Injectable()
export class CoachContextService {
  constructor(
    private readonly profile: ProfileService,
    private readonly weights: WeightsService,
    private readonly settings: SettingsService,
    private readonly trainings: TrainingsService,
    private readonly plans: CoachPlanService,
  ) {}

  async buildCard(userId: string): Promise<string> {
    // En hora local, no la del servidor: de madrugada, en UTC todavía sería ayer y lo contado se apuntaría mal.
    const { day: today, time } = localParts(new Date());
    const weekday = new Date(`${today}T12:00:00Z`).toLocaleDateString("es-ES", { weekday: "long", timeZone: "UTC" });
    const [profile, weight, settings] = await Promise.all([
      this.profile.get(userId),
      this.weights.latest(userId),
      this.settings.get(userId),
    ]);

    const lines: string[] = [`Hoy es ${weekday}, ${today}, y son las ${time}.`];

    const who = [
      profile.name ? `Nombre: ${profile.name}` : null,
      profile.birthDate ? `edad: ${ageFromBirthDate(profile.birthDate, today)} años` : null,
      profile.sex && profile.sex !== "no_indicado" ? `sexo: ${profile.sex}` : null,
      profile.heightCm ? `altura: ${profile.heightCm} cm` : null,
    ].filter(Boolean);
    if (who.length) lines.push(`${who.join(", ")}.`);

    if (profile.goal) lines.push(`Objetivo: ${label(profile.goal)}.`);
    if (profile.activityLevel) lines.push(`Nivel de actividad diaria: ${label(profile.activityLevel)}.`);
    lines.push(
      weight
        ? `Último peso: ${weight.weightKg} kg (${localParts(new Date(weight.date)).day}).`
        : "Todavía no ha registrado su peso.",
    );
    if (profile.notes) lines.push(`Lesiones y notas que te ha dado: ${profile.notes}`);
    lines.push(profile.experience ? `Experiencia entrenando: ${profile.experience}.` : "No sabes su experiencia entrenando.");
    if (profile.daysPerWeek) lines.push(`Puede entrenar ${profile.daysPerWeek} días por semana.`);
    if (profile.trainingPlace === "gimnasio") lines.push("Entrena en un gimnasio.");
    else if (profile.trainingPlace === "casa_sin_material") lines.push("Entrena en casa sin material.");
    else if (profile.trainingPlace === "casa_material") {
      lines.push(
        profile.equipment === null
          ? "Entrena en casa con material, pero aún NO sabes cuál: pregúntaselo."
          : `Entrena en casa. Material: ${profile.equipment.map((e) => EQUIPMENT_LABELS[e]).join(", ") || "ninguno"}.`,
      );
      if (profile.equipmentNotes) lines.push(`Detalles de su material: ${profile.equipmentNotes}`);
    } else lines.push("No sabes dónde entrena (gimnasio o casa).");

    if (settings.activeTrainingId) {
      const training = await this.trainings.get(userId, settings.activeTrainingId).catch(() => null);
      if (training) {
        const progress = trainingProgress(training, today);
        const routines = training.routines.map((r, i) => r.name || `Día ${i + 1}`).join(", ");
        lines.push(
          `Entrenamiento actual: «${training.name}», ciclo ${progress.week} de ${progress.totalWeeks} (un ciclo es una vuelta por todas sus rutinas, sin importar los días que tarde)` +
            (routines ? `. Rutinas: ${routines}.` : "."),
        );
      }
    } else {
      lines.push("No tiene un entrenamiento asignado.");
    }

    lines.push(settings.activeDietId ? "Tiene una dieta activa." : "No tiene una dieta activa.");
    const plan = await this.plans.get(userId);
    lines.push(plan ? `Plan hasta una fecha. ${planSummaryLine(plan, today, { photos: mayUseStudy(profile.birthDate, today) })}` : "No tiene un plan hasta una fecha.");
    return lines.join("\n");
  }
}
