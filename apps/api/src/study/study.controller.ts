import { Body, Controller, Delete, Get, Param, Patch, Post } from "@nestjs/common";
import { type StudyOverview, type UpdateStudyPhoto, type UploadStudyPhoto, updateStudyPhotoSchema, uploadStudyPhotoSchema } from "@trainer/shared";
import { CurrentUser, type AuthUser } from "../auth/current-user.decorator.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { StudyService } from "./study.service.js";

/** Mis fotos del «Estudio». Solo las mías: el `userId` sale siempre del token. */
@Controller("me/study")
export class StudyController {
  constructor(private readonly study: StudyService) {}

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

  @Delete()
  removeAll(@CurrentUser() user: AuthUser): Promise<StudyOverview> {
    return this.study.removeAll(user.userId);
  }
}
