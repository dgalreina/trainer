import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { PhotosModule } from "../photos/photos.module.js";
import { PushModule } from "../push/push.module.js";
import { FriendsController } from "./friends.controller.js";
import {
  FriendMessageDoc,
  FriendMessageSchema,
  FriendReportDoc,
  FriendReportSchema,
  FriendshipDoc,
  FriendshipSchema,
  SocialLocationDoc,
  SocialLocationSchema,
  SocialProfileDoc,
  SocialProfileSchema,
} from "./friends.schema.js";
import { FriendReportsService } from "./friend-reports.service.js";
import { FriendsService } from "./friends.service.js";
import { NearbyService } from "./nearby.service.js";

@Module({
  imports: [
    PushModule,
    PhotosModule,
    MongooseModule.forFeature([
      { name: SocialProfileDoc.name, schema: SocialProfileSchema },
      { name: FriendshipDoc.name, schema: FriendshipSchema },
      { name: FriendMessageDoc.name, schema: FriendMessageSchema },
      { name: SocialLocationDoc.name, schema: SocialLocationSchema },
      { name: FriendReportDoc.name, schema: FriendReportSchema },
    ]),
  ],
  controllers: [FriendsController],
  providers: [FriendsService, NearbyService, FriendReportsService],
  exports: [FriendReportsService],
})
export class FriendsModule {}
