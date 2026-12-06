import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { PushModule } from "../push/push.module.js";
import { FriendsController } from "./friends.controller.js";
import {
  FriendMessageDoc,
  FriendMessageSchema,
  FriendshipDoc,
  FriendshipSchema,
  SocialProfileDoc,
  SocialProfileSchema,
} from "./friends.schema.js";
import { FriendsService } from "./friends.service.js";

@Module({
  imports: [
    PushModule,
    MongooseModule.forFeature([
      { name: SocialProfileDoc.name, schema: SocialProfileSchema },
      { name: FriendshipDoc.name, schema: FriendshipSchema },
      { name: FriendMessageDoc.name, schema: FriendMessageSchema },
    ]),
  ],
  controllers: [FriendsController],
  providers: [FriendsService],
})
export class FriendsModule {}
