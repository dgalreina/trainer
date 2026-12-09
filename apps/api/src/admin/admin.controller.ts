import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query, UseGuards } from "@nestjs/common";
import {
  type AdminOverview,
  type AdminPlanUpdate,
  type AdminSuspend,
  type AdminReport,
  type AppSuggestion,
  type PendingPhoto,
  type PhotoDecision,
  type ReportStatusUpdate,
  type SuggestionStatusUpdate,
  adminMonthSchema,
  adminPlanSchema,
  adminSuspendSchema,
  photoDecisionSchema,
  reportStatusSchema,
  suggestionStatusSchema,
} from "@trainer/shared";
import { ZodPipe } from "../common/zod.pipe.js";
import { AdminGuard } from "./admin.guard.js";
import { FriendReportsService } from "../friends/friend-reports.service.js";
import { PhotosService } from "../photos/photos.service.js";
import { AdminService } from "./admin.service.js";

@Controller("admin")
@UseGuards(AdminGuard)
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly photos: PhotosService,
    private readonly reports: FriendReportsService,
  ) {}

  /** Los usuarios con su gasto de IA de un mes (`?month=AAAA-MM`; sin él, el actual) y el total de cada mes. */
  @Get("users")
  users(@Query("month", new ZodPipe(adminMonthSchema.optional())) month?: string): Promise<AdminOverview> {
    return this.admin.overview(month);
  }

  /** Lo que la IA quiso hacer y la app no pudo representar (`?resolved=1` para las ya resueltas). */
  @Get("suggestions")
  suggestions(@Query("resolved") resolved?: string): Promise<AppSuggestion[]> {
    return this.admin.suggestions(resolved === "1");
  }

  @Patch("suggestions/:id")
  @HttpCode(204)
  async setSuggestionStatus(
    @Param("id") id: string,
    @Body(new ZodPipe(suggestionStatusSchema)) body: SuggestionStatusUpdate,
  ): Promise<void> {
    await this.admin.setSuggestionStatus(id, body.status);
  }

  /** Mensajes denunciados (`?resolved=1` para los ya revisados). */
  @Get("reports")
  reportsList(@Query("resolved") resolved?: string): Promise<AdminReport[]> {
    return this.reports.list(resolved === "1");
  }

  @Patch("reports/:id")
  @HttpCode(204)
  async setReportStatus(@Param("id") id: string, @Body(new ZodPipe(reportStatusSchema)) body: ReportStatusUpdate): Promise<void> {
    await this.reports.setStatus(id, body.status);
  }

  /** Fotos de perfil esperando validación (solo el nombre de usuario y la foto). */
  @Get("photos")
  pendingPhotos(): Promise<PendingPhoto[]> {
    return this.photos.pending();
  }

  @Post("photos/:id/approve")
  @HttpCode(204)
  async approvePhoto(@Param("id") id: string, @Body(new ZodPipe(photoDecisionSchema)) body: PhotoDecision): Promise<void> {
    await this.photos.approve(id, body.key);
  }

  @Post("photos/:id/reject")
  @HttpCode(204)
  async rejectPhoto(@Param("id") id: string, @Body(new ZodPipe(photoDecisionSchema)) body: PhotoDecision): Promise<void> {
    await this.photos.reject(id, body.key);
  }

  /** Suspende una cuenta: no puede entrar ni usar nada hasta que se levante. No borra nada. */
  @Post("users/:userId/suspend")
  @HttpCode(204)
  async suspend(@Param("userId") userId: string, @Body(new ZodPipe(adminSuspendSchema)) body: AdminSuspend): Promise<void> {
    await this.admin.suspend(userId, body.reason);
  }

  @Delete("users/:userId/suspend")
  @HttpCode(204)
  async unsuspend(@Param("userId") userId: string): Promise<void> {
    await this.admin.unsuspend(userId);
  }

  /** Cambia el plan de IA de un usuario. */
  @Patch("users/:userId/plan")
  @HttpCode(204)
  async setPlan(
    @Param("userId") userId: string,
    @Body(new ZodPipe(adminPlanSchema)) body: AdminPlanUpdate,
  ): Promise<void> {
    await this.admin.setPlan(userId, body.plan);
  }
}
