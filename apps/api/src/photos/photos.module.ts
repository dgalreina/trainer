import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { SocialProfileDoc, SocialProfileSchema } from "../friends/friends.schema.js";
import { PushModule } from "../push/push.module.js";
import { PhotoStorage } from "./photo-storage.js";
import { PhotosController } from "./photos.controller.js";
import { ProfilePhotoDoc, ProfilePhotoSchema } from "./photos.schema.js";
import { PhotosService } from "./photos.service.js";

@Module({
  imports: [
    PushModule,
    MongooseModule.forFeature([
      { name: ProfilePhotoDoc.name, schema: ProfilePhotoSchema },
      { name: SocialProfileDoc.name, schema: SocialProfileSchema },
    ]),
  ],
  controllers: [PhotosController],
  providers: [PhotosService, PhotoStorage],
  exports: [PhotosService, PhotoStorage],
})
export class PhotosModule {}
