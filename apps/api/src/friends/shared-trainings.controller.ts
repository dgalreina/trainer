import { Body, Controller, Get, HttpCode, Param, Post } from "@nestjs/common";
import { type SaveSharedTraining, type SharedTrainingSummary, type SharedTrainingView, type Training, saveSharedTrainingSchema } from "@trainer/shared";
import { CurrentUser, type AuthUser } from "../auth/current-user.decorator.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { SharedTrainingsService } from "./shared-trainings.service.js";

/** Los entrenamientos que comparten mis amigos. */
@Controller("shared-trainings")
export class SharedTrainingsController {
  constructor(private readonly shared: SharedTrainingsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser): Promise<SharedTrainingSummary[]> {
    return this.shared.list(user.userId);
  }

  /** Se ha abierto la pestaña: lo que había deja de ser novedad. */
  @Post("seen")
  @HttpCode(204)
  async seen(@CurrentUser() user: AuthUser): Promise<void> {
    await this.shared.markSeen(user.userId);
  }

  @Get(":id")
  view(@CurrentUser() user: AuthUser, @Param("id") id: string): Promise<SharedTrainingView> {
    return this.shared.view(user.userId, id);
  }

  /** Guardar una copia como entrenamiento propio, sin pesos. */
  @Post(":id/save")
  save(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body(new ZodPipe(saveSharedTrainingSchema)) body: SaveSharedTraining,
  ): Promise<Training> {
    return this.shared.save(user.userId, id, body);
  }
}
