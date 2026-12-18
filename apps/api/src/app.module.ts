import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { MongooseModule } from "@nestjs/mongoose";
import { AdminModule } from "./admin/admin.module.js";
import { AuthModule } from "./auth/auth.module.js";
import { getMongoUri } from "./config/mongo-uri.js";
import { CoachModule } from "./coach/coach.module.js";
import { DietsModule } from "./diets/diets.module.js";
import { ExercisesModule } from "./exercises/exercises.module.js";
import { FoodsModule } from "./foods/foods.module.js";
import { FriendsModule } from "./friends/friends.module.js";
import { LanguageModule } from "./i18n/language.module.js";
import { PhotosModule } from "./photos/photos.module.js";
import { PlanModule } from "./plan/plan.module.js";
import { HealthController } from "./health.controller.js";
import { ProfileModule } from "./profile/profile.module.js";
import { PushModule } from "./push/push.module.js";
import { SessionsModule } from "./sessions/sessions.module.js";
import { SettingsModule } from "./settings/settings.module.js";
import { TrainingsModule } from "./trainings/trainings.module.js";
import { TrainingTemplatesModule } from "./training-templates/training-templates.module.js";
import { MealLogsModule } from "./meal-logs/meal-logs.module.js";
import { StepsModule } from "./steps/steps.module.js";
import { StudyModule } from "./study/study.module.js";
import { WeightsModule } from "./weights/weights.module.js";

@Module({
  imports: [
    // En local carga apps/api/.env; en el contenedor las variables ya vienen del entorno.
    ConfigModule.forRoot({ isGlobal: true }),
    // La conexión se abre una vez por instancia y se reutiliza entre invocaciones.
    MongooseModule.forRootAsync({
      useFactory: async () => ({
        uri: await getMongoUri(),
        maxPoolSize: 5,
      }),
    }),
    AdminModule,
    AuthModule,
    CoachModule,
    DietsModule,
    ExercisesModule,
    FoodsModule,
    FriendsModule,
    LanguageModule,
    PhotosModule,
    PlanModule,
    MealLogsModule,
    TrainingsModule,
    TrainingTemplatesModule,
    SettingsModule,
    SessionsModule,
    ProfileModule,
    PushModule,
    StepsModule,
    StudyModule,
    WeightsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
