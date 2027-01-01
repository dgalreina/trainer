import { AccountModule } from "../account/account.module.js";
import { Module } from "@nestjs/common";
import { MongooseModule } from "@nestjs/mongoose";
import { DietsModule } from "../diets/diets.module.js";
import { ExercisesModule } from "../exercises/exercises.module.js";
import { FoodsModule } from "../foods/foods.module.js";
import { MealLogsModule } from "../meal-logs/meal-logs.module.js";
import { ProfileModule } from "../profile/profile.module.js";
import { SessionsModule } from "../sessions/sessions.module.js";
import { SettingsModule } from "../settings/settings.module.js";
import { TrainingsModule } from "../trainings/trainings.module.js";
import { StepsModule } from "../steps/steps.module.js";
import { WeightsModule } from "../weights/weights.module.js";
import { TrainingAnalysisDoc, TrainingAnalysisSchema } from "./analysis/training-analysis.schema.js";
import { TrainingAnalysisService } from "./analysis/training-analysis.service.js";
import { TrainingAnalysisWriter } from "./analysis/training-analysis.writer.js";
import { CoachContextService } from "./coach-context.service.js";
import { CoachConversationService } from "./coach-conversation.service.js";
import { CoachMessageDoc, CoachMessageSchema } from "./coach-message.schema.js";
import { CoachUsageDoc, CoachUsageSchema } from "./coach-usage.schema.js";
import { CoachUsageService } from "./coach-usage.service.js";
import { AppSuggestionDoc, AppSuggestionSchema } from "./proposals/app-suggestion.schema.js";
import { CoachJobDoc, CoachJobSchema } from "./coach-job.schema.js";
import { CoachJobsService } from "./coach-jobs.service.js";
import { CoachProposalDoc, CoachProposalSchema } from "./proposals/coach-proposal.schema.js";
import { CoachProposalsService } from "./proposals/coach-proposals.service.js";
import { CoachReviewDoc, CoachReviewSchema } from "./review/coach-review.schema.js";
import { CoachReviewService } from "./review/coach-review.service.js";
import { DietTranslator } from "./proposals/diet-translator.js";
import { NutritionTargetsService } from "./nutrition-targets.service.js";
import { TrainingTranslator } from "./proposals/training-translator.js";
import { CoachToolsService } from "./tools/coach-tools.service.js";
import { VoiceUsageDoc, VoiceUsageSchema } from "./voice/voice-usage.schema.js";
import { VoiceService } from "./voice/voice.service.js";
import { CoachModelPolicy } from "./model-policy.js";
import { CoachNudgeService } from "./nudge/coach-nudge.service.js";
import { PhotosModule } from "../photos/photos.module.js";
import { PushModule } from "../push/push.module.js";
import { PushSubscriptionDoc, PushSubscriptionSchema } from "../push/push-subscription.schema.js";
import { CoachLogService } from "./log/coach-log.service.js";
import { CoachPlanDoc, CoachPlanSchema } from "./plan/coach-plan.schema.js";
import { CoachPlanService } from "./plan/coach-plan.service.js";
import { StudyComparisonDoc, StudyComparisonSchema, StudyConsentDoc, StudyConsentSchema, StudyPhotoDoc, StudyPhotoSchema } from "../study/study.schema.js";
import { CreditAlertService } from "./credit-alert.service.js";
import { CoachController } from "./coach.controller.js";
import { CoachService } from "./coach.service.js";

@Module({
  imports: [
    AccountModule,
    MongooseModule.forFeature([
      { name: CoachUsageDoc.name, schema: CoachUsageSchema },
      { name: CoachMessageDoc.name, schema: CoachMessageSchema },
      { name: CoachJobDoc.name, schema: CoachJobSchema },
      { name: CoachProposalDoc.name, schema: CoachProposalSchema },
      { name: AppSuggestionDoc.name, schema: AppSuggestionSchema },
      { name: CoachReviewDoc.name, schema: CoachReviewSchema },
      { name: VoiceUsageDoc.name, schema: VoiceUsageSchema },
      { name: PushSubscriptionDoc.name, schema: PushSubscriptionSchema },
      { name: CoachPlanDoc.name, schema: CoachPlanSchema },
      { name: TrainingAnalysisDoc.name, schema: TrainingAnalysisSchema },
      { name: StudyComparisonDoc.name, schema: StudyComparisonSchema },
      { name: StudyPhotoDoc.name, schema: StudyPhotoSchema },
      { name: StudyConsentDoc.name, schema: StudyConsentSchema },
    ]),
    DietsModule,
    PhotosModule,
    PushModule,
    ExercisesModule,
    FoodsModule,
    MealLogsModule,
    ProfileModule,
    SessionsModule,
    SettingsModule,
    TrainingsModule,
    StepsModule,
    WeightsModule,
  ],
  controllers: [CoachController],
  providers: [
    CreditAlertService,
    CoachService,
    CoachContextService,
    CoachConversationService,
    CoachJobsService,
    CoachLogService,
    CoachNudgeService,
    CoachPlanService,
    CoachModelPolicy,
    CoachProposalsService,
    CoachReviewService,
    CoachToolsService,
    CoachUsageService,
    DietTranslator,
    NutritionTargetsService,
    TrainingAnalysisService,
    TrainingAnalysisWriter,
    TrainingTranslator,
    VoiceService,
  ],
  // Sin dependencia de HTTP.
  exports: [CoachService, CoachUsageService, VoiceService, CoachPlanService],
})
export class CoachModule {}
