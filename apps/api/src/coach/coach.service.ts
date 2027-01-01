import type Anthropic from "@anthropic-ai/sdk";
import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { COACH_PDF_MAX_BYTES, COACH_PDF_MAX_PAGES, type AiPlan, type CoachJob, CoachMessage, CoachStoredMessage, CoachUsage, CoachWelcomeStarted, TrainingChart } from "@trainer/shared";
import { aiTier, splitReplies } from "@trainer/shared";
import { APIError, RateLimitError } from "@anthropic-ai/sdk";
import type { AuthUser } from "../auth/current-user.decorator.js";
import { randomUUID } from "node:crypto";
import { PhotoStorage } from "../photos/photo-storage.js";
import { sanitizeJpegSized } from "../photos/jpeg.js";
import { SettingsService } from "../settings/settings.service.js";
import { anthropic, CHAT_MODEL, DESIGN_MAX_TOKENS, designReasoningFor, modelsFor, reasoningFor } from "./anthropic.js";
import { CoachModelPolicy } from "./model-policy.js";
import { CoachContextService } from "./coach-context.service.js";
import { activityFor, JobProgress } from "./coach-job-progress.js";
import { CoachConversationService } from "./coach-conversation.service.js";
import { CoachJobsService } from "./coach-jobs.service.js";
import { CoachUsageService, estimateCostEur, monthKey } from "./coach-usage.service.js";
import { CoachProposalsService } from "./proposals/coach-proposals.service.js";
import { CoachToolsService } from "./tools/coach-tools.service.js";
import { TOOLS } from "./tools/definitions.js";
import { MONTHLY_TOKEN_CAP } from "./plans.js";
import { SYSTEM_PROMPT, WELCOME_MESSAGE, cardPrompt } from "./prompts/index.js";
import { requestLang } from "../i18n/language.js";
import { translateError } from "../i18n/errors.js";
import { coachTexts } from "./coach-texts.js";
import { actionRecord } from "./card-note.js";
import { ExercisesService } from "../exercises/exercises.service.js";

/**
 * Tope de tokens de cada respuesta: acota lo que puede costar una sola llamada. Incluye los tokens de pensamiento (con
 * 600 se llegó a gastar todo pensando tras una consulta y la respuesta salió vacía) y el diseño de un entrenamiento,
 * que es largo (varios días con todas sus series).
 */
const MAX_TOKENS = 6000;
/** Cuántas vueltas de «Claude pide una herramienta → la ejecutamos» se permiten por mensaje. Cada vuelta es una llamada que cuesta. */
const MAX_TOOL_TURNS = 6;
/**
 * Las herramientas que DISEÑAN algo nuevo: cuando se piden con los ajustes del chat, esa vuelta se corta y se repite con
 * los de diseñar (Sonnet con esfuerzo alto).
 */
const DESIGN_TOOLS = new Set(["proposeTraining", "proposeDiet", "proposePlan"]);
/** Cuánta conversación se reenvía a Claude en cada llamada (en tokens estimados). La API no tiene memoria: se manda el historial. */
const HISTORY_TOKEN_BUDGET = 6000;

/** Estimación gruesa (~4 caracteres por token en español); basta para recortar el historial. */
const estimateTokens = (text: string) => Math.ceil(text.length / 4);

/** Lado más largo de una foto adjunta: lo bastante para leer la letra de una hoja de entreno. */
const COACH_IMAGE_MAX_SIDE = 2000;

/** Lo adjunto a un mensaje: una foto o un PDF, guardados 30 días en el bucket privado. */
type Attachment = { kind: "image" | "pdf"; key: string; bytes: Buffer };

/** Cuántos mensajes atrás se le sigue enseñando un adjunto (PDF o foto) a la IA, para que pueda consultarlo al aclarar dudas. */
const ATTACHMENT_WINDOW_MESSAGES = 12;

/** Un PDF de verdad, de tamaño y páginas razonables (cada página cuesta tokens). */
function checkPdf(bytes: Buffer): void {
  if (bytes.length > COACH_PDF_MAX_BYTES || bytes.subarray(0, 5).toString("latin1") !== "%PDF-") {
    throw new BadRequestException("El PDF no es válido o pesa demasiado (máximo 5 MB)");
  }
  // Cuenta las páginas sin abrirlo del todo: cada una es un objeto «/Type /Page» (distinto de «/Pages»).
  const pages = (bytes.toString("latin1").match(/\/Type\s*\/Page(?![a-zA-Z])/g) ?? []).length;
  if (pages > COACH_PDF_MAX_PAGES) throw new BadRequestException(`El PDF tiene demasiadas páginas (máximo ${COACH_PDF_MAX_PAGES})`);
}

/** Los mensajes más recientes que caben en el presupuesto. Siempre se conserva el último (el del usuario). */
export function trimHistory<T extends CoachMessage>(messages: T[], budget = HISTORY_TOKEN_BUDGET): T[] {
  const kept: T[] = [];
  let tokens = 0;
  for (const message of [...messages].reverse()) {
    tokens += estimateTokens(message.content);
    if (tokens > budget && kept.length > 0) break;
    kept.unshift(message);
  }
  // La conversación que se envía debe empezar por un mensaje del usuario.
  while (kept.length > 1 && kept[0].role !== "user") kept.shift();
  return kept;
}

/** El error de una llamada, como lo ve la app: un mensaje listo para enseñar y, a veces, un código. */
function describeError(error: unknown): { message: string; code?: string } {
  if (error instanceof HttpException) {
    const body = error.getResponse();
    if (typeof body === "object" && body !== null) {
      const { message, code } = body as { message?: string; code?: string };
      return { message: message ?? error.message, code };
    }
    return { message: error.message };
  }
  return { message: "No he podido responder ahora mismo. Inténtalo de nuevo." };
}

@Injectable()
export class CoachService {
  private readonly logger = new Logger(CoachService.name);

  constructor(
    private readonly context: CoachContextService,
    private readonly conversation: CoachConversationService,
    private readonly jobs: CoachJobsService,
    private readonly proposals: CoachProposalsService,
    private readonly tools: CoachToolsService,
    private readonly usage: CoachUsageService,
    private readonly settings: SettingsService,
    private readonly policy: CoachModelPolicy,
    private readonly storage: PhotoStorage,
    private readonly exercises: ExercisesService,
  ) {}

  /**
   * El usuario dice `text`. Se comprueba el plan y el tope, se crea un «trabajo» y se contesta EN SEGUNDO PLANO: una
   * respuesta con herramientas o un entrenamiento tarda más de lo que aguanta el API Gateway (30 s). La app recibe el
   * `jobId` y pregunta por él hasta que está. El servidor es de arranque continuo (Fargate), así que el trabajo sigue
   * aunque la app cierre; la respuesta se guarda igualmente en la conversación.
   */
  async startChat(user: AuthUser, text: string, imageBase64?: string, pdfBase64?: string): Promise<{ jobId: string }> {
    await this.assertQuota(user);
    // Lo adjunto se revisa antes de gastar nada. Una foto tiene que ser un JPEG válido (se le quitan los datos ocultos,
    // como el GPS); un PDF, un PDF de verdad, de pocas páginas.
    const clean = imageBase64 ? sanitizeJpegSized(Buffer.from(imageBase64, "base64"), COACH_IMAGE_MAX_SIDE) : null;
    if (imageBase64 && !clean) throw new BadRequestException("La foto no es válida");
    const pdf = pdfBase64 ? Buffer.from(pdfBase64, "base64") : null;
    if (pdf) checkPdf(pdf);
    await this.jobs.expireStale(user.userId);
    let job;
    try {
      job = await this.jobs.create(user.userId);
    } catch (error) {
      // El índice único de la base de datos rechaza un segundo mensaje en marcha del mismo usuario.
      if ((error as { code?: number }).code === 11000) {
        throw new ConflictException({ code: "coach_busy", message: "Todavía estoy contestando tu mensaje anterior." });
      }
      throw error;
    }
    // La foto se guarda en el bucket privado (30 días) para poder enseñarla en la conversación; a Claude solo viaja en este mensaje.
    let photo: Attachment | undefined;
    const file = clean ? { kind: "image" as const, ext: "jpg", bytes: clean.bytes, type: "image/jpeg" } : pdf ? { kind: "pdf" as const, ext: "pdf", bytes: pdf, type: "application/pdf" } : null;
    if (file) {
      const stored: Attachment = { kind: file.kind, key: `coach/${randomUUID()}.${file.ext}`, bytes: file.bytes };
      photo = stored;
      try {
        await this.storage.put(stored.key, stored.bytes, file.type);
      } catch (error) {
        await this.jobs.fail(job.id, "No he podido guardar la foto. Inténtalo de nuevo.").catch(() => undefined);
        throw error;
      }
    }
    void this.runJob(job.id, user, text, false, photo);
    return { jobId: job.id };
  }

  /**
   * El entrenador se presenta a un usuario nuevo. Solo la primera vez y sin conversación previa; lo que «dice» el
   * usuario es un aviso de la app que no se le enseña.
   */
  async startWelcome(user: AuthUser): Promise<CoachWelcomeStarted> {
    await this.assertQuota(user);
    const [settings, stored] = await Promise.all([this.settings.get(user.userId), this.conversation.list(user.userId, 1)]);
    if (settings.coachWelcomed) return { jobId: null };
    // Quien ya hablaba con él no necesita presentación (tampoco si algún día borra la conversación).
    if (stored.length > 0) {
      await this.settings.markCoachWelcomed(user.userId);
      return { jobId: null };
    }
    await this.jobs.expireStale(user.userId);
    let job;
    try {
      job = await this.jobs.create(user.userId, true);
    } catch (error) {
      // Ya hay uno en marcha. Si es la propia presentación (se recargó la app a medias), se sigue esa.
      if ((error as { code?: number }).code === 11000) {
        const running = await this.jobs.findRunning(user.userId);
        return { jobId: running?.welcome ? running.id : null };
      }
      throw error;
    }
    void this.runJob(job.id, user, WELCOME_MESSAGE, true);
    return { jobId: job.id };
  }

  private async runJob(jobId: string, user: AuthUser, text: string, welcome = false, photo?: Attachment): Promise<void> {
    const progress = new JobProgress(({ partial, activity }) => this.jobs.progress(jobId, partial, activity));
    try {
      const { reply, proposalId, changed, replies, chart } = await this.chat(user, text, progress, welcome, photo);
      if (welcome) await this.settings.markCoachWelcomed(user.userId);
      await progress.close();
      await this.jobs.complete(jobId, reply, proposalId, changed, replies, chart);
    } catch (error) {
      await progress.close();
      const { message, code } = describeError(error);
      if (!(error instanceof HttpException)) {
        this.logger.error(`El mensaje falló: ${error instanceof Error ? error.message : String(error)}`);
      }
      await this.jobs.fail(jobId, message, code).catch(() => undefined);
    }
  }

  /** El estado de un mensaje en curso, para que la app lo consulte. */
  async job(userId: string, jobId: string): Promise<CoachJob> {
    const job = await this.jobs.get(userId, jobId);
    if (!job) throw new NotFoundException("Mensaje no encontrado");
    if (job.status === "error") {
      return { status: "error", error: { message: translateError(job.errorMessage ?? "No he podido responder.", requestLang()), code: job.errorCode ?? undefined } };
    }
    if (job.status === "running") {
      return { status: "running", partial: job.partial ?? undefined, activity: job.activity ? translateError(job.activity, requestLang()) : undefined };
    }
    const proposal = job.proposalId ? (await this.proposals.views(userId, [job.proposalId])).get(job.proposalId) : undefined;
    return {
      status: "done",
      reply: job.reply ?? "",
      proposal,
      ...(job.chart ? { chart: job.chart } : {}),
      ...(job.changed ? { changed: true } : {}),
      ...(job.replies && job.replies.length > 0 ? { replies: job.replies } : {}),
    };
  }

  /** Borra la conversación y las propuestas del usuario. Si hay un mensaje en marcha, no: reaparecería al terminar. */
  async clearConversation(userId: string): Promise<void> {
    if (await this.jobs.findRunning(userId)) {
      throw new ConflictException({ code: "coach_busy", message: "Espera a que termine de contestarte para borrar la conversación." });
    }
    const photos = await this.conversation.imageKeys(userId);
    await this.conversation.clear(userId);
    // Las fotos de la conversación también se borran del almacenamiento.
    await Promise.all(photos.map((key) => this.storage.remove(key).catch(() => undefined)));
    await this.proposals.clearAll(userId);
    await this.jobs.clearAll(userId);
  }

  /** La conversación guardada, con la tarjeta de propuesta (y su estado actual) en los mensajes que la llevan. */
  async messages(userId: string): Promise<CoachStoredMessage[]> {
    const stored = await this.conversation.list(userId);
    const ids = stored.flatMap((m) => (m.proposalId ? [m.proposalId] : []));
    const views = await this.proposals.views(userId, ids);
    return Promise.all(
      stored.map(async ({ proposalId, imageKey, ...m }) => ({
        ...m,
        ...(proposalId && views.has(proposalId) ? { proposal: views.get(proposalId) } : {}),
        ...(imageKey ? { imageUrl: await this.storage.url(imageKey) } : {}),
      })),
    );
  }

  /**
   * La vuelta de conversación: la conversación sale de Mongo (no la manda la app) y, si todo va bien, se guarda la vuelta
   * entera. Si Claude necesita un dato concreto, pide una herramienta (`tool_use`): la ejecutamos con los datos del
   * usuario, le devolvemos el resultado y repetimos hasta que responde con texto (o se acaban las vueltas).
   */
  private async chat(
    user: AuthUser,
    text: string,
    progress: JobProgress,
    hideText = false,
    photo?: Attachment,
  ): Promise<{ reply: string; proposalId: string | null; changed: boolean; replies: string[]; chart: TrainingChart | null }> {
    const { userId } = user;
    const [baseCard, past, done] = await Promise.all([
      this.context.buildCard(userId),
      this.conversation.history(userId),
      this.conversation.actions(userId),
    ]);
    // Detrás de la ficha, lo que ya hizo (tarjetas con su estado de ahora y lo apuntado).
    const cards = await this.proposals.views(userId, done.flatMap((d) => (d.proposalId ? [d.proposalId] : [])));
    const catalog = [...cards.values()].some((c) => c.kind === "training") ? await this.exercises.listWithEquipment(userId) : [];
    const categories = new Map(catalog.map((e) => [e.id, e.category]));
    const card = baseCard + actionRecord(done, cards, (id) => categories.get(id));
    // Lo que se manda a Claude. Los pasos con herramientas viven solo aquí, en esta llamada: no se guardan en la conversación.
    const trimmed = trimHistory([...past, { role: "user" as const, content: text || "(foto)" }]);
    // Sin campos de más: la API de Claude rechaza los que no conoce.
    const convo: Anthropic.MessageParam[] = trimmed.map(({ role, content }) => ({ role, content }));
    // Un adjunto (PDF o foto) de un mensaje reciente se le vuelve a enseñar: la IA no recuerda lo que no ve, y si aclaras una
    // duda sobre la hoja o sobre el plato tiene que poder volver a mirarlo. El más reciente solo, y solo mientras la
    // conversación siga cerca de él; los demás llevan una nota.
    type Kept = { fileKey?: string; fileKind?: "image" | "pdf" };
    let fileAt = -1;
    for (let i = trimmed.length - 2; i >= Math.max(0, trimmed.length - 1 - ATTACHMENT_WINDOW_MESSAGES); i--) {
      if ((trimmed[i] as Kept).fileKey) {
        fileAt = i;
        break;
      }
    }
    for (let i = 0; i < trimmed.length - 1; i++) {
      const { fileKey, fileKind } = trimmed[i] as Kept;
      if (!fileKey || !fileKind) continue;
      const bytes = i === fileAt ? await this.storage.read(fileKey) : null;
      convo[i] = bytes
        ? {
            role: "user",
            content: [
              fileKind === "pdf"
                ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: bytes.toString("base64") } }
                : { type: "image", source: { type: "base64", media_type: "image/jpeg", data: bytes.toString("base64") } },
              { type: "text", text: trimmed[i].content },
            ],
          }
        : { role: convo[i].role, content: `${trimmed[i].content}

[Adjuntó ${fileKind === "pdf" ? "un PDF" : "una foto"} hace un rato: ya no se te muestra, solo lo que dijiste de ${fileKind === "pdf" ? "él" : "ella"}.]` };
    }
    // El adjunto de ESTE mensaje viaja aquí; el de mensajes anteriores se vuelve a enseñar más arriba si sigue cerca.
    if (photo) {
      convo[convo.length - 1] = {
        role: "user",
        content: [
          photo.kind === "pdf"
            ? { type: "document", source: { type: "base64", media_type: "application/pdf", data: photo.bytes.toString("base64") } }
            : { type: "image", source: { type: "base64", media_type: "image/jpeg", data: photo.bytes.toString("base64") } },
          { type: "text", text: text || (photo.kind === "pdf" ? "Te paso este PDF." : "Te paso esta foto.") },
        ],
      };
    }

    // Lo que escribe antes de consultar algo («Voy a mirar tus entrenos») también es parte de la respuesta: el usuario
    // ya lo ha visto escribirse.
    const preambles: string[] = [];
    let answer = "";
    let refused = false;
    let usedTools = false;
    let proposalId: string | null = null;
    let proposalKind: "training" | "diet" | "meals" | "plan" = "training";
    let changed = false;
    let chart: TrainingChart | null = null;
    // El modelo depende del tramo de uso del mes: con margen (A) el chat va con Sonnet; al pasar el 80 % (B) con Haiku y solo
    // los diseños con Sonnet; pasado el 90 % (C), todo con Haiku. Cambia entre mensajes, nunca a mitad de uno.
    const month = await this.monthUsage(user);
    const models = modelsFor(aiTier(month.totalTokens, month.capTokens));
    this.policy.set(userId, aiTier(month.totalTokens, month.capTokens));
    let model = models.chat;
    // Si pide diseñar algo nuevo, se pasa al modelo y al esfuerzo de diseñar (con todo en Haiku no hay nada que subir).
    let designing = false;
    // Lo que apunta por su cuenta, para recordárselo en los mensajes siguientes.
    const actions: string[] = [];
    try {
      for (let turn = 0; turn < MAX_TOOL_TURNS; turn++) {
        // Cada vuelta es una llamada que cuesta: el tope mensual se vuelve a comprobar (la primera ya lo hizo `startChat`).
        if (turn > 0) await this.assertQuota(user);
        const response = await this.ask(userId, card, convo, turn === MAX_TOOL_TURNS - 1, progress, model, designing, !designing && models.design !== CHAT_MODEL);
        if (response === "escalate") {
          // Quería diseñar algo nuevo: se descarta su intento (apenas ha costado) y esta misma vuelta se hace para diseñar.
          model = models.design;
          designing = true;
          progress.discardTurn();
          turn -= 1;
          continue;
        }
        if (response.stop_reason !== "tool_use") {
          answer = this.replyFrom(response);
          refused = response.stop_reason === "refusal";
          break;
        }

        usedTools = true;
        const preamble = this.textOf(response);
        if (preamble) preambles.push(preamble);
        // Claude pide una o varias herramientas. Se ejecutan una tras otra (nunca en paralelo: una propuesta cuesta una
        // traducción) y todos los resultados vuelven en UN solo mensaje.
        convo.push({ role: "assistant", content: response.content });
        const results: Anthropic.ToolResultBlockParam[] = [];
        for (const block of response.content) {
          if (block.type !== "tool_use") continue;
          progress.setActivity(activityFor(block.name));
          let content: unknown;
          if ((block.name === "proposeTraining" || block.name === "proposeDiet" || block.name === "proposeMealLog" || block.name === "proposePlan") && proposalId) {
            // Solo una propuesta por mensaje: la segunda no se prepara.
            content = {
              error:
                "Solo una tarjeta por mensaje, y ya la has hecho. Si hay que cambiarla, él lo pedirá.",
            };
          } else {
            const outcome = await this.tools.run(userId, block.name, block.input);
            if (outcome.proposalId) {
              proposalId = outcome.proposalId;
              proposalKind = outcome.proposalKind ?? "training";
            }
            if (outcome.changed && !(outcome.content as { error?: string }).error) changed = true;
            if (outcome.action) actions.push(outcome.action);
            if (outcome.chart) chart = outcome.chart;
            content = outcome.content;
          }
          results.push({ type: "tool_result", tool_use_id: block.id, content: JSON.stringify(content) });
        }
        convo.push({ role: "user", content: results });
      }
    } catch (error) {
      // Si ya se había preparado una propuesta o apuntado algo, no se pierde: se guarda con un texto fijo.
      if (!proposalId && actions.length === 0) throw error;
      this.logger.warn(`La respuesta falló tras preparar o apuntar algo: ${error instanceof Error ? error.message : String(error)}`);
    }

    if (!answer && proposalId) {
      answer = coachTexts(requestLang()).prepared[proposalKind === "plan" || proposalKind === "meals" || proposalKind === "diet" ? proposalKind : "training"];
    }
    if (!answer && actions.length > 0) answer = coachTexts(requestLang()).noted(actions);
    // Una respuesta vacía no se guarda: ensuciaría la conversación y el siguiente mensaje partiría de ella.
    if (!answer) throw new ServiceUnavailableException("No he podido terminar la consulta. Inténtalo de nuevo.");
    const joined = refused ? answer : [...preambles, answer].join("\n\n");
    // Las respuestas que propone el entrenador van en una marca al final: se separan del texto. Con una tarjeta esperando
    // respuesta (sus botones ya lo dicen) no se enseñan.
    const split = splitReplies(joined);
    const reply = split.text || joined;
    const replies = proposalId ? [] : split.replies;

    await this.conversation.appendExchange(
      userId,
      text || (photo?.kind === "pdf" ? "📄 PDF" : "📷 Foto"),
      reply,
      usedTools,
      proposalId,
      hideText,
      actions,
      photo?.kind === "image" ? photo.key : undefined,
      photo?.kind === "pdf" ? photo.key : undefined,
      replies,
      chart ?? undefined,
    );
    return { reply, proposalId, changed, replies, chart };
  }

  /**
   * Una llamada a Claude, en streaming: la ficha en el `system`, la conversación y las herramientas. El texto se va
   * anotando en `progress` según llega, y al empezar a usar una herramienta se dice cuál. Siempre se contabilizan los tokens.
   */
  private async ask(
    userId: string,
    card: string,
    convo: Anthropic.MessageParam[],
    lastTurn: boolean,
    progress: JobProgress,
    model: string,
    designing: boolean,
    canEscalate: boolean,
  ): Promise<Anthropic.Message | "escalate"> {
    const params: Anthropic.MessageStreamParams = {
      model,
      max_tokens: designing ? DESIGN_MAX_TOKENS : MAX_TOKENS,
      // Un chat no necesita razonar a fondo: poco o nada de pensamiento (más rápido y barato; según el modelo). Los
      // tokens de pensamiento cuentan contra max_tokens, así que dejarlos activos podría gastar la respuesta entera.
      // Diseñar es la excepción: ahí sí merece la pena que piense más.
      ...(designing ? designReasoningFor(model) : reasoningFor(model)),
      system: [
        // Parte estable (se puede cachear: cambia solo cuando se edita el prompt)...
        { type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } },
        // ...y la ficha, que cambia con los datos del usuario, después.
        { type: "text", text: cardPrompt(card, requestLang()) },
      ],
      tools: TOOLS,
      // En la última vuelta ya no se permiten más herramientas: tiene que contestar con lo que tenga.
      ...(lastTurn ? { tool_choice: { type: "none" as const } } : {}),
      messages: convo,
    };
    let response: Anthropic.Message | "escalate";
    try {
      response = await this.stream(userId, params, progress, true, canEscalate);
      if (response === "escalate") return response;
    } catch (error) {
      this.logger.error(`Anthropic falló: ${error instanceof Error ? error.message : String(error)}`);
      if (error instanceof RateLimitError) {
        throw new HttpException(
          "El entrenador está muy solicitado. Prueba de nuevo en un momento.",
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
      throw new ServiceUnavailableException("El entrenador no está disponible ahora mismo.");
    }

    // Control de coste: cada llamada (también cada vuelta con herramientas) guarda quién gastó cuántos tokens.
    await this.recordUsage(userId, model, response.usage, response.stop_reason);
    return response;
  }

  /**
   * La respuesta en streaming. Los reintentos del SDK solo cubren el arranque: si el servicio falla ya empezada la
   * respuesta y aún no se había escrito nada, se reintenta aquí una vez. Lo gastado en un intento fallido también cuenta.
   */
  private async stream(
    userId: string,
    params: Anthropic.MessageStreamParams,
    progress: JobProgress,
    retry = true,
    /** Con los ajustes del chat: si pide diseñar algo nuevo, se corta en seco y se devuelve `"escalate"`. */
    canEscalate = false,
  ): Promise<Anthropic.Message | "escalate"> {
    const stream = anthropic().messages.stream(params);
    let wrote = false;
    let escalate = false;
    progress.startTurn();
    stream.on("text", (delta) => {
      wrote = true;
      progress.addText(delta);
    });
    stream.on("streamEvent", (event) => {
      if (event.type === "content_block_start" && event.content_block.type === "tool_use") {
        if (canEscalate && DESIGN_TOOLS.has(event.content_block.name)) {
          escalate = true;
          stream.abort();
          return;
        }
        progress.setActivity(activityFor(event.content_block.name));
      }
    });
    try {
      // El mensaje entero, igual que sin streaming (con las herramientas que pida y los tokens gastados).
      return await stream.finalMessage();
    } catch (error) {
      const unfinished = stream.currentMessage;
      if (unfinished) await this.recordUsage(userId, params.model, unfinished.usage, escalate ? "escalated" : "error").catch(() => undefined);
      if (escalate) return "escalate";
      // Un error que llega dentro del propio stream (por ejemplo, servicio saturado) no trae código HTTP.
      if (retry && !wrote && error instanceof APIError && error.status === undefined) {
        return this.stream(userId, params, progress, false, canEscalate);
      }
      throw error;
    }
  }

  private recordUsage(userId: string, model: string, usage: Anthropic.Usage, stopReason: string | null): Promise<unknown> {
    return this.usage.record(
      userId,
      model,
      {
        inputTokens: usage.input_tokens,
        outputTokens: usage.output_tokens,
        cacheReadTokens: usage.cache_read_input_tokens ?? 0,
        cacheWriteTokens: usage.cache_creation_input_tokens ?? 0,
      },
      stopReason,
    );
  }

  /** El texto de una respuesta que ya no pide herramientas. */
  private replyFrom(response: Anthropic.Message): string {
    if (response.stop_reason === "refusal") {
      return "Eso no te lo puedo responder. Pregúntame lo que quieras sobre tu entreno, tu dieta o tu progreso.";
    }
    const answer = this.textOf(response);
    // Sin texto (todo el tope se fue pensando): se devuelve vacío y `chat` avisa sin guardarlo.
    if (!answer) return "";
    // Si se cortó por el tope de tokens, que no acabe a media palabra sin avisar.
    return response.stop_reason === "max_tokens" ? `${answer}…` : answer;
  }

  /** El texto que lleva una respuesta (sin las peticiones de herramientas). */
  private textOf(response: Anthropic.Message): string {
    return response.content
      .filter((block): block is Anthropic.TextBlock => block.type === "text")
      .map((block) => block.text)
      .join("")
      .trim();
  }

  /** Lo que ha gastado el usuario este mes, frente a su tope. */
  async monthUsage(user: AuthUser): Promise<Omit<CoachUsage, "voiceChars" | "voiceCapChars">> {
    const month = monthKey(new Date());
    const [totals, plan] = await Promise.all([this.usage.month(user.userId, month), this.planOf(user)]);
    const inputTokens = totals.inputTokens + totals.cacheReadTokens + totals.cacheWriteTokens;
    return {
      month,
      plan,
      isAdmin: user.isAdmin,
      calls: totals.calls,
      inputTokens,
      outputTokens: totals.outputTokens,
      totalTokens: inputTokens + totals.outputTokens,
      capTokens: MONTHLY_TOKEN_CAP[plan],
      costEur: estimateCostEur(totals),
    };
  }

  /** El plan que rige: los administradores siempre `pro`; el resto, el que tengan guardado. */
  private planOf(user: AuthUser): Promise<AiPlan> | AiPlan {
    return user.isAdmin ? "pro" : this.settings.aiPlan(user.userId);
  }

  // Se comprueba ANTES de llamar: el último mensaje puede pasarse un poco del tope (no se sabe lo que costará hasta que responde).
  async assertQuota(user: AuthUser): Promise<void> {
    const usage = await this.monthUsage(user);
    if (usage.capTokens === 0) {
      throw new HttpException(
        { code: "ai_not_included", message: "Tu plan no incluye el entrenador de IA." },
        HttpStatus.FORBIDDEN,
      );
    }
    if (usage.totalTokens >= usage.capTokens) {
      throw new HttpException(
        { code: "ai_quota_exceeded", message: "Has llegado al límite de este mes. Se renueva el día 1." },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }
}
