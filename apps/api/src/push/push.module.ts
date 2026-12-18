import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { SettingsDoc, SettingsSchema } from "../settings/settings.schema.js";
import { PushSubscriptionDoc, PushSubscriptionSchema } from "./push-subscription.schema.js";
import { PushController } from "./push.controller.js";
import { PushService } from "./push.service.js";

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: PushSubscriptionDoc.name, schema: PushSubscriptionSchema },
      { name: SettingsDoc.name, schema: SettingsSchema },
    ]),
  ],
  controllers: [PushController],
  providers: [PushService],
  exports: [PushService],
})
export class PushModule {}
