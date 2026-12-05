/** La app es para España por ahora: los días y las horas se cuentan en hora de Madrid, no en la del servidor (UTC). */
const TIME_ZONE = "Europe/Madrid";
const localFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Día "AAAA-MM-DD" y hora "HH:MM" locales de un instante. */
export function localParts(date: Date): { day: string; time: string } {
  const p = Object.fromEntries(localFormat.formatToParts(date).map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` };
}

/** Al revés: el instante de un día y una hora locales. */
export function localDate(day: string, time: string): Date {
  const wanted = Date.parse(`${day}T${time}:00Z`);
  // Cuánto va Madrid por delante en ese momento (1 o 2 horas), mirando cómo se ve ese instante allí.
  const seen = localParts(new Date(wanted));
  const offset = Date.parse(`${seen.day}T${seen.time}:00Z`) - wanted;
  return new Date(wanted - offset);
}
