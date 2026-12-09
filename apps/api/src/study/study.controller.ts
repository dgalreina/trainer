import { BadRequestException, Body, Controller, Delete, Get, Param, Patch, Post, Query } from "@nestjs/common";
import {
  type CompareStudy,
  compareStudySchema,
  type StudyComparison,
  type StudyOverview, type UpdateStudyPhoto, type UploadStudyPhoto, updateStudyPhotoSchema, uploadStudyPhotoSchema,
} from "@trainer/shared";
import { CurrentUser, type AuthUser } from "../auth/current-user.decorator.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { StudyComparisonService } from "./study-comparison.service.js";
import { StudyService } from "./study.service.js";

/** Mis fotos del «Estudio». Solo las mías: el `userId` sale siempre del token. */
@Controller("me/study")
export class StudyController {
  constructor(
    private readonly study: StudyService,
    private readonly comparisons: StudyComparisonService,
  ) {}

  @Get()
  overview(@CurrentUser() user: AuthUser): Promise<StudyOverview> {
    return this.study.overview(user.userId);
  }

  @Post("consent")
  consent(@CurrentUser() user: AuthUser): Promise<StudyOverview> {
    return this.study.consent(user.userId);
  }

  @Post("photos")
  upload(@CurrentUser() user: AuthUser, @Body(new ZodPipe(uploadStudyPhotoSchema)) body: UploadStudyPhoto): Promise<StudyOverview> {
    return this.study.upload(user.userId, body);
  }

  @Patch("photos/:id")
  update(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body(new ZodPipe(updateStudyPhotoSchema)) body: UpdateStudyPhoto,
  ): Promise<StudyOverview> {
    return this.study.update(user.userId, id, body);
  }

  @Delete("photos/:id")
  remove(@CurrentUser() user: AuthUser, @Param("id") id: string): Promise<StudyOverview> {
    return this.study.remove(user.userId, id);
  }

  /** El análisis guardado de una pareja de fotos (o ninguno). Va dentro de un objeto: Nest no devuelve `null` como JSON. */
  @Get("comparisons")
  async comparison(
    @CurrentUser() user: AuthUser,
    @Query("before") before: unknown,
    @Query("after") after: unknown,
  ): Promise<{ comparison: StudyComparison | null }> {
    // `?before[$ne]=x` llega como objeto: solo se admiten textos.
    if (typeof before !== "string" || typeof after !== "string") throw new BadRequestException("Faltan las fotos");
    return { comparison: await this.comparisons.get(user.userId, before, after) };
  }

  @Post("comparisons")
  compare(@CurrentUser() user: AuthUser, @Body(new ZodPipe(compareStudySchema)) body: CompareStudy): Promise<StudyComparison> {
    return this.comparisons.start(user, body);
  }

  @Delete()
  removeAll(@CurrentUser() user: AuthUser): Promise<StudyOverview> {
    return this.study.removeAll(user.userId);
  }
}
