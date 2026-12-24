import { CognitoIdentityProviderClient, ListUsersInGroupCommand } from "@aws-sdk/client-cognito-identity-provider";
import { Injectable, Logger, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { PLAN_PHASE_LABELS, doneRoutineIds, mayUseStudy, planProgress, splitReplies, type CoachPlan, type PlanMark, type WorkoutSession } from "@trainer/shared";
import { CoachPlanService } from "../plan/coach-plan.service.js";
import type { Model } from "mongoose";
import { AccountService } from "../../account/account.service.js";
import { pushTexts } from "../../i18n/push-texts.js";
import { ExercisesService } from "../../exercises/exercises.service.js";
import { PushSubscriptionDoc } from "../../push/push-subscription.schema.js";
import { ProfileService } from "../../profile/profile.service.js";
import { PushService } from "../../push/push.service.js";
import { SessionsService } from "../../sessions/sessions.service.js";
import { SettingsService } from "../../settings/settings.service.js";
import { TrainingsService } from "../../trainings/trainings.service.js";
import { anthropic, CHAT_MODEL, reasoningFor } from "../anthropic.js";
import { CoachContextService } from "../coach-context.service.js";
import { CoachConversationService } from "../coach-conversation.service.js";
import { CoachUsageService } from "../coach-usage.service.js";
import { CoachService } from "../coach.service.js";
import { localDate, localParts } from "../local-time.js";
import { SYSTEM_PROMPT, cardPrompt } from "../prompts/index.js";
import { NUDGE_PROMPT, planNudgePrompt } from "../prompts/nudge.js";

/** Cada cuánto mira el servidor si a alguien le toca el mensaje (una consulta con índice). */
const TICK_MS = 15 * 60 * 1000;
/** Cuánto antes de su hora habitual de entrenar se le escribe. */
const LEAD_MINUTES = 120;
/** Cuánto después de esa hora todavía vale mandarlo (por si un tick se retrasa o el servidor se reinicia). */
const WINDOW_MINUTES = 30;
/** Nunca se escribe antes de esta hora ni después de la otra (hora de Madrid). */
const EARLIEST = "08:00";
const LATEST = "21:30";
/** A partir de esta hora se calcula el plan del día (una vez al día). */
const PLAN_FROM = "05:00";
/** Entrenos mínimos para saber cuándo suele entrenar, y hasta dónde atrás se mira. */
const MIN_SESSIONS = 3;
const LOOKBACK_DAYS = 56;
const ADMIN_CACHE_MS = 30 * 60 * 1000;
const MAX_CHARS = 180;
/** Los avisos del plan (control, cambio de fase, meta) salen a partir de esta hora. */
const PLAN_NUDGE_FROM = "09:30";

const minutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
};
/** El lunes (AAAA-MM-DD) de la semana de un día. */
const mondayOf = (day: string) => {
  const d = new Date(`${day}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
  return d.toISOString().slice(0, 10);
};
const weekdayOf = (day: string) => new Date(`${day}T12:00:00Z`).getUTCDay();

/**
 * El entrenador escribe solo antes de entrenar (una vez al día se apunta la hora de cada persona y cada 15 minutos una sola
 * consulta con índice dice quién la tiene ya: no se repasa a todos los usuarios): unas dos horas antes de la hora a la que el usuario suele hacerlo ese día,
 * un mensaje corto y animado sobre la rutina que parece que le toca. Como mucho uno al día, y solo si tiene avisos
 * activados, plan con IA y el ajuste encendido. Solo lo hace el servidor que tenga `COACH_NUDGES=on` (no un `npm run start`
 * local contra la misma base de datos).
 */
@Injectable()
export class CoachNudgeService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CoachNudgeService.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;
  /** El día (hora de Madrid) para el que ya se calculó a quién le toca mensaje. */
  private plannedDay: string | null = null;
  private admins: { ids: Set<string>; at: number } | null = null;
  private cognito: CognitoIdentityProviderClient | null = null;

  constructor(
    @InjectModel(PushSubscriptionDoc.name) private readonly subscriptions: Model<PushSubscriptionDoc>,
    private readonly push: PushService,
    private readonly settings: SettingsService,
    private readonly sessions: SessionsService,
    private readonly trainings: TrainingsService,
    private readonly exercises: ExercisesService,
    private readonly context: CoachContextService,
    private readonly conversation: CoachConversationService,
    private readonly usage: CoachUsageService,
    private readonly coach: CoachService,
    private readonly accounts: AccountService,
    private readonly planService: CoachPlanService,
    private readonly profile: ProfileService,
  ) {}

  onModuleInit(): void {
    if (process.env.COACH_NUDGES !== "on") return;
    this.timer = setInterval(() => void this.tick(), TICK_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private async adminIds(): Promise<Set<string>> {
    if (this.admins && Date.now() - this.admins.at < ADMIN_CACHE_MS) return this.admins.ids;
    const ids = new Set<string>();
    try {
      this.cognito ??= new CognitoIdentityProviderClient({ region: process.env.AWS_REGION ?? "eu-west-1" });
      const out = await this.cognito.send(new ListUsersInGroupCommand({ UserPoolId: process.env.COGNITO_USER_POOL_ID, GroupName: "admin", Limit: 60 }));
      for (const user of out.Users ?? []) {
        const sub = user.Attributes?.find((a) => a.Name === "sub")?.Value;
        if (sub) ids.add(sub);
      }
    } catch (error) {
      this.logger.warn(`No se pudo leer la lista de administradores: ${error instanceof Error ? error.message : String(error)}`);
    }
    this.admins = { ids, at: Date.now() };
    return ids;
  }

  private async tick(): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      const now = localParts(new Date());
      // Una vez al día, a primera hora, se calcula a quién le toca mensaje y cuándo (también tras un reinicio).
      if (this.plannedDay !== now.day && now.time >= PLAN_FROM) {
        await this.planDay(now.day);
        this.plannedDay = now.day;
      }
      if (now.time < EARLIEST || now.time > LATEST) return;
      await this.planChecks(now);
      // Cada vuelta es UNA consulta con índice: quién tiene su hora en los últimos 30 minutos. Casi siempre, nadie.
      const due = await this.settings.nudgesDue(new Date(Date.now() - WINDOW_MINUTES * 60_000), new Date(), now.day);
      for (const userId of due) {
        try {
          await this.send(userId, now);
        } catch (error) {
          // Nunca se registra texto del usuario: solo qué falló.
          this.logger.warn(`Mensaje del entrenador no enviado: ${error instanceof Error ? error.message : String(error)}`);
        }
      }
    } catch (error) {
      this.logger.warn(`Reloj del entrenador: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.running = false;
    }
  }

  /** Días señalados del plan hasta una fecha: control de fotos, cambio de fase o fin. Una consulta con índice por vuelta. */
  private async planChecks(now: { day: string; time: string }): Promise<void> {
    if (now.time < PLAN_NUDGE_FROM) return;
    for (const due of await this.planService.dueOn(now.day)) {
      try {
        await this.sendPlan(due.userId, due.plan, due.mark, now.day);
      } catch (error) {
        this.logger.warn(`Aviso del plan no enviado: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }

  private async sendPlan(userId: string, plan: CoachPlan, mark: PlanMark, day: string): Promise<void> {
    // Solo a quien tiene avisos del móvil, el ajuste encendido y plan con IA; nunca a cuentas en borrado o suspendidas.
    if (!(await this.subscriptions.exists({ userId }))) return;
    if ((await this.accounts.pendingDeleteAt(userId)) || (await this.accounts.isSuspended(userId))) return;
    const settings = await this.settings.get(userId);
    if (!settings.coachNudges) return;
    const isAdmin = (await this.adminIds()).has(userId);
    if (!isAdmin && (await this.settings.aiPlan(userId)) === "gratis") return;
    try {
      await this.coach.assertQuota({ userId, isAdmin });
    } catch {
      return;
    }
    // Se reserva antes de llamar a la IA: dos servidores a la vez no mandan dos avisos.
    if (!(await this.planService.claimNudge(userId, day))) return;

    const progress = planProgress(plan, day);
    const what =
      mark.kind === "control"
        ? `Hoy es día de CONTROL del plan (cada ${plan.checkEveryWeeks} semanas), en la fase «${progress.phase.name}» (${PLAN_PHASE_LABELS[progress.phase.kind].toLowerCase()}), semana ${progress.phase.week} de ${progress.phase.totalWeeks}.`
        : mark.kind === "fase"
          ? `Hoy EMPIEZA la fase «${mark.phase}».${mark.control ? " Además, hoy toca CONTROL del plan." : ""}`
          : "Hoy es el ÚLTIMO día del plan.";
    const photos = mayUseStudy((await this.profile.get(userId)).birthDate, day);
    const raw = await this.writeFree(userId, planNudgePrompt(photos), `${what} Objetivo: «${plan.goal}». Quedan ${progress.daysLeft} días.`);
    if (!raw) return;
    const { text, replies } = splitReplies(raw);
    if (!text) return;
    await this.conversation.appendCoachMessage(userId, text, replies);
    await this.push.notify(userId, (lang) => ({ title: pushTexts(lang).coachTitle, body: text, path: "/?coach=1", tag: "coach-plan" }), 0);
  }

  /** Una llamada corta a Haiku con un prompt de tarea y un texto de datos. */
  private async writeFree(userId: string, task: string, info: string): Promise<string | null> {
    const card = await this.context.buildCard(userId);
    const lang = await this.push.languageOf(userId);
    const response = await anthropic().messages.create({
      model: CHAT_MODEL,
      max_tokens: 300,
      ...reasoningFor(CHAT_MODEL),
      system: [
        { type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } },
        { type: "text", text: cardPrompt(card, lang) },
        { type: "text", text: task },
      ],
      messages: [{ role: "user", content: info }],
    });
    await this.usage.record(
      userId,
      CHAT_MODEL,
      {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
        cacheWriteTokens: response.usage.cache_creation_input_tokens ?? 0,
      },
      response.stop_reason,
    );
    const block = response.content.find((b) => b.type === "text");
    if (!block || block.type !== "text" || response.stop_reason === "refusal") return null;
    const text = block.text.trim();
    return text || null;
  }

  /** Para cada persona con avisos activados, apunta la hora de hoy a la que le tocaría el mensaje (o ninguna). */
  private async planDay(day: string): Promise<void> {
    const userIds: string[] = await this.subscriptions.distinct("userId");
    const since = new Date(Date.now() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
    for (const userId of userIds) {
      try {
        const sessions = (await this.sessions.list(userId, 200, since)).filter((s) => s.routineId);
        // Si ya ha entrenado hoy (o hay pocos entrenos para saber su hora), hoy no hay mensaje.
        if (sessions.length < MIN_SESSIONS || sessions.some((s) => localParts(new Date(s.date)).day === day)) {
          await this.settings.setNudgeAt(userId, null);
          continue;
        }
        const usual = this.usualTime(sessions, day);
        const start = usual === null ? -1 : usual - LEAD_MINUTES;
        await this.settings.setNudgeAt(userId, start < minutes(EARLIEST) ? null : localDate(day, `${String(Math.floor(start / 60)).padStart(2, "0")}:${String(start % 60).padStart(2, "0")}`));
      } catch (error) {
        this.logger.warn(`No se pudo planificar el mensaje de una persona: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }

  /** A esta persona le toca ya el mensaje: se comprueba lo último y, solo si todo encaja, se llama a la IA. */
  private async send(userId: string, now: { day: string; time: string }): Promise<void> {
    // Una cuenta que ha pedido borrarse, o que está suspendida, no recibe nada.
    if ((await this.accounts.pendingDeleteAt(userId)) || (await this.accounts.isSuspended(userId))) return;
    const settings = await this.settings.get(userId);
    if (!settings.coachNudges || !settings.activeTrainingId) return;

    const since = new Date(Date.now() - LOOKBACK_DAYS * 24 * 60 * 60 * 1000);
    const sessions = (await this.sessions.list(userId, 200, since)).filter((s) => s.routineId);
    // Si ya ha entrenado hoy (desde que se planificó), no hay nada que animar.
    if (sessions.some((s) => localParts(new Date(s.date)).day === now.day)) return;
    const target = this.usualTime(sessions, now.day);
    if (target === null) return;

    // Sin agobiar: si no ha entrenado tras los dos últimos avisos, no se insiste (hasta que vuelva a entrenar por su cuenta).
    const trained = new Set(sessions.map((s) => localParts(new Date(s.date)).day));
    const past = (await this.settings.nudgeDays(userId)).filter((d) => d < now.day);
    const last = past[past.length - 1];
    if (last && ![...trained].some((d) => d > last)) {
      let misses = 0;
      for (const d of [...past].reverse()) {
        if (trained.has(d)) break;
        misses++;
      }
      if (misses >= 2) return;
    }

    const isAdmin = (await this.adminIds()).has(userId);
    const plan = isAdmin ? "pro" : await this.settings.aiPlan(userId);
    if (plan === "gratis") return;
    try {
      await this.coach.assertQuota({ userId, isAdmin });
    } catch {
      return;
    }

    const training = await this.trainings.get(userId, settings.activeTrainingId).catch(() => null);
    if (!training || training.routines.length === 0) return;
    const done = doneRoutineIds(
      training.routines.map((r) => r.id),
      sessions as WorkoutSession[],
      settings.routinesResetAt,
    );
    let index = training.routines.findIndex((r) => !done.has(r.id));
    if (index < 0) {
      // Ha hecho todas: descansa hasta que empiece la semana siguiente (de lunes a domingo); entonces toca la primera.
      const ids = new Set(training.routines.map((r) => r.id));
      const lastDone = sessions.filter((s) => s.routineId && ids.has(s.routineId)).map((s) => localParts(new Date(s.date)).day).sort().pop();
      if (!lastDone || mondayOf(lastDone) >= mondayOf(now.day)) return;
      index = 0;
    }

    // Se reserva el día antes de llamar a la IA: así dos servidores a la vez no mandan dos mensajes.
    if (!(await this.settings.claimNudgeDay(userId, now.day))) return;

    const routine = training.routines[index];
    const catalog = new Map((await this.exercises.list(userId)).map((e) => [e.id, e]));
    const slots = routine.slots.map((s) => catalog.get(s.exerciseId)).filter((e): e is NonNullable<typeof e> => Boolean(e));
    const groups = [...new Set(slots.map((e) => e.category))].slice(0, 3);
    const text = await this.write(userId, {
      routine: routine.name || `Día ${index + 1}`,
      groups,
      exercises: slots.slice(0, 5).map((e) => e.name),
      at: localDate(now.day, `${String(Math.floor(target / 60)).padStart(2, "0")}:${String(target % 60).padStart(2, "0")}`),
    });
    if (!text) return;

    await this.conversation.appendCoachMessage(userId, text);
    await this.push.notify(userId, (lang) => ({ title: pushTexts(lang).coachTitle, body: text, path: "/?coach=1", tag: "coach-nudge" }), 0);
  }

  /** La hora (en minutos desde medianoche) a la que suele empezar a entrenar este día de la semana, o en general. */
  private usualTime(sessions: { date: string }[], day: string): number | null {
    const starts = sessions.map((s) => {
      const p = localParts(new Date(s.date));
      return { weekday: weekdayOf(p.day), minutes: minutes(p.time) };
    });
    const sameDay = starts.filter((s) => s.weekday === weekdayOf(day));
    // Solo los días de la semana en que de verdad entrena (al menos 2 veces en el periodo): ni fines de semana ni días raros.
    return sameDay.length >= 2 ? median(sameDay.map((s) => s.minutes)) : null;
  }

  /** Una llamada corta a Haiku. Devuelve null si no sale un texto aprovechable. */
  private async write(userId: string, info: { routine: string; groups: string[]; exercises: string[]; at: Date }): Promise<string | null> {
    const card = await this.context.buildCard(userId);
    const lang = await this.push.languageOf(userId);
    const time = localParts(info.at).time;
    const response = await anthropic().messages.create({
      model: CHAT_MODEL,
      max_tokens: 200,
      ...reasoningFor(CHAT_MODEL),
      system: [
        { type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } },
        { type: "text", text: cardPrompt(card, lang) },
        { type: "text", text: NUDGE_PROMPT },
      ],
      messages: [
        {
          role: "user",
          content:
            `Hora a la que suele entrenar hoy: ${time}. Rutina que parece que le toca: «${info.routine}»` +
            (info.groups.length > 0 ? `, de ${info.groups.join(", ")}` : "") +
            (info.exercises.length > 0 ? `. Ejercicios: ${info.exercises.join(", ")}` : "") +
            ".",
        },
      ],
    });
    await this.usage.record(
      userId,
      CHAT_MODEL,
      {
        inputTokens: response.usage.input_tokens,
        outputTokens: response.usage.output_tokens,
        cacheReadTokens: response.usage.cache_read_input_tokens ?? 0,
        cacheWriteTokens: response.usage.cache_creation_input_tokens ?? 0,
      },
      response.stop_reason,
    );
    const block = response.content.find((b) => b.type === "text");
    const text = block && block.type === "text" ? block.text.trim().replace(/^["«]|["»]$/g, "").replace(/\s+/g, " ") : "";
    if (!text || response.stop_reason === "refusal") return null;
    return text.length > MAX_CHARS ? `${text.slice(0, MAX_CHARS - 1)}…` : text;
  }
}
