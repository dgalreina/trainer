import { Injectable } from "@nestjs/common";
import type { AiTier } from "@trainer/shared";
import { DESIGN_MODEL, modelsFor } from "./anthropic.js";

/**
 * El tramo de uso del mensaje que se está contestando, para que los traductores de entrenos y dietas (que se llaman desde
 * una herramienta, sin ver el uso) sepan con qué modelo hacerlo. Solo hay un mensaje en marcha por usuario.
 */
@Injectable()
export class CoachModelPolicy {
  private readonly tiers = new Map<string, AiTier>();

  set(userId: string, tier: AiTier): void {
    this.tiers.set(userId, tier);
  }

  /** El modelo que diseña y traduce entrenamientos y dietas ahora mismo (Sonnet si no hay dato). */
  designModel(userId: string): string {
    const tier = this.tiers.get(userId);
    return tier ? modelsFor(tier).design : DESIGN_MODEL;
  }
}
