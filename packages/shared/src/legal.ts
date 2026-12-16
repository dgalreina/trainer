import { z } from "zod";

/** Versión de las normas y la política de privacidad. Al cambiar los textos de forma relevante se sube y se vuelven a pedir. */
export const LEGAL_VERSION = 1;
/** Edad mínima para usar la app (las fotos del cuerpo del Estudio piden 18). */
export const LEGAL_MIN_AGE = 16;
export const DEVELOPER_NAME = "Diego Galisteo";
/** Correo público de contacto. */
export const CONTACT_EMAIL: string = "dgalreina@gmail.com";

export const acceptLegalSchema = z.object({ version: z.literal(LEGAL_VERSION) });
export type AcceptLegal = z.infer<typeof acceptLegalSchema>;
