import { type ArgumentsHost, Catch, HttpException } from "@nestjs/common";
import { BaseExceptionFilter } from "@nestjs/core";
import { translateError } from "./errors.js";
import { requestLang } from "./language.js";

/**
 * Pone el mensaje de los errores en el idioma de la petición. Hace lo mismo que el filtro de Nest de siempre, solo que
 * antes cambia el texto del mensaje; el resto de la respuesta (código, fecha de borrado…) queda igual.
 */
@Catch(HttpException)
export class TranslateErrorsFilter extends BaseExceptionFilter {
  override catch(exception: HttpException, host: ArgumentsHost): void {
    const lang = requestLang();
    if (lang === "es") return super.catch(exception, host);
    const response = exception.getResponse();
    if (typeof response === "string") {
      return super.catch(new HttpException(translateError(response, lang), exception.getStatus()), host);
    }
    const message = (response as { message?: unknown }).message;
    if (typeof message !== "string") return super.catch(exception, host);
    super.catch(new HttpException({ ...response, message: translateError(message, lang) }, exception.getStatus()), host);
  }
}
