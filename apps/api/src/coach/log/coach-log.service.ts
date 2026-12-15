import { Injectable } from "@nestjs/common";
import { dietIdOn, foodMacros, mealLogDays, type MealLog, type MealLogChange, type MealLogDesign, type MealLogPayload } from "@trainer/shared";
import { DietsService } from "../../diets/diets.service.js";
import { FoodsService } from "../../foods/foods.service.js";
import { MealLogsService } from "../../meal-logs/meal-logs.service.js";
import { SessionsService } from "../../sessions/sessions.service.js";
import { SettingsService } from "../../settings/settings.service.js";
import { StepsService } from "../../steps/steps.service.js";
import { WeightsService } from "../../weights/weights.service.js";
import { localDate, localParts } from "../local-time.js";
import { LogError, logsOfDay, momentOf, resolveDay } from "./day-log.js";

const DAY_MS = 86_400_000;

/** La misma comida: mismo nombre y los mismos alimentos en las mismas cantidades. */
function sameMeal(log: MealLog, name: string, items: { foodId: string; grams: number }[]): boolean {
  const key = (list: { foodId: string; grams: number }[]) => list.map((i) => `${i.foodId}:${i.grams}`).sort().join();
  return log.name === name && key(log.items) === key(items);
}

/**
 * Lo que el entrenador apunta en el calendario a partir de lo que el usuario cuenta. Peso y pasos se guardan al momento
 * (no hay nada que estimar); las comidas pasan antes por una tarjeta (`prepareMeals` → `applyMeals`). La dieta, que es la
 * plantilla, no se toca nunca: solo ese día.
 */
@Injectable()
export class CoachLogService {
  constructor(
    private readonly diets: DietsService,
    private readonly foods: FoodsService,
    private readonly mealLogs: MealLogsService,
    private readonly settings: SettingsService,
    private readonly steps: StepsService,
    private readonly weights: WeightsService,
    private readonly sessions: SessionsService,
  ) {}

  private async dayData(userId: string, day: string) {
    const middle = localDate(day, "12:00").getTime();
    const [from, to] = [new Date(middle - DAY_MS), new Date(middle + DAY_MS)];
    const [settings, logs, weights, steps] = await Promise.all([
      this.settings.get(userId),
      this.mealLogs.list(userId, from, to),
      this.weights.list(userId, from, to),
      this.steps.list(userId, from, to),
    ]);
    const dietId = dietIdOn(settings.dietSchedule, day);
    const diet = dietId ? await this.diets.get(userId, dietId).catch(() => null) : null;
    return {
      diet,
      logs: logsOfDay(logs, day),
      weights: logsOfDay(weights, day),
      steps: steps.find((s) => s.day === day) ?? null,
    };
  }

  /** Lo que hay apuntado un día, con los ids que hacen falta para cambiarlo. */
  async dayLog(userId: string, asked?: string) {
    const day = resolveDay(asked);
    const [{ diet, logs, weights, steps }, catalog] = await Promise.all([this.dayData(userId, day), this.foods.list(userId)]);
    const names = new Map(catalog.map((f) => [f.id, f.name]));
    const describe = (items: { foodId: string; grams: number }[]) =>
      items.map((i) => `${names.get(i.foodId) ?? "Alimento"} ${i.grams} g (foodId ${i.foodId})`);
    const now = localParts(new Date());
    return {
      day,
      now: `${now.day} ${now.time}`,
      dietMeals: (diet?.meals ?? []).map((meal) => {
        const own = logs.find((l) => l.dietMealId === meal.id);
        return {
          dietMealId: meal.id,
          name: meal.name,
          time: meal.time,
          foods: describe(meal.items),
          state: !own ? "como en la dieta (cuenta como comida)" : own.skipped ? "saltada ese día" : "cambiada ese día",
        };
      }),
      loggedMeals: logs
        .filter((l) => !l.skipped)
        .map((l) => ({
          mealLogId: l.id,
          name: l.name,
          time: localParts(new Date(l.date)).time,
          ...(l.dietMealId ? { dietMealId: l.dietMealId } : {}),
          foods: describe(l.items),
        })),
      weights: weights.map((w) => ({ weightId: w.id, kg: w.weightKg, time: localParts(new Date(w.date)).time })),
      steps: steps ? { steps: steps.steps, upTo: localParts(new Date(steps.date)).time } : null,
      ...(diet ? {} : { note: "Ese día no rige ninguna dieta: lo que cuente son comidas añadidas." }),
    };
  }

  async logWeight(userId: string, input: { weightKg: number; day?: string; time?: string; replaceId?: string }) {
    const day = resolveDay(input.day);
    const date = momentOf(day, input.time, "08:00");
    const [{ weights }, history] = await Promise.all([
      this.dayData(userId, day),
      this.weights.list(userId, new Date(date.getTime() - 90 * DAY_MS), date),
    ]);
    // La anterior a ESTA (si apunta un día pasado, la última de todas podría ser posterior).
    const previous = history.filter((w) => localParts(new Date(w.date)).day < day).pop();
    const same = weights.find((w) => w.weightKg === input.weightKg && w.id !== input.replaceId);
    if (input.replaceId) {
      if (!weights.some((w) => w.id === input.replaceId)) throw new LogError("Esa pesada no es de ese día. Mira getDayLog.");
      // Si la cifra buena ya estaba apuntada, basta con quitar la equivocada.
      if (same) await this.weights.remove(userId, input.replaceId);
      else await this.weights.update(userId, input.replaceId, { weightKg: input.weightKg });
    } else {
      // La misma cifra ese día ya está apuntada (por ejemplo, si lo repite): no se duplica.
      if (same) return { ok: true, already: true, day };
      await this.weights.create(userId, { date: date.toISOString(), weightKg: input.weightKg });
    }
    return {
      ok: true,
      saved: { day, kg: input.weightKg },
      ...(previous ? { previousWeighIn: { day: localParts(new Date(previous.date)).day, kg: previous.weightKg } } : {}),
    };
  }

  async fixSession(userId: string, input: { sessionId: string; minutes?: number; startTime?: string }) {
    if (input.minutes === undefined && !input.startTime) throw new LogError("Dime la duración o la hora de inicio nuevas.");
    const before = await this.sessions.get(userId, input.sessionId).catch(() => null);
    if (!before) throw new LogError("No encuentro ese entreno. Mira getRecentSessions.");
    const day = localParts(new Date(before.date)).day;
    await this.sessions.update(userId, input.sessionId, {
      ...(input.minutes !== undefined && { durationSeconds: input.minutes * 60 }),
      ...(input.startTime && { date: momentOf(day, input.startTime, input.startTime).toISOString() }),
    });
    return {
      ok: true,
      saved: { day, ...(input.minutes !== undefined && { minutes: input.minutes }), ...(input.startTime && { startTime: input.startTime }) },
      was: { minutes: before.durationSeconds === undefined ? null : Math.round(before.durationSeconds / 60), startTime: localParts(new Date(before.date)).time },
    };
  }

  async logSteps(userId: string, input: { steps: number; day?: string; time?: string }) {
    const day = resolveDay(input.day);
    const date = momentOf(day, input.time, "23:00").toISOString();
    const { steps } = await this.dayData(userId, day);
    if (steps) await this.steps.update(userId, steps.id, { date, steps: input.steps });
    else await this.steps.create(userId, { date, day, steps: input.steps });
    return { ok: true, saved: { day, steps: input.steps }, ...(steps ? { replaced: steps.steps } : {}) };
  }

  /** Comprueba los cambios contra lo que hay cada día y calcula las calorías: lo que enseñará la tarjeta. */
  async prepareMeals(userId: string, design: MealLogDesign): Promise<MealLogPayload> {
    const asked = design.changes.map((change) => ({ ...change, day: resolveDay(change.day) }));
    const days = [...new Set(asked.map((c) => c.day))];
    const [data, catalog] = await Promise.all([
      Promise.all(days.map(async (day) => [day, await this.dayData(userId, day)] as const)),
      this.foods.list(userId),
    ]);
    const byDay = new Map(data);
    const byId = new Map(catalog.map((f) => [f.id, f]));
    const used = new Set<string>();

    const changes = asked.map((change): MealLogChange => {
      const { day } = change;
      const { diet, logs } = byDay.get(day)!;
      const named = change.mealLogId ? logs.find((l) => l.id === change.mealLogId) : undefined;
      if (change.mealLogId && !named) throw new LogError("Ese mealLogId no es de ese día. Mira getDayLog.");
      if (named && change.dietMealId && named.dietMealId !== change.dietMealId) {
        throw new LogError("Ese mealLogId y ese dietMealId son de comidas distintas: usa solo uno.");
      }
      // Una comida de la dieta que ese día ya se movió o cambió: manda su versión de ese día (su hora).
      const log = named ?? (change.dietMealId ? logs.find((l) => l.dietMealId === change.dietMealId && !l.skipped) : undefined);
      const dietMealId = change.dietMealId ?? log?.dietMealId;
      const meal = dietMealId ? diet?.meals.find((m) => m.id === dietMealId) : undefined;
      if (change.dietMealId && !meal) throw new LogError("Ese dietMealId no es de la dieta de ese día. Mira getDayLog.");
      if (change.action === "add" && (change.dietMealId || change.mealLogId)) throw new LogError("Una comida añadida no lleva id.");
      if (change.action !== "add" && !dietMealId && !log) {
        throw new LogError("Indica qué comida cambias o saltas (dietMealId o mealLogId); si es de más, usa «add».");
      }
      const key = dietMealId || change.mealLogId ? `${day} ${dietMealId ?? change.mealLogId}` : undefined;
      if (key) {
        if (used.has(key)) throw new LogError("Has puesto la misma comida dos veces: júntalo en un solo cambio.");
        used.add(key);
      }

      const items = (change.action === "skip" ? [] : change.items).map((item) => {
        const food = byId.get(item.foodId);
        if (!food) throw new LogError("Hay un foodId que no existe. Búscalo con searchFoods y usa su foodId.");
        return { foodId: food.id, foodName: food.name, grams: item.grams, kcal: foodMacros(food, item.grams).kcal };
      });
      if (change.action !== "skip" && items.length === 0) throw new LogError("Faltan los alimentos de una comida.");
      const logTime = log ? localParts(new Date(log.date)).time : undefined;
      return {
        day,
        action: change.action,
        ...(dietMealId ? { dietMealId } : {}),
        ...(change.mealLogId ? { mealLogId: change.mealLogId } : {}),
        name: change.name,
        time: change.time ?? logTime ?? meal?.time ?? localParts(momentOf(day, undefined, "13:00")).time,
        items: items.map(({ foodId, foodName, grams }) => ({ foodId, foodName, grams })),
        kcal: Math.round(items.reduce((sum, i) => sum + i.kcal, 0)),
      };
    });
    // Ordenados por día y hora, que es como se leen en la tarjeta.
    return { changes: changes.sort((a, b) => a.day.localeCompare(b.day) || a.time.localeCompare(b.time)) };
  }

  /** Escribe en el calendario lo confirmado. Si mientras tanto algo cambió (o se borró), se adapta a lo que hay. */
  async applyMeals(userId: string, payload: MealLogPayload): Promise<void> {
    for (const day of mealLogDays(payload)) await this.applyDay(userId, day, payload.changes.filter((c) => c.day === day));
  }

  private async applyDay(userId: string, day: string, changes: MealLogChange[]): Promise<void> {
    const { logs } = await this.dayData(userId, day);
    for (const change of changes) {
      const sameDiet = change.dietMealId ? logs.filter((l) => l.dietMealId === change.dietMealId) : [];
      const existing: MealLog | undefined =
        change.action === "add"
          ? undefined
          : (logs.find((l) => l.id === change.mealLogId) ?? sameDiet.find((l) => !l.skipped) ?? sameDiet[0]);
      // La hora es la de la comida, aunque aún no haya llegado (una cena que ya se sabe que no se hará).
      const date = localDate(day, change.time).toISOString();
      const items = change.items.map(({ foodId, grams }) => ({ foodId, grams }));
      const link = change.dietMealId ? { dietMealId: change.dietMealId } : {};

      if (change.action === "skip") {
        if (existing?.dietMealId) await this.mealLogs.update(userId, existing.id, { skipped: true });
        else if (existing) await this.mealLogs.remove(userId, existing.id);
        else if (change.dietMealId) await this.mealLogs.create(userId, { date, name: change.name, items: [], ...link, skipped: true });
      } else if (change.action === "add" && logs.some((l) => !l.skipped && sameMeal(l, change.name, items))) {
        // Ya está apuntada tal cual (un reintento, o la misma comida en dos tarjetas): no se duplica.
        continue;
      } else if (existing && !existing.skipped) {
        await this.mealLogs.update(userId, existing.id, { date, name: change.name, items });
      } else {
        // Una que ese día estaba saltada vuelve a contar: se rehace el registro.
        await this.mealLogs.create(userId, { date, name: change.name, items, ...link });
        if (existing) await this.mealLogs.remove(userId, existing.id);
      }
    }
  }
}
