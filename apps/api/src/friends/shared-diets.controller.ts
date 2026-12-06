import { Body, Controller, Get, Param, Post } from "@nestjs/common";
import { type Diet, type SaveSharedTraining, type SharedDietSummary, type SharedDietView, saveSharedTrainingSchema } from "@trainer/shared";
import { CurrentUser, type AuthUser } from "../auth/current-user.decorator.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { SharedDietsService } from "./shared-diets.service.js";

/** Las dietas que comparten mis amigos. */
@Controller("shared-diets")
export class SharedDietsController {
  constructor(private readonly shared: SharedDietsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<SharedDietSummary[]> {
    return this.shared.list(user.userId);
  }

  @Get(":id")
  view(@CurrentUser() user: AuthUser, @Param("id") id: string): Promise<SharedDietView> {
    return this.shared.view(user.userId, id);
  }

  /** Guardar una copia como dieta propia. */
  @Post(":id/save")
  save(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body(new ZodPipe(saveSharedTrainingSchema)) body: SaveSharedTraining,
  ): Promise<Diet> {
    return this.shared.save(user.userId, id, body);
  }
}
