import { defineConfig } from "vitest/config";

export default defineConfig({
  // Los esquemas de Mongoose de Nest necesitan los metadatos de los decoradores.
  oxc: { decorator: { legacy: true, emitDecoratorMetadata: true } },
  test: {
    include: ["test/**/*.test.ts"],
    testTimeout: 30_000,
    // La primera vez se descarga el binario de MongoDB.
    hookTimeout: 300_000,
  },
});
