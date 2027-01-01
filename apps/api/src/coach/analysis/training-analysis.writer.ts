import type Anthropic from "@anthropic-ai/sdk";
import { Injectable } from "@nestjs/common";
import { muscleVolume, type Training } from "@trainer/shared";
import { createHash } from "node:crypto";
import { ExercisesService } from "../../exercises/exercises.service.js";
import { requestLang } from "../../i18n/language.js";
import { anthropic, reasoningFor } from "../anthropic.js";
import { CoachContextService } from "../coach-context.service.js";
import { CoachUsageService } from "../coach-usage.service.js";
import { cardPrompt } from "../prompts/index.js";
import { TRAINING_ANALYSIS_PROMPT } from "../prompts/training-analysis.js";
import { describeRoutines } from "../tools/describe-routines.js";

/** El tope incluye los tokens de pensamiento. */
const MAX_TOKENS = 3000;

/** Lo que se analiza: un entrenamiento guardado o el que se está proponiendo. */
export type Analysable = Pick<Training, "name" | "durationWeeks"> & { routines: Omit<Training["routines"][number], "id">[] };

/** Lo que hace que un análisis deje de valer: ejercicios, series, repeticiones, técnica, descansos y notas. Los pesos no. */
export function trainingHash(training: Analysable): string {
  const shape = training.routines.map((r) => [
    r.name,
    r.restSeconds,
    r.slots.map((s) => [s.exerciseId, s.sets.map((set) => set.reps ?? null), s.technique ?? null, s.restSeconds ?? null, s.notes ?? ""]),
  ]);
  return createHash("sha1").update(JSON.stringify(shape)).digest("hex");
}

/**
 * La llamada a la IA que escribe el análisis de un entrenamiento. La usan el botón «Analizar» y el entrenador al proponer
 * uno. No mira la cuota (lo hace quien llama) ni depende del chat.
 */
@Injectable()
export class TrainingAnalysisWriter {
  constructor(
    private readonly exercises: ExercisesService,
    private readonly context: CoachContextService,
    private readonly usage: CoachUsageService,
  ) {}

  async write(userId: string, training: Analysable, model: string): Promise<string> {
    const lang = requestLang();
    const [card, catalog] = await Promise.all([this.context.buildCard(userId), this.exercises.listWithEquipment(userId)]);
    const byId = new Map(catalog.map((e) => [e.id, e]));
    const volume = muscleVolume(training.routines, (exerciseId) => byId.get(exerciseId)?.category);
    const data = {
      name: training.name,
      cycles: training.durationWeeks,
      setsPerCycle: { ...volume.sets, otros: volume.other },
      routines: describeRoutines(training.routines, byId),
    };
    const response = await anthropic().messages.create({
      model,
      max_tokens: MAX_TOKENS,
      ...reasoningFor(model),
      system: [{ type: "text", text: TRAINING_ANALYSIS_PROMPT }, { type: "text", text: cardPrompt(card, lang) }],
      messages: [{ role: "user", content: `Analiza este entrenamiento:\n${JSON.stringify(data)}` }],
    });
    await this.usage.record(
      userId,
      model,
      {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
        cacheWriteTokens: response.usage.cache_creation_input_tokens ?? 0,
      },
      response.stop_reason,
    );
    const text = response.content
      .filter((b): b is Anthropic.TextBlock => b.type === "text")
      .map((b) => b.text)
      .join("\n")
      .trim();
    if (!text || response.stop_reason === "refusal") throw new Error(`Sin análisis (${response.stop_reason})`);
    return text;
  }
}
