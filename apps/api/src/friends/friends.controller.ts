import { Body, Controller, Delete, Get, HttpCode, Param, Post, Put, Query } from "@nestjs/common";
import {
  type FriendMessage,
  type FriendSearchResult,
  type FriendTarget,
  type FriendsOverview,
  type SendFriendMessage,
  type SetUsername,
  friendTargetSchema,
  sendFriendMessageSchema,
  setUsernameSchema,
} from "@trainer/shared";
import { CurrentUser, type AuthUser } from "../auth/current-user.decorator.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { parseQueryDate } from "../common/query-date.js";
import { FriendsService } from "./friends.service.js";

@Controller("friends")
export class FriendsController {
  constructor(private readonly friends: FriendsService) {}

  @Get()
  overview(@CurrentUser() user: AuthUser): Promise<FriendsOverview> {
    return this.friends.overview(user.userId);
  }

  @Put("username")
  setUsername(@CurrentUser() user: AuthUser, @Body(new ZodPipe(setUsernameSchema)) body: SetUsername): Promise<FriendsOverview> {
    return this.friends.setUsername(user.userId, body.username);
  }

  @Get("search")
  search(@CurrentUser() user: AuthUser, @Query("q") q?: string): Promise<FriendSearchResult[]> {
    return this.friends.search(user.userId, typeof q === "string" ? q : "");
  }

  @Post("requests")
  @HttpCode(200)
  request(@CurrentUser() user: AuthUser, @Body(new ZodPipe(friendTargetSchema)) body: FriendTarget): Promise<FriendsOverview> {
    return this.friends.request(user.userId, body.id);
  }

  /** El chat con un amigo (`after`: solo lo nuevo). Pedirlo lo marca como leído. */
  @Get(":id/messages")
  messages(@CurrentUser() user: AuthUser, @Param("id") id: string, @Query("after") after?: string): Promise<FriendMessage[]> {
    return this.friends.messages(user.userId, id, parseQueryDate(after, "after"));
  }

  @Post(":id/messages")
  send(
    @CurrentUser() user: AuthUser,
    @Param("id") id: string,
    @Body(new ZodPipe(sendFriendMessageSchema)) body: SendFriendMessage,
  ): Promise<FriendMessage> {
    return this.friends.send(user.userId, id, body.text, body.clientId);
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
