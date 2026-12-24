import type Anthropic from "@anthropic-ai/sdk";
import { ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NotFoundException, BadRequestException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import {
  aiTier,
  STUDY_CHANGES,
  STUDY_COMPARE_MAX_RUNS_PER_DAY,
  STUDY_CONSENT_VERSION,
  STUDY_ZONES,
  type CompareStudy,
  type StudyComparison,
  type StudyFacts,
  type StudyPose,
} from "@trainer/shared";
import { randomUUID } from "node:crypto";
import { isValidObjectId, type Model } from "mongoose";
import { z } from "zod";
import type { AuthUser } from "../auth/current-user.decorator.js";
import { anthropic, isBillingError, modelsFor, reasoningFor } from "../coach/anthropic.js";
import { CoachUsageService } from "../coach/coach-usage.service.js";
import { CoachService } from "../coach/coach.service.js";
import { COMPARISON_PROMPT, COMPARISON_STRUCTURE_PROMPT, languageLine } from "../coach/prompts/index.js";
import { requestLang } from "../i18n/language.js";
import { PhotoStorage } from "../photos/photo-storage.js";
import {
  StudyComparisonDoc,
  StudyConsentDoc,
  StudyPhotoDoc,
  type StudyComparisonDocument,
  type StudyPhotoDocument,
} from "./study.schema.js";

/** Dos fotos y un texto corto: el tope incluye los tokens de pensamiento. */
const COMPARISON_MAX_TOKENS = 4000;
/** El segundo paso solo pasa a formulario un texto corto. */
const STRUCTURE_MAX_TOKENS = 1500;
/** Intentos si la respuesta llega incompleta. */
const COMPARISON_ATTEMPTS = 2;
/** Un análisis «en marcha» desde hace más de esto se da por perdido (por ejemplo, si se reinició el servidor). */
const STALE_MS = 5 * 60 * 1000;

const POSE_LABELS: Record<StudyPose, string> = {
  espalda_manos: "de espalda con las manos delante",
  espalda_jarra: "de espalda con los puños en la cintura",
  frente: "de frente con doble bíceps",
  izquierdo: "de lado (izquierdo)",
  derecho: "de lado (derecho)",
};

const EMIT_COMPARISON: Anthropic.Tool = {
  name: "emit_comparison",
  description: "Entrega lo que se aprecia al comparar las dos fotos.",
  // Modo estricto: la API obliga a cumplir el formulario (la lista de zonas puede quedar vacía).
  strict: true,
  input_schema: {
    type: "object",
    properties: {
      summary: { type: "string", description: "2-3 frases con lo más claro que se ve y un ánimo corto." },
      zones: {
        type: "array",
        items: {
          type: "object",
          properties: {
            zone: { type: "string", enum: [...STUDY_ZONES] },
            change: {
              type: "string",
              enum: [...STUDY_CHANGES],
              description: "more/less = diferencia clara; slightly_more/slightly_less = diferencia sutil pero visible; same = no ves diferencia tras mirar con cuidado; unclear = luz, postura o encuadre impiden juzgar.",
            },
            note: { type: "string", description: "Una frase corta (máximo 120 caracteres) de lo que se aprecia, sin cifras." },
          },
          required: ["zone", "change", "note"],
          additionalProperties: false,
        },
        description: "De 0 a 6 zonas, sin repetir.",
      },
      caveat: { type: "string", description: "Aviso sobre luz, postura o encuadre que pueda confundir; vacío si no hace falta." },
    },
    required: ["summary", "zones", "caveat"],
    additionalProperties: false,
  },
};

const outputSchema = z.object({
  summary: z.string().trim().min(1).max(900),
  zones: z
    .array(z.object({ zone: z.enum(STUDY_ZONES), change: z.enum(STUDY_CHANGES), note: z.string().trim().min(1).max(220) }))
    // El modo estricto no admite `maxItems`: se recortan las que sobren y se quitan las repetidas.
    .transform((list) => list.filter((z0, i) => list.findIndex((o) => o.zone === z0.zone) === i).slice(0, 6)),
  caveat: z.string().trim().max(400),
});

const kg = (n: number) => String(n).replace(".", ",");

/** Lo calculado por la app, en texto para el entrenador. */
function factsText(facts: StudyFacts, photos: [StudyPhotoDocument, StudyPhotoDocument]): string {
  const pair = (values: (number | null)[], unit: string) =>
    `${values[0] == null ? "sin dato" : `${kg(values[0])} ${unit}`} → ${values[1] == null ? "sin dato" : `${kg(values[1])} ${unit}`}`;
  const lines = [`- Peso: ${pair(facts.weightKg, "kg")}`];
  for (const lift of facts.lifts) lines.push(`- ${lift.name} (mejor marca de los 30 días anteriores a cada foto): ${pair(lift.values, lift.unit === "kg" ? "kg" : "reps")}`);
  void photos; // Las fechas no se le dicen: solo importa la evolución de A a B.
  return ["Datos calculados por la app (de A a B):", ...lines].join("\n");
}

/**
 * El análisis de dos fotos del «Estudio» por el entrenador. Nunca se lanza solo: lo pide el usuario con un botón. Toda
 * consulta filtra por `userId`. Las fotos viajan al proveedor de la IA (lo dice el consentimiento) y no se guardan en
 * ningún otro sitio; en la base solo queda el texto.
 */
@Injectable()
export class StudyComparisonService {
  private readonly logger = new Logger(StudyComparisonService.name);

  constructor(
    @InjectModel(StudyComparisonDoc.name) private readonly comparisons: Model<StudyComparisonDoc>,
    @InjectModel(StudyPhotoDoc.name) private readonly photos: Model<StudyPhotoDoc>,
    @InjectModel(StudyConsentDoc.name) private readonly consents: Model<StudyConsentDoc>,
    private readonly storage: PhotoStorage,
    private readonly coach: CoachService,
    private readonly usage: CoachUsageService,
  ) {}

  /** El análisis guardado de esa pareja de fotos, si lo hay. */
  async get(userId: string, beforeId: string, afterId: string): Promise<StudyComparison | null> {
    const doc = await this.comparisons.findOne({ userId, beforeId, afterId });
    return doc ? this.toDto(doc) : null;
  }

  /** Pide el análisis (en segundo plano; la app pregunta por el resultado con `get`). */
  async start(user: AuthUser, input: CompareStudy): Promise<StudyComparison> {
    const { userId } = user;
    const consent = await this.consents.findOne({ userId });
    if (!consent || (consent.version ?? 1) < STUDY_CONSENT_VERSION) {
      throw new ForbiddenException("Primero hay que aceptar el texto del Estudio");
    }
    const [before, after] = await Promise.all([this.photo(userId, input.beforeId), this.photo(userId, input.afterId)]);
    if (before.id === after.id || before.pose !== after.pose) throw new BadRequestException("Hay que comparar dos fotos de la misma postura");
    if (before.day > after.day) throw new BadRequestException("La primera foto tiene que ser la más antigua");

    const existing = await this.comparisons.findOne({ userId, beforeId: before.id, afterId: after.id });
    if (existing) {
      const fresh = existing.status === "running" && Date.now() - existing.updatedAt.getTime() <= STALE_MS;
      if (fresh || (existing.status === "done" && !input.again)) return this.toDto(existing);
    }
    await this.coach.assertQuota(user);

    // Reserva atómica: solo una petición a la vez pasa de «parado» a «en marcha», y el tope del día se cuenta en la misma
    // operación (dos toques seguidos o dos dispositivos no pueden gastar dos análisis ni saltarse el tope).
    const today = new Date().toISOString().slice(0, 10);
    const token = randomUUID();
    const base: Record<string, unknown> = {
      userId,
      beforeId: before.id,
      afterId: after.id,
      $or: [{ status: { $ne: "running" } }, { updatedAt: { $lt: new Date(Date.now() - STALE_MS) } }],
    };
    const reset = { summary: "", zones: "", caveat: "" };
    let doc = (await this.comparisons.findOneAndUpdate(
      { ...base, runsDay: { $ne: today } },
      { $set: { status: "running", runs: 1, runsDay: today, runToken: token }, $unset: reset },
      { new: true },
    )) as StudyComparisonDocument | null;
    doc ??= (await this.comparisons.findOneAndUpdate(
      { ...base, runsDay: today, runs: { $lt: STUDY_COMPARE_MAX_RUNS_PER_DAY } },
      { $set: { status: "running", runToken: token }, $inc: { runs: 1 }, $unset: reset },
      { new: true },
    )) as StudyComparisonDocument | null;
    if (!doc && !existing) {
      try {
        doc = await this.comparisons.create({ userId, beforeId: before.id, afterId: after.id, status: "running", runs: 1, runsDay: today, runToken: token });
      } catch (error) {
        // Otra petición creó la ficha un instante antes: es la que manda.
        if ((error as { code?: number }).code !== 11000) throw error;
      }
    }
    if (!doc) {
      const current = await this.comparisons.findOne({ userId, beforeId: before.id, afterId: after.id });
      if (current && current.status === "running" && Date.now() - current.updatedAt.getTime() <= STALE_MS) return this.toDto(current);
      throw new HttpException({ code: "study_compare_limit", message: "Hoy ya has analizado esta pareja varias veces. Prueba mañana." }, HttpStatus.TOO_MANY_REQUESTS);
    }
    void this.run(doc.id, token, user, [before, after], input.facts);
    return this.toDto(doc);
  }

  private async run(id: string, token: string, user: AuthUser, photos: [StudyPhotoDocument, StudyPhotoDocument], facts: StudyFacts): Promise<void> {
    try {
      const bytes = await Promise.all(photos.map((p) => this.storage.read(p.key)));
      if (bytes.some((b) => !b)) throw new Error("No se pudo leer una de las fotos");
      const month = await this.coach.monthUsage(user);
      // Mirar fotos es lo delicado: Sonnet mientras queda margen; al acabarse el mes, Haiku como el resto.
      const model = modelsFor(aiTier(month.totalTokens, month.capTokens)).design;
      const intro = `Postura: ${POSE_LABELS[photos[0].pose]}.\n${factsText(facts, photos)}`;
      const content: Anthropic.ContentBlockParam[] = [
        { type: "text", text: intro },
        { type: "text", text: "Foto A:" },
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: (bytes[0] as Buffer).toString("base64") } },
        { type: "text", text: "Foto B:" },
        { type: "image", source: { type: "base64", media_type: "image/jpeg", data: (bytes[1] as Buffer).toString("base64") } },
      ];
      // Paso 1: el entrenador mira las fotos y opina LIBREMENTE, en texto corrido (sin formulario que le empobrezca).
      const record = (m: string, usage: Anthropic.Usage, stop: string | null) =>
        this.usage.record(
          user.userId,
          m,
          {
            inputTokens: usage.input_tokens,
            outputTokens: usage.output_tokens,
            cacheReadTokens: usage.cache_read_input_tokens ?? 0,
            cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
          },
          stop,
        );
      const free = await anthropic().messages.create({
        model,
        max_tokens: COMPARISON_MAX_TOKENS,
        ...reasoningFor(model),
        system: [{ type: "text", text: COMPARISON_PROMPT }, { type: "text", text: languageLine(requestLang()) }],
        messages: [{ role: "user", content }],
      });
      await record(model, free.usage, free.stop_reason);
      const opinion = free.content
        .filter((b): b is Anthropic.TextBlock => b.type === "text")
        .map((b) => b.text)
        .join("\n")
        .trim();
      if (!opinion) throw new Error("El entrenador no entregó su opinión");

      // Paso 2: otro modelo (barato, sin ver las fotos) solo pasa esa opinión al formulario de la app.
      const structurer = modelsFor("c").chat;
      let parsed: ReturnType<typeof outputSchema.safeParse> | null = null;
      for (let attempt = 1; attempt <= COMPARISON_ATTEMPTS; attempt++) {
        const response = await anthropic().messages.create({
          model: structurer,
          max_tokens: STRUCTURE_MAX_TOKENS,
          ...reasoningFor(structurer),
          system: [{ type: "text", text: COMPARISON_STRUCTURE_PROMPT }, { type: "text", text: languageLine(requestLang()) }],
          tools: [EMIT_COMPARISON],
          tool_choice: { type: "tool", name: "emit_comparison" },
          messages: [{ role: "user", content: `Opinión del entrenador:\n\n${opinion}` }],
        });
        await record(structurer, response.usage, response.stop_reason);
        const block = response.content.find((b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === "emit_comparison");
        parsed = outputSchema.safeParse(block?.input);
        if (parsed.success) break;
        // Solo los campos que fallan, nunca el texto (son datos de salud).
        this.logger.warn(
          `Comparación incompleta (intento ${attempt} de ${COMPARISON_ATTEMPTS}, ${response.stop_reason}): ${parsed.error.issues.map((i) => i.path.join(".") || "(respuesta)").join(", ")}`,
        );
      }
      if (!parsed?.success) throw new Error("La IA no entregó el análisis con el formato pedido");
      // Si mientras tanto se borró una de las fotos o se retiró el consentimiento, el texto no se guarda.
      const [stillThere, consent] = await Promise.all([
        this.photos.countDocuments({ _id: { $in: [photos[0].id, photos[1].id] }, userId: user.userId }),
        this.consents.exists({ userId: user.userId }),
      ]);
      if (stillThere < 2 || !consent) {
        await this.comparisons.deleteOne({ _id: id, runToken: token });
        return;
      }
      await this.comparisons.updateOne(
        { _id: id, status: "running", runToken: token },
        { $set: { status: "done", summary: parsed.data.summary, zones: parsed.data.zones, caveat: parsed.data.caveat } },
      );
    } catch (error) {
      this.logger.error(`La comparación de fotos falló: ${error instanceof Error ? error.message : String(error)}`);
      // Un fallo no gasta una de las oportunidades del día.
      await this.comparisons
        .updateOne({ _id: id, status: "running", runToken: token }, { $set: { status: "error", unavailable: isBillingError(error) }, $inc: { runs: -1 } })
        .catch(() => undefined);
    }
  }

  /** Borra los análisis que mencionan esa foto. */
  async removeForPhoto(userId: string, photoId: string): Promise<void> {
    await this.comparisons.deleteMany({ userId, $or: [{ beforeId: photoId }, { afterId: photoId }] });
  }

  async removeAll(userId: string): Promise<void> {
    await this.comparisons.deleteMany({ userId });
  }

  private async photo(userId: string, id: string): Promise<StudyPhotoDocument> {
    const doc = isValidObjectId(id) ? await this.photos.findOne({ _id: id, userId }) : null;
    if (!doc) throw new NotFoundException("Foto no encontrada");
    return doc;
  }

  private toDto(doc: StudyComparisonDocument): StudyComparison {
    const stale = doc.status === "running" && Date.now() - doc.updatedAt.getTime() > STALE_MS;
    const today = new Date().toISOString().slice(0, 10);
    return {
      id: doc.id,
      beforeId: doc.beforeId,
      afterId: doc.afterId,
      status: stale ? "error" : doc.status,
      ...(doc.status === "error" && doc.unavailable ? { unavailable: true } : {}),
      ...(doc.status === "done" ? { summary: doc.summary, zones: doc.zones, caveat: doc.caveat || undefined } : {}),
      createdAt: doc.createdAt.toISOString(),
      runsLeft: Math.max(0, STUDY_COMPARE_MAX_RUNS_PER_DAY - (doc.runsDay === today ? doc.runs : 0)),
    };
  }
}
