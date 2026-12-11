import { Body, Controller, Get, Param, Patch, Post, UseGuards } from "@nestjs/common";
import {
  type AiPlan,
  type CreatePromoCode,
  type PromoCode,
  createPromoCodeSchema,
  redeemPromoCodeSchema,
  updatePromoCodeSchema,
} from "@trainer/shared";
import { AdminGuard } from "../admin/admin.guard.js";
import { CurrentUser, type AuthUser } from "../auth/current-user.decorator.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { PromoService } from "./promo.service.js";

@Controller("me/plan")
export class PlanController {
  constructor(private readonly promos: PromoService) {}

  /** Canjear un código promocional (pasa a `legacy`). */
  @Post("redeem")
  async redeem(@CurrentUser() user: AuthUser, @Body(new ZodPipe(redeemPromoCodeSchema)) body: { code: string }): Promise<{ plan: AiPlan }> {
    return { plan: await this.promos.redeem(user, body.code) };
  }
}

@Controller("admin/promo-codes")
@UseGuards(AdminGuard)
export class AdminPromoController {
  constructor(private readonly promos: PromoService) {}

  @Get()
  list(): Promise<PromoCode[]> {
    return this.promos.list();
  }

  @Post()
  create(@Body(new ZodPipe(createPromoCodeSchema)) body: CreatePromoCode): Promise<PromoCode[]> {
    return this.promos.create(body);
  }

  @Patch(":id")
  setActive(@Param("id") id: string, @Body(new ZodPipe(updatePromoCodeSchema)) body: { active: boolean }): Promise<PromoCode[]> {
    return this.promos.setActive(id, body.active);
  }
}
