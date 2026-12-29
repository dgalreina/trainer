
import { hideRepliesMark } from "@trainer/shared";

/**
 * Lo que lleva escrito el entrenador mientras contesta (y qué está haciendo), para que la app lo vaya enseñando. El
 * texto llega de Claude en trozos muy pequeños: aquí se junta y se guarda como mucho cada `everyMs`, y nunca hay dos
 * escrituras a la vez (si la base de datos va lenta, se guarda lo último, sin acumular una cola).
 */
export interface JobSnapshot {
  partial: string;
  activity: string | null;
}

/** Cada cuánto se guarda como mucho lo que lleva escrito (ms). */
export const PROGRESS_EVERY_MS = 300;

/** Qué se le dice al usuario mientras se usa cada herramienta. */
export const ACTIVITIES: Record<string, string> = {
  getRecentSessions: "Mirando tus entrenos…",
  getExerciseProgress: "Mirando tu progreso…",
  getWeightTrend: "Mirando tu peso…",
  getDailySteps: "Mirando tus pasos…",
  getActiveTraining: "Mirando tu entrenamiento…",
  analyzeTrainings: "Analizando tus entrenamientos…",
  searchExercises: "Buscando ejercicios…",
  proposeTraining: "Preparando tu entrenamiento…",
  getDietTargets: "Calculando tus calorías…",
  searchFoods: "Buscando alimentos…",
  getNutritionSummary: "Mirando lo que has comido…",
  getActiveDiet: "Mirando tu dieta…",
  proposeDiet: "Preparando tu dieta…",
  proposePlan: "Preparando tu plan…",
  getPlan: "Mirando tu plan…",
  saveTrainingSetup: "Apuntándolo…",
  getDayLog: "Mirando tu día…",
  logWeight: "Apuntando tu peso…",
  logSteps: "Apuntando tus pasos…",
  proposeMealLog: "Preparando lo que apunto…",
  listMyExercises: "Mirando qué puedes hacer en casa…",
};

export const activityFor = (tool: string): string => ACTIVITIES[tool] ?? "Consultando tus datos…";

export class JobProgress {
  private text = "";
  private activity: string | null = null;
  private newTurn = false;
  private closed = false;
  private timer: ReturnType<typeof setTimeout> | null = null;
  private writing: Promise<unknown> | null = null;
  /** Hay novedades que llegaron mientras se estaba guardando. */
  private pending = false;

  constructor(
    private readonly write: (snapshot: JobSnapshot) => Promise<unknown>,
    private readonly everyMs = PROGRESS_EVERY_MS,
  ) {}

  /** Dónde acababa el texto cuando empezó la llamada actual (para poder descartarla). */
  private turnStart = 0;

  /** Empieza otra llamada a Claude: lo que escriba irá en un párrafo aparte de lo anterior. */
  startTurn(): void {
    this.newTurn = true;
    this.turnStart = this.text.length;
  }

  /** Descarta lo escrito en la llamada actual (se repite con otro modelo): el usuario no ve un preámbulo que no cuenta. */
  discardTurn(): void {
    this.text = this.text.slice(0, this.turnStart);
    this.newTurn = true;
    this.schedule();
  }

  addText(delta: string): void {
    let piece = delta;
    if (this.newTurn) {
      piece = piece.trimStart();
      if (!piece) return;
      if (this.text) this.text = `${this.text.trimEnd()}\n\n`;
      this.newTurn = false;
    }
    this.text += piece;
    this.activity = null;
    this.schedule();
  }

  setActivity(activity: string): void {
    this.activity = activity;
    this.schedule();
  }

  /** Deja de guardar y espera a la escritura que esté a medias (antes de dar el mensaje por terminado). */
  async close(): Promise<void> {
    this.closed = true;
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    await this.writing;
  }

  private schedule(): void {
    if (this.closed || this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
    }, this.everyMs);
  }

  private flush(): void {
    if (this.writing) {
      this.pending = true;
      return;
    }
    const snapshot = { partial: hideRepliesMark(this.text), activity: this.activity };
    // Si falla no pasa nada: es solo el avance.
    this.writing = Promise.resolve()
      .then(() => this.write(snapshot))
      .catch(() => undefined)
      .then(() => {
        this.writing = null;
        if (this.pending) {
          this.pending = false;
          this.schedule();
        }
      });
  }
}
