/** Cuántas claves se guardan antes de tirar las que ya no tienen nada dentro de la ventana. */
const SWEEP_AT = 1000;

/**
 * Tope de veces por persona en una ventana de tiempo. Vive en memoria: vale porque hay un solo servidor, y un
 * reinicio solo pone los contadores a cero.
 */
export class RateLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
  ) {}

  /** Apunta un intento si cabe. Los rechazados no cuentan: no alargan la espera. */
  take(key: string, now = Date.now()): boolean {
    const recent = (this.hits.get(key) ?? []).filter((t) => now - t < this.windowMs);
    const allowed = recent.length < this.max;
    if (allowed) recent.push(now);
    this.hits.set(key, recent);
    if (this.hits.size > SWEEP_AT) this.sweep(now);
    return allowed;
  }

  private sweep(now: number): void {
    for (const [key, times] of this.hits) {
      if (times.every((t) => now - t >= this.windowMs)) this.hits.delete(key);
    }
  }
}
