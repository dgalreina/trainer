import type { INestApplication } from "@nestjs/common";

/** Configuración común a local y Lambda. */
export function configureApp(app: INestApplication): void {
  // Orígenes permitidos: la PWA en local y, más adelante, su dominio real.
  const origins = (process.env.CORS_ORIGINS ?? "http://localhost:8081")
    .split(",")
    .map((o) => o.trim());

  // `maxAge`: el navegador recuerda el permiso 10 minutos (el chat pregunta muy seguido mientras se contesta).
  app.enableCors({ origin: origins, maxAge: 600 });
}
