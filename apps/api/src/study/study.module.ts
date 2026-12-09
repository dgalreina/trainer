import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { CoachModule } from "../coach/coach.module.js";
import { PhotosModule } from "../photos/photos.module.js";
import { ProfileModule } from "../profile/profile.module.js";
import { WeightDoc, WeightSchema } from "../weights/weight.schema.js";
import { StudyController } from "./study.controller.js";
import { StudyComparisonService } from "./study-comparison.service.js";
import { StudyComparisonDoc, StudyComparisonSchema, StudyConsentDoc, StudyConsentSchema, StudyPhotoDoc, StudyPhotoSchema } from "./study.schema.js";
import { StudyService } from "./study.service.js";

@Module({
  imports: [
    PhotosModule,
    CoachModule,
    ProfileModule,
    MongooseModule.forFeature([
      { name: StudyPhotoDoc.name, schema: StudyPhotoSchema },
      { name: StudyConsentDoc.name, schema: StudyConsentSchema },
      { name: StudyComparisonDoc.name, schema: StudyComparisonSchema },
      { name: WeightDoc.name, schema: WeightSchema },
    ]),
  ],
  controllers: [StudyController],
  providers: [StudyService, StudyComparisonService],
})
export class StudyModule {}
