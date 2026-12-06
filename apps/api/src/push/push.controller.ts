import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { type PushSubscriptionDto, type PushUnsubscribe, pushSubscriptionSchema, pushUnsubscribeSchema } from "@trainer/shared";
import { CurrentUser, type AuthUser } from "../auth/current-user.decorator.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { PushService } from "./push.service.js";

@Controller("push")
export class PushController {
  constructor(private readonly push: PushService) {}

  @Post("subscribe")
  @HttpCode(204)
  async subscribe(@CurrentUser() user: AuthUser, @Body(new ZodPipe(pushSubscriptionSchema)) body: PushSubscriptionDto): Promise<void> {
    await this.push.subscribe(user.userId, body);
  }

  @Post("unsubscribe")
  @HttpCode(204)
  async unsubscribe(@CurrentUser() user: AuthUser, @Body(new ZodPipe(pushUnsubscribeSchema)) body: PushUnsubscribe): Promise<void> {
    await this.push.unsubscribe(user.userId, body.endpoint);
  }
}
