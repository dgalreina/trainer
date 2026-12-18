import { type CallHandler, type ExecutionContext, Injectable, Logger, type NestInterceptor } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import type { Lang } from "@trainer/shared";
import type { Request } from "express";
import type { Model } from "mongoose";
import type { Observable } from "rxjs";
import type { AuthUser } from "../auth/current-user.decorator.js";
import { SettingsDoc } from "../settings/settings.schema.js";
import { langFromHeader } from "./language.js";

/**
 * Apunta el idioma de cada persona en sus ajustes la primera vez que la app lo dice y cada vez que lo cambia. Hace falta
 * para lo que el servidor escribe sin que la app esté abierta (avisos al móvil, mensajes del entrenador). Va después
 * de los guards, así que solo ve a quien ya ha pasado el login. En memoria se recuerda el último valor visto de cada
 * persona: lo normal es no tocar la base de datos.
 */
@Injectable()
export class LanguageStoreInterceptor implements NestInterceptor {
  private readonly logger = new Logger(LanguageStoreInterceptor.name);
  private readonly known = new Map<string, Lang>();

  constructor(@InjectModel(SettingsDoc.name) private readonly settings: Model<SettingsDoc>) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<Request & { user?: AuthUser }>();
    const lang = langFromHeader(req.headers["accept-language"]);
    const userId = req.user?.userId;
    if (lang && userId && this.known.get(userId) !== lang) {
      this.known.set(userId, lang);
      this.settings.updateOne({ userId }, { $set: { language: lang } }, { upsert: true }).catch((error: unknown) => {
        // Si no se pudo guardar, se vuelve a intentar en la siguiente petición.
        this.known.delete(userId);
        this.logger.warn(error instanceof Error ? error.message : "No se pudo guardar el idioma");
      });
    }
    return next.handle();
  }
}
