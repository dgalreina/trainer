import { Body, Controller, Delete, Get, HttpCode, Param, Post, Query, UseGuards } from "@nestjs/common";
import {
  type BroadcastMessage,
  type FriendMessage,
  type FriendReceipts,
  type FriendsOverview,
  type OpenedOnce,
  type ReportMessage,
  reportMessageSchema,
  type SendFriendImage,
  type SendFriendMessage,
  broadcastMessageSchema,
  sendFriendImageSchema,
  sendFriendMessageSchema,
} from "@trainer/shared";
import { AdminGuard } from "../admin/admin.guard.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { parseQueryDate } from "../common/query-date.js";
import { FriendReportsService } from "./friend-reports.service.js";
import { FriendsService, OFFICIAL_ID } from "./friends.service.js";

/**
 * El chat de la cuenta oficial («Élite Trainer Admin»), que maneja el administrador. Las mismas rutas que `/friends`
 * pero actuando como esa cuenta, y SOLO las del chat: no da acceso a nada más de nadie (ni compartidos, ni rankings, ni
 * fotos de perfil).
 */
@Controller("admin/inbox")
@UseGuards(AdminGuard)
export class AdminInboxController {
  constructor(
    private readonly friends: FriendsService,
    private readonly reports: FriendReportsService,
  ) {}

  /** Guardar como prueba un mensaje que han mandado a la cuenta oficial (queda en Admin > Reportes). */
  @Post(":id/messages/:messageId/report")
  @HttpCode(204)
  async report(@Param("id") id: string, @Param("messageId") messageId: string, @Body(new ZodPipe(reportMessageSchema)) body: ReportMessage): Promise<void> {
    await this.reports.report(OFFICIAL_ID, id, messageId, body.reason);
  }

  @Get()
  overview(): Promise<FriendsOverview> {
    return this.friends.officialInbox();
  }

  /** El mismo texto a todos, cada uno en su conversación. */
  @Post("broadcast")
  @HttpCode(200)
  broadcast(@Body(new ZodPipe(broadcastMessageSchema)) body: BroadcastMessage): Promise<{ sent: number }> {
    return this.friends.broadcast(body.text, body.clientId);
  }

  @Get(":id/receipts")
  receipts(@Param("id") id: string): Promise<FriendReceipts> {
    return this.friends.receipts(OFFICIAL_ID, id);
  }

  @Get(":id/messages")
  messages(@Param("id") id: string, @Query("after") after?: string): Promise<FriendMessage[]> {
    return this.friends.messages(OFFICIAL_ID, id, parseQueryDate(after, "after"));
  }

  @Post(":id/messages")
  send(@Param("id") id: string, @Body(new ZodPipe(sendFriendMessageSchema)) body: SendFriendMessage): Promise<FriendMessage> {
    return this.friends.send(OFFICIAL_ID, id, body.text, body.clientId, body.replyTo);
  }

  @Post(":id/images")
  sendImage(@Param("id") id: string, @Body(new ZodPipe(sendFriendImageSchema)) body: SendFriendImage): Promise<FriendMessage> {
    return this.friends.sendImage(OFFICIAL_ID, id, body.image, body.clientId, body.caption, body.replyTo, body.viewOnce);
  }

  @Post(":id/messages/:messageId/open")
  @HttpCode(200)
  open(@Param("id") id: string, @Param("messageId") messageId: string): Promise<OpenedOnce> {
    return this.friends.openOnce(OFFICIAL_ID, id, messageId);
  }

  @Delete(":id/messages/:messageId")
  @HttpCode(204)
  async hideMessage(@Param("id") id: string, @Param("messageId") messageId: string): Promise<void> {
    await this.friends.hideMessage(OFFICIAL_ID, id, messageId);
  }

  @Post(":id/messages/:messageId/restore")
  @HttpCode(204)
  async restoreMessage(@Param("id") id: string, @Param("messageId") messageId: string): Promise<void> {
    await this.friends.hideMessage(OFFICIAL_ID, id, messageId, true);
  }
}
