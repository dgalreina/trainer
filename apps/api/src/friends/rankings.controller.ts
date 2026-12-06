import { Body, Controller, Get, HttpCode, Put, Query } from "@nestjs/common";
import { type RankingsView, type SetRankings, rankingsQuerySchema, setRankingsSchema } from "@trainer/shared";
import { CurrentUser, type AuthUser } from "../auth/current-user.decorator.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { RankingsService } from "./rankings.service.js";

/** Rankings entre amigos (opt-in). */
@Controller("rankings")
export class RankingsController {
  constructor(private readonly rankings: RankingsService) {}

  @Get()
  view(@CurrentUser() user: AuthUser, @Query(new ZodPipe(rankingsQuerySchema)) query: { period?: "all" | "90d" }): Promise<RankingsView> {
    return this.rankings.view(user.userId, query.period);
  }

  /** Activar o quitar «aparecer en los rankings». Hace falta nombre de usuario (si no, no hay a quién enseñar). */
  @Put("enabled")
  @HttpCode(200)
  async enable(@CurrentUser() user: AuthUser, @Body(new ZodPipe(setRankingsSchema)) body: SetRankings): Promise<RankingsView> {
    await this.rankings.setEnabled(user.userId, body.enabled);
    return this.rankings.view(user.userId);
  }
}
