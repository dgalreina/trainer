import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { ExerciseDoc, ExerciseSchema } from "../exercises/exercise.schema.js";
import { ExercisesModule } from "../exercises/exercises.module.js";
import { PhotosModule } from "../photos/photos.module.js";
import { TrainingDoc, TrainingSchema } from "../trainings/training.schema.js";
import { TrainingsModule } from "../trainings/trainings.module.js";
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
import { SharedTrainingsController } from "./shared-trainings.controller.js";
import { SharedTrainingsService } from "./shared-trainings.service.js";

@Module({
  imports: [
    PushModule,
    PhotosModule,
    TrainingsModule,
    ExercisesModule,
    MongooseModule.forFeature([
      { name: SocialProfileDoc.name, schema: SocialProfileSchema },
      { name: FriendshipDoc.name, schema: FriendshipSchema },
      { name: FriendMessageDoc.name, schema: FriendMessageSchema },
      { name: SocialLocationDoc.name, schema: SocialLocationSchema },
      { name: FriendReportDoc.name, schema: FriendReportSchema },
      { name: TrainingDoc.name, schema: TrainingSchema },
      { name: ExerciseDoc.name, schema: ExerciseSchema },
    ]),
  ],
  controllers: [FriendsController, SharedTrainingsController],
  providers: [FriendsService, NearbyService, FriendReportsService, SharedTrainingsService],
  exports: [FriendReportsService],
})
export class FriendsModule {}
