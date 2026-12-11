// Balance de energía de un día: lo que se gasta y lo que se come, repartido en tramos de 15 minutos.
// Lo calcula el código (nunca la IA) y alimenta las gráficas del calendario.
import type { Goal } from "./profile";

/** Minutos de cada tramo en que se reparte el día. */
export const ENERGY_SLOT_MINUTES = 15;
export const ENERGY_SLOTS = (24 * 60) / ENERGY_SLOT_MINUTES;
/** Equivalente metabólico de un entreno de pesas (orientativo: no medimos las calorías quemadas). */
export const WORKOUT_MET = 5;
/**
 * Gasto y consumo se dibujan como «lo que pasa en este rato» (kcal cada 30 min): una comida de 900 kcal, que se reparte en
 * 30 min, mide lo mismo que lo que sube el nivel acumulado, así que las dos curvas están a la misma escala (kcal → píxeles).
 */
export const RATE_WINDOW_MINUTES = 30;
export const RATE_PER_WINDOW = RATE_WINDOW_MINUTES / ENERGY_SLOT_MINUTES;
/** Una comida se reparte a lo largo de este rato, desde su hora (no es instantánea). */
export const MEAL_SPREAD_MINUTES = 30;

/**
 * Parte del nivel que se «olvida» en cada tramo: con 24 h de constante de tiempo. Así el nivel no crece sin límite en
 * una racha de superávit y, al encadenar varios días, lo que había hace una semana ya no pesa (no hace falta saber dónde empezó).
 */
export const LEVEL_LEAK_PER_SLOT = ENERGY_SLOT_MINUTES / (24 * 60);

const SLOT_MS = ENERGY_SLOT_MINUTES * 60_000;
const MEAL_SPREAD_MS = MEAL_SPREAD_MINUTES * 60_000;
const DAY_MS = 24 * 3_600_000;

/** Un entreno, con instantes en milisegundos. */
export interface EnergyWorkout {
  start: number;
  end: number;
}

/** Una comida (registrada o de la dieta que se da por comida), con su hora en milisegundos. */
export interface EnergyMeal {
  at: number;
  kcal: number;
  /** Lo que gasta el cuerpo en digerirla (kcal), de {@link thermicKcal}. Sin él, la comida no suma gasto por digestión. */
  digestion?: number;
}

/**
 * Efecto térmico de los alimentos: lo que se gasta al digerir y absorber lo comido. Es una fracción de las calorías de cada
 * macro (proteína ~25 %, hidratos ~7 %, grasa ~2 %; valores medios de la literatura), así que una dieta alta en proteína
 * gasta más. Lo calcula el código con los macros de la comida.
 */
export function thermicKcal(macros: { protein: number; carbs: number; fat: number }): number {
  return macros.protein * 4 * 0.25 + macros.carbs * 4 * 0.07 + macros.fat * 9 * 0.02;
}
/** La digestión de una comida se reparte a lo largo de este rato desde su hora. */
export const DIGESTION_SPREAD_MINUTES = 180;
const DIGESTION_SPREAD_MS = DIGESTION_SPREAD_MINUTES * 60_000;

/** La actividad diaria (moverte, digerir…) se reparte entre estas horas del día (7:00 a 23:00). */
export const ACTIVITY_FROM_HOUR = 7;
export const ACTIVITY_TO_HOUR = 23;

export interface DayEnergyInput {
  /** Inicio del día (00:00 en la hora del dispositivo), en milisegundos. */
  dayStart: number;
  /** Metabolismo basal diario (kcal); sin él no se conoce el gasto. */
  bmr: number | null;
  /** Último peso (kg); sin él no se puede estimar lo que gasta un entreno. */
  weightKg: number | null;
  workouts: EnergyWorkout[];
  meals: EnergyMeal[];
  /** Nivel con el que empieza el día (kcal): el que dejó el día anterior. Sin él, 0. */
  startLevel?: number;
  /**
   * Gasto diario extra (kcal) por moverte sin contar pasos ni entrenos (la digestión ya va aparte): sale de comparar el peso con las
   * calorías («Métricas > Peso»). Se reparte por igual entre las {@link ACTIVITY_FROM_HOUR}:00 y las {@link ACTIVITY_TO_HOUR}:00.
   */
  extraBurn?: number;
  /**
   * Pasos del día (acumulados desde las 00:00 hasta `at`) ya convertidos en kcal por encima del basal. Si hay, sustituyen al
   * `extraBurn` hasta `at` (se reparten entre las 7:00 y `at`); de `at` a las 23:00 el día aún no tiene datos y sigue la
   * actividad media (`extraBurn`) como previsión. Un día sin pasos usa solo `extraBurn`.
   */
  steps?: { at: number; kcal: number };
}

export interface DayEnergy {
  /** Si hay datos para conocer el gasto (el basal). Sin ellos solo hay consumo. */
  hasBurn: boolean;
  /** Gasto de cada tramo (kcal): basal más entrenos más actividad diaria. */
  burn: number[];
  /** La parte de `burn` que es actividad diaria (la estimada por el peso), para dibujarla aparte. */
  activity: number[];
  /** Lo comido en cada tramo (kcal). */
  intake: number[];
  /** Balance acumulado desde las 00:00 hasta el final de cada tramo (consumo − gasto, kcal). Solo cuenta este día. */
  balance: number[];
  /**
   * Nivel de energía al final de cada tramo (kcal): sigue de un día al siguiente (a medianoche no vuelve a 0),
   * cada comida lo sube, el gasto lo baja y tiende despacio a 0 ({@link LEVEL_LEAK_PER_SLOT}). Es lo que se dibuja.
   */
  level: number[];
  /** Nivel con el que empezó el día (lo heredado de los anteriores), el `startLevel` de la entrada. */
  startLevel: number;
  /** Lo más grande que se dibuja ese día (kcal): el mayor nivel o el mayor ritmo de gasto o consumo. Sirve para fijar la escala. */
  peak: number;
  totals: {
    basal: number;
    workouts: number;
    /** Actividad diaria (la que sale de comparar el peso con las calorías); 0 si no se ha aplicado. */
    activity: number;
    /** Lo que se gasta digiriendo lo comido ese día (ya incluido en `burn`). */
    digestion: number;
    burn: number;
    intake: number;
    balance: number;
  };
}

/** Calorías que gasta un entreno por encima del basal (que ya cuenta aparte): (MET − 1) × kg × horas. */
export function workoutExtraKcal(weightKg: number, minutes: number, met = WORKOUT_MET): number {
  return Math.max(0, (met - 1) * weightKg * (minutes / 60));
}

/**
 * Reparte `kcal` entre los tramos que cubre [start, end), en proporción al solape, y devuelve lo que
 * ha caído de verdad dentro del día (un entreno que cruza la medianoche reparte solo su parte).
 */
function spread(slots: number[], dayStart: number, start: number, end: number, kcal: number): number {
  if (!(kcal > 0) || !Number.isFinite(start) || !Number.isFinite(end)) return 0;
  const lastSlot = slots.length - 1;
  if (end <= start) {
    const index = Math.min(Math.max(Math.floor((start - dayStart) / SLOT_MS), 0), lastSlot);
    slots[index] += kcal;
    return kcal;
  }
  const total = end - start;
  const first = Math.max(0, Math.floor((start - dayStart) / SLOT_MS));
  const last = Math.min(lastSlot, Math.floor((end - 1 - dayStart) / SLOT_MS));
  let placed = 0;
  for (let i = first; i <= last; i++) {
    const from = Math.max(start, dayStart + i * SLOT_MS);
    const to = Math.min(end, dayStart + (i + 1) * SLOT_MS);
    if (to > from) {
      const part = (kcal * (to - from)) / total;
      slots[i] += part;
      placed += part;
    }
  }
  return placed;
}

/**
 * Gasto, consumo y balance acumulado de un día. El gasto es el basal repartido por igual más lo que
 * suman los entrenos; el consumo, cada comida repartida en {@link MEAL_SPREAD_MINUTES}. Un entreno
 * o una comida fuera del día no cuenta. El día se trata como 24 h fijas (96 tramos): el día del cambio
 * de hora, lo de después de las 23:00 locales queda ±1 h desplazado (igual que las tarjetas del calendario).
 */
export function dayEnergy({ dayStart, bmr, weightKg, workouts, meals, startLevel = 0, extraBurn = 0, steps }: DayEnergyInput): DayEnergy {
  const hasBurn = bmr !== null && bmr > 0;
  const basalPerSlot = hasBurn ? bmr / ENERGY_SLOTS : 0;
  const burn = Array.from({ length: ENERGY_SLOTS }, () => basalPerSlot);
  const intake = Array.from({ length: ENERGY_SLOTS }, () => 0);

  // La actividad diaria, por igual entre las 7:00 y las 23:00; si el día tiene pasos, hasta su hora cuentan ellos.
  const activity = Array.from({ length: ENERGY_SLOTS }, () => 0);
  if (hasBurn) {
    const first = (ACTIVITY_FROM_HOUR * 60) / ENERGY_SLOT_MINUTES;
    const last = (ACTIVITY_TO_HOUR * 60) / ENERGY_SLOT_MINUTES;
    // Primer tramo que ya no cubren los pasos: todo el día sin pasos, o el que sigue a su hora.
    let from = first;
    if (steps && steps.kcal > 0 && Number.isFinite(steps.at)) {
      const at = Math.min(Math.max(steps.at, dayStart), dayStart + DAY_MS);
      // Antes de las 7:00 no hay tramos de actividad: los pasos van desde las 00:00 hasta su hora.
      const sevenAm = dayStart + ACTIVITY_FROM_HOUR * 3_600_000;
      spread(activity, dayStart, at > sevenAm ? sevenAm : dayStart, at, steps.kcal);
      from = Math.min(last, Math.max(first, Math.ceil((at - dayStart) / SLOT_MS)));
    }
    if (extraBurn > 0) for (let i = from; i < last; i++) activity[i] += extraBurn / (last - first);
    for (let i = 0; i < ENERGY_SLOTS; i++) burn[i] += activity[i];
  }

  let workoutsKcal = 0;
  if (hasBurn && weightKg !== null && weightKg > 0) {
    for (const workout of workouts) {
      const extra = workoutExtraKcal(weightKg, (workout.end - workout.start) / 60_000);
      workoutsKcal += spread(burn, dayStart, workout.start, workout.end, extra);
    }
  }
  let digestionKcal = 0;
  for (const meal of meals) {
    // La ventana de la comida se ajusta para caber en el día: así lo comido a última hora no se pierde.
    const start = Math.min(Math.max(meal.at, dayStart), dayStart + DAY_MS - MEAL_SPREAD_MS);
    spread(intake, dayStart, start, start + MEAL_SPREAD_MS, meal.kcal);
    // La digestión, igual: si no hay basal no se conoce el gasto y tampoco se cuenta (solo hay consumo).
    if (hasBurn && meal.digestion && meal.digestion > 0) {
      const from = Math.min(Math.max(meal.at, dayStart), dayStart + DAY_MS - DIGESTION_SPREAD_MS);
      digestionKcal += spread(burn, dayStart, from, from + DIGESTION_SPREAD_MS, meal.digestion);
    }
  }

  let running = 0;
  const balance = intake.map((eaten, i) => (running += eaten - burn[i]));

  let carried = startLevel;
  const level = intake.map((eaten, i) => (carried = carried * (1 - LEVEL_LEAK_PER_SLOT) + eaten - burn[i]));

  const peak = Math.max(
    0,
    ...level.map(Math.abs),
    ...intake.map((v) => v * RATE_PER_WINDOW),
    ...burn.map((v) => v * RATE_PER_WINDOW),
  );

  const sum = (list: number[]) => list.reduce((total, value) => total + value, 0);
  return {
    hasBurn,
    burn,
    activity,
    intake,
    balance,
    level,
    startLevel,
    peak,
    totals: {
      basal: Math.round(basalPerSlot * ENERGY_SLOTS),
      workouts: Math.round(workoutsKcal),
      activity: Math.round(sum(activity)),
      digestion: Math.round(digestionKcal),
      burn: Math.round(sum(burn)),
      intake: Math.round(sum(intake)),
      balance: Math.round(running),
    },
  };
}

/** Cómo va el día respecto a lo que se gasta: en déficit, en mantenimiento o en superávit. */
export type BalanceZone = "deficit" | "maintenance" | "surplus";

/** Mínimo de la banda de mantenimiento (kcal): por debajo de esto no se habla de déficit ni de superávit. */
export const MAINTENANCE_MIN_BAND = 100;
/** Fracción del gasto del día que se tolera como mantenimiento (±5 %). */
export const MAINTENANCE_BAND_FRACTION = 0.05;

/** Media anchura (kcal) de la banda de mantenimiento: ±5 % del gasto del día, y nunca menos de 100. */
export function maintenanceBand(burn: number): number {
  return Math.max(MAINTENANCE_MIN_BAND, Math.round(burn * MAINTENANCE_BAND_FRACTION));
}

/** En qué zona está un balance (consumo − gasto) dado el gasto del día. */
export function balanceZone(balance: number, burn: number): BalanceZone {
  const band = maintenanceBand(burn);
  return balance < -band ? "deficit" : balance > band ? "surplus" : "maintenance";
}

/** Calorías de superávit o déficit que equivalen a 1 kg de peso (la misma equivalencia que «Mi peso»). */
const KCAL_PER_KG_OF_WEIGHT = 7700;

/** Ritmo de peso (kg por semana) si todos los días fueran como este: balance diario × 7 ÷ 7700. Orientativo. */
export function weeklyPaceKg(dailyBalance: number): number {
  return (dailyBalance * 7) / KCAL_PER_KG_OF_WEIGHT;
}

/** Cómo es un ritmo de peso respecto al objetivo: mantenimiento, normal o demasiado rápido, hacia un lado o hacia el otro. */
export type PaceLevel = "maintenance" | "deficit" | "deficit_high" | "surplus" | "surplus_high";

/** Por debajo de este ritmo (kg por semana, en valor absoluto) se habla de mantenimiento. */
export const PACE_MAINTENANCE_KG = 0.1;

/**
 * Ritmo que se busca según el objetivo (kg por semana) y hasta dónde se considera normal en cada sentido: más allá, la barra
 * avisa («demasiado rápido»). Orientativos, no consejo médico.
 */
export const PACE_BY_GOAL: Record<Goal, { target: number; maxGain: number; maxLoss: number }> = {
  ganar_musculo: { target: 0.5, maxGain: 0.7, maxLoss: 0.3 },
  mantener: { target: 0, maxGain: 0.3, maxLoss: 0.3 },
  perder_grasa: { target: -0.5, maxGain: 0.2, maxLoss: 0.9 },
};

export function paceLevel(kgPerWeek: number, goal: Goal): PaceLevel {
  const limits = PACE_BY_GOAL[goal];
  if (Math.abs(kgPerWeek) < PACE_MAINTENANCE_KG) return "maintenance";
  if (kgPerWeek > 0) return kgPerWeek > limits.maxGain ? "surplus_high" : "surplus";
  return -kgPerWeek > limits.maxLoss ? "deficit_high" : "deficit";
}
