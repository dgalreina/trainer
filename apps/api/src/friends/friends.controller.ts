import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from "@nestjs/common";
import {
  type FriendMessage,
  type FriendSearchResult,
  type FriendReceipts,
  type FriendTarget,
  type OpenedOnce,
  type SendFriendImage,
  type SetPushContent,
  type SetMuted,
  setMutedSchema,
  type SetReceipts,
  type ReportMessage,
  type FriendsOverview,
  type NearbyOverview,
  type SetLocation,
  type SendFriendMessage,
  type SetUsername,
  friendTargetSchema,
  sendFriendImageSchema,
  setPushContentSchema,
  setReceiptsSchema,
  reportMessageSchema,
  setLocationSchema,
  sendFriendMessageSchema,
  setUsernameSchema,
} from "@trainer/shared";
import { CurrentUser, type AuthUser } from "../auth/current-user.decorator.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { parseQueryDate } from "../common/query-date.js";
import { FriendReportsService } from "./friend-reports.service.js";
import { FriendsService } from "./friends.service.js";
import { NearbyService } from "./nearby.service.js";

@Controller("friends")
export class FriendsController {
  constructor(
    private readonly friends: FriendsService,
    private readonly nearby: NearbyService,
    private readonly reports: FriendReportsService,
  ) {}

  @Get()
  async overview(@CurrentUser() user: AuthUser): Promise<FriendsOverview> {
    // Todos (menos el propio administrador) tienen la conversación del equipo.
    if (!user.isAdmin) await this.friends.ensureOfficial(user.userId);
    return this.friends.overview(user.userId);
  }

  @Put("username")
  async setUsername(@CurrentUser() user: AuthUser, @Body(new ZodPipe(setUsernameSchema)) body: SetUsername): Promise<FriendsOverview> {
    await this.friends.setUsername(user.userId, body.username);
    return this.overview(user);
  }

  @Get("search")
  search(@CurrentUser() user: AuthUser, @Query("q") q?: string): Promise<FriendSearchResult[]> {
    return this.friends.search(user.userId, typeof q === "string" ? q : "");
  }

  /** Personas cerca (solo si has activado tu ubicación). */
  @Get("nearby")
  nearbyPeople(@CurrentUser() user: AuthUser): Promise<NearbyOverview> {
    return this.nearby.overview(user.userId);
  }

  /** Activa «Personas cerca» o actualiza dónde estás (se redondea antes de guardarse). */
  @Put("nearby/location")
  setLocation(@CurrentUser() user: AuthUser, @Body(new ZodPipe(setLocationSchema)) body: SetLocation): Promise<NearbyOverview> {
    return this.nearby.setLocation(user.userId, body);
  }

  @Delete("nearby/location")
  clearLocation(@CurrentUser() user: AuthUser): Promise<NearbyOverview> {
    return this.nearby.clear(user.userId);
  }

  @Post("requests")
  @HttpCode(200)
  request(@CurrentUser() user: AuthUser, @Body(new ZodPipe(friendTargetSchema)) body: FriendTarget): Promise<FriendsOverview> {
    return this.friends.request(user.userId, body.id);
  }

  /** Qué dicen los avisos de mensajes nuevos: con texto, solo quién o nada. */
  @Put("push-content")
  setPushContent(@CurrentUser() user: AuthUser, @Body(new ZodPipe(setPushContentSchema)) body: SetPushContent): Promise<FriendsOverview> {
    return this.friends.setPushContent(user.userId, body.mode);
  }

  /** Activar o apagar las confirmaciones de lectura (los dos ticks de color). */
  @Put("receipts")
  setReceipts(@CurrentUser() user: AuthUser, @Body(new ZodPipe(setReceiptsSchema)) body: SetReceipts): Promise<FriendsOverview> {
    return this.friends.setReceipts(user.userId, body.enabled);
  }

  /** Los ticks de mis mensajes con un amigo. */
  @Get(":id/receipts")
  receipts(@CurrentUser() user: AuthUser, @Param("id") id: string): Promise<FriendReceipts> {
    return this.friends.receipts(user.userId, id);
  }

  /** El chat con un amigo (`after`: solo lo nuevo). Pedirlo lo marca como leído. */
  @Get(":id/messages")
  messages(@CurrentUser() user: AuthUser, @Param("id") id: string, @Query("after") after?: string): Promise<FriendMessage[]> {
    return this.friends.messages(user.userId, id, parseQueryDate(after, "after"));
  }

  /** Mandar una foto (con un pie opcional) a un amigo. */
  @Post(":id/images")
  sendImage(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body(new ZodPipe(sendFriendImageSchema)) body: SendFriendImage): Promise<FriendMessage> {
    return this.friends.sendImage(user.userId, id, body.image, body.clientId, body.caption, body.replyTo, body.viewOnce);
  }

  /** Abrir una foto de un solo vistazo (solo quien la recibió, una vez). */
  @Post(":id/messages/:messageId/open")
  @HttpCode(200)
  open(@CurrentUser() user: AuthUser, @Param("id") id: string, @Param("messageId") messageId: string): Promise<OpenedOnce> {
    return this.friends.openOnce(user.userId, id, messageId);
  }

  @Post(":id/messages")
  send(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body(new ZodPipe(sendFriendMessageSchema)) body: SendFriendMessage,
  ): Promise<FriendMessage> {
    return this.friends.send(user.userId, id, body.text, body.clientId, body.replyTo);
  }

  /** «Eliminar para mí»: solo deja de verlo quien lo elimina. */
  @Delete(":id/messages/:messageId")
  @HttpCode(204)
  async hideMessage(@CurrentUser() user: AuthUser, @Param("id") id: string, @Param("messageId") messageId: string): Promise<void> {
    await this.friends.hideMessage(user.userId, id, messageId);
  }

  /** Deshace el «eliminar para mí». */
  @Post(":id/messages/:messageId/restore")
  @HttpCode(204)
  async restoreMessage(@CurrentUser() user: AuthUser, @Param("id") id: string, @Param("messageId") messageId: string): Promise<void> {
    await this.friends.hideMessage(user.userId, id, messageId, true);
  }

  /** Denunciar un mensaje de la otra persona: lo ve el administrador, con un poco de contexto. */
  @Post(":id/messages/:messageId/report")
  @HttpCode(204)
  async reportMessage(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Param("messageId") messageId: string,
    @Body(new ZodPipe(reportMessageSchema)) body: ReportMessage,
  ): Promise<void> {
    await this.reports.report(user.userId, id, messageId, body.reason);
  }

  /** Silenciar los avisos de una conversación. */
  @Put(":id/mute")
  mute(@CurrentUser() user: AuthUser, @Param("id") id: string, @Body(new ZodPipe(setMutedSchema)) body: SetMuted): Promise<FriendsOverview> {
    return this.friends.setMuted(user.userId, id, body.muted);
  }

  @Post(":id/accept")
  @HttpCode(200)
  accept(@CurrentUser() user: AuthUser, @Param("id") id: string): Promise<FriendsOverview> {
    return this.friends.accept(user.userId, id);
  }

  @Delete(":id")
  remove(@CurrentUser() user: AuthUser, @Param("id") id: string): Promise<FriendsOverview> {
    return this.friends.remove(user.userId, id);
  }

  @Post(":id/block")
  @HttpCode(200)
  block(@CurrentUser() user: AuthUser, @Param("id") id: string): Promise<FriendsOverview> {
    return this.friends.block(user.userId, id);
  }

  @Delete(":id/block")
  unblock(@CurrentUser() user: AuthUser, @Param("id") id: string): Promise<FriendsOverview> {
    return this.friends.unblock(user.userId, id);
  }
}
