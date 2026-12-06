import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { PushModule } from "../push/push.module.js";
import { FriendsController } from "./friends.controller.js";
import {
  FriendMessageDoc,
  FriendMessageSchema,
  FriendshipDoc,
  FriendshipSchema,
  SocialLocationDoc,
  SocialLocationSchema,
  SocialProfileDoc,
  SocialProfileSchema,
} from "./friends.schema.js";
import { FriendsService } from "./friends.service.js";
import { NearbyService } from "./nearby.service.js";

@Module({
  imports: [
    PushModule,
    MongooseModule.forFeature([
      { name: SocialProfileDoc.name, schema: SocialProfileSchema },
      { name: FriendshipDoc.name, schema: FriendshipSchema },
      { name: FriendMessageDoc.name, schema: FriendMessageSchema },
      { name: SocialLocationDoc.name, schema: SocialLocationSchema },
    ]),
  ],
  controllers: [FriendsController],
  providers: [FriendsService, NearbyService],
})
export class FriendsModule {}
