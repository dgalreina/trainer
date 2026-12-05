import type { MealLog } from "@trainer/shared";
import { localDate, localParts } from "../local-time.js";

/** Hasta cuántos días atrás se puede apuntar hablando. */
export const MAX_DAYS_BACK = 14;

/** Un fallo al apuntar: el texto es para Claude, que se lo explica al usuario. */
export class LogError extends Error {}

/** El día pedido (o hoy), que no puede ser futuro ni demasiado antiguo. */
export function resolveDay(day: string | undefined, now = new Date()): string {
  const today = localParts(now).day;
  if (!day) return today;
  const back = Math.round((Date.parse(today) - Date.parse(day)) / 86_400_000);
  if (Number.isNaN(back) || back < 0) throw new LogError("No se puede apuntar un día que aún no ha llegado.");
  if (back > MAX_DAYS_BACK) throw new LogError(`Solo se puede apuntar hasta ${MAX_DAYS_BACK} días atrás.`);
  return day;
}

/** El instante de algo apuntado: la hora que diga; si no, ahora (hoy) o `fallback`. Nunca en el futuro. */
export function momentOf(day: string, time: string | undefined, fallback: string, now = new Date()): Date {
  const today = localParts(now);
  const at = localDate(day, time ?? (day === today.day ? today.time : fallback));
  return at > now ? now : at;
}

/** Los registros de ese día local. */
export function logsOfDay<T extends Pick<MealLog, "date">>(logs: T[], day: string): T[] {
  return logs.filter((log) => localParts(new Date(log.date)).day === day);
}
