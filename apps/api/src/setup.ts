import type { INestApplication } from "@nestjs/common";

/** Configuración común a local y al contenedor. */
export function configureApp(app: INestApplication): void {
  // Orígenes permitidos: la PWA en local y, más adelante, su dominio real.
  const origins = (process.env.CORS_ORIGINS ?? "http://localhost:8081")
    .split(",")
    .map((o) => o.trim());

  // `maxAge`: el navegador recuerda el permiso 10 minutos (el chat pregunta muy seguido mientras se contesta).
  // Las fotos de perfil llegan en base64 (hasta ~400 KB): el límite normal de 100 KB no basta (512 KB sobra y no más).
  (app as unknown as { useBodyParser: (type: string, options: object) => void }).useBodyParser("json", { limit: "512kb" });

  app.enableCors({ origin: origins, maxAge: 600 });
}
