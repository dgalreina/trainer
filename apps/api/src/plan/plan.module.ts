import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { AdminGuard } from "../admin/admin.guard.js";
import { SettingsModule } from "../settings/settings.module.js";
import { AdminPromoController, PlanController } from "./plan.controller.js";
import { PromoCodeDoc, PromoCodeSchema, PromoRedemptionDoc, PromoRedemptionSchema } from "./promo.schema.js";
import { PromoService } from "./promo.service.js";

@Module({
  imports: [
    SettingsModule,
    MongooseModule.forFeature([
      { name: PromoCodeDoc.name, schema: PromoCodeSchema },
      { name: PromoRedemptionDoc.name, schema: PromoRedemptionSchema },
    ]),
  ],
  controllers: [PlanController, AdminPromoController],
  providers: [PromoService, AdminGuard],
})
export class PlanModule {}
