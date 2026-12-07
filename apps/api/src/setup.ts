import type { INestApplication } from "@nestjs/common";

/** Configuración común a local y al contenedor. */
export function configureApp(app: INestApplication): void {
  // Orígenes permitidos: la PWA en local y, más adelante, su dominio real.
  const origins = (process.env.CORS_ORIGINS ?? "http://localhost:8081")
    .split(",")
    .map((o) => o.trim());

  // `maxAge`: el navegador recuerda el permiso 10 minutos (el chat pregunta muy seguido mientras se contesta).
  // Las fotos de perfil llegan en base64 (hasta ~400 KB): el límite normal de 100 KB no basta (512 KB sobra y no más).
  // Solo el chat del entrenador admite adjuntos grandes (un PDF de hasta 5 MB en base64): al resto de rutas se les
  // rechaza una petición grande ANTES de leerla.
  app.use((req: { headers: Record<string, string | string[] | undefined>; url?: string }, res: { status: (n: number) => { json: (b: object) => void } }, next: () => void) => {
    const length = Number(req.headers["content-length"] ?? 0);
    if (length > 512 * 1024 && !(req.url ?? "").startsWith("/coach/chat")) {
      res.status(413).json({ message: "La petición es demasiado grande" });
      return;
    }
    next();
  });
  (app as unknown as { useBodyParser: (type: string, options: object) => void }).useBodyParser("json", { limit: "8mb" });

  app.enableCors({ origin: origins, maxAge: 600 });
}
