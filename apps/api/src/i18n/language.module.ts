import { Module } from "@nestjs/common";
import { APP_FILTER, APP_INTERCEPTOR } from "@nestjs/core";
import { MongooseModule } from "@nestjs/mongoose";
import { SettingsDoc, SettingsSchema } from "../settings/settings.schema.js";
import { LanguageStoreInterceptor } from "./language-store.interceptor.js";
import { TranslateErrorsFilter } from "./translate-errors.filter.js";

/** El idioma de cada petición: errores traducidos y el idioma de cada persona guardado para los avisos. */
@Module({
  imports: [MongooseModule.forFeature([{ name: SettingsDoc.name, schema: SettingsSchema }])],
  providers: [
    { provide: APP_FILTER, useClass: TranslateErrorsFilter },
    { provide: APP_INTERCEPTOR, useClass: LanguageStoreInterceptor },
  ],
})
export class LanguageModule {}
