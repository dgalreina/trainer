import type { INestApplication } from "@nestjs/common";
import { getConnectionToken } from "@nestjs/mongoose";
import { NestFactory } from "@nestjs/core";
import { MongoMemoryServer } from "mongodb-memory-server";
import type { Connection } from "mongoose";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

/** Los tokens de prueba: cada uno es una persona. Cualquier otra cosa es un token falso. */
const PEOPLE: Record<string, { sub: string; "cognito:groups"?: string[] }> = {
  ana: { sub: "cuenta-ana" },
  jefe: { sub: "cuenta-jefe", "cognito:groups": ["admin"] },
  suspendida: { sub: "cuenta-suspendida" },
  borrando: { sub: "cuenta-borrando" },
};
// Una lista y no un espía: Vitest borra las llamadas de los espías entre tests.
const verifierOptions = vi.hoisted((): unknown[] => []);

// Nada sale de la máquina: ni Cognito (tokens y lista de usuarios) ni S3.
vi.mock("aws-jwt-verify", () => ({
  CognitoJwtVerifier: {
    create: (options: unknown) => {
      verifierOptions.push(options);
      return {
        verify: async (token: string) => {
          if (!PEOPLE[token]) throw new Error("firma no válida");
          return PEOPLE[token];
        },
      };
    },
  },
}));
vi.mock("@aws-sdk/client-cognito-identity-provider", () => {
  class Command {
    constructor(readonly input: unknown) {}
  }
  class Client {
    async send() {
      return { Users: [] };
    }
  }
  return {
    CognitoIdentityProviderClient: Client,
    AdminDeleteUserCommand: Command,
    AdminDisableUserCommand: Command,
    AdminEnableUserCommand: Command,
    AdminUserGlobalSignOutCommand: Command,
    ListUsersCommand: Command,
    ListUsersInGroupCommand: Command,
    UserNotFoundException: class extends Error {},
  };
});

let mongo: MongoMemoryServer;
let app: INestApplication;
let base: string;
let routes: { method: string; path: string }[] = [];

const request = async (method: string, path: string, token?: string, extra: { headers?: Record<string, string>; body?: string } = {}) => {
  const res = await fetch(base + path, {
    method,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), "Content-Type": "application/json", ...extra.headers },
    body: extra.body ?? (["POST", "PUT", "PATCH"].includes(method) ? "{}" : undefined),
  });
  const text = await res.text();
  return { status: res.status, body: text.startsWith("{") ? JSON.parse(text) : text };
};
/** Las rutas que no cumplen, con lo que contestaron (así el fallo dice cuáles son). */
const offenders = async (list: typeof routes, token: string | undefined, ok: (r: { status: number; body: any }) => boolean) => {
  const out: string[] = [];
  for (const { method, path } of list) {
    const r = await request(method, path, token);
    if (!ok(r)) out.push(`${method} ${path} → ${r.status}`);
  }
  return out;
};

beforeAll(async () => {
  mongo = await MongoMemoryServer.create();
  // Antes de cargar la app: así el `.env` local no puede colar la base de datos ni ninguna clave real.
  Object.assign(process.env, {
    MONGODB_URI: mongo.getUri("test"),
    MONGODB_URI_PARAM: "",
    COGNITO_USER_POOL_ID: "eu-west-1_prueba",
    COGNITO_CLIENT_ID: "prueba",
    ANTHROPIC_API_KEY: "",
    GOOGLE_TTS_API_KEY: "",
    VAPID_PUBLIC_KEY: "",
    VAPID_PRIVATE_KEY: "",
    PHOTOS_BUCKET: "",
    ACCOUNT_PURGE: "",
    COACH_NUDGES: "",
    CORS_ORIGINS: "http://localhost:8081",
  });
  const { AppModule } = await import("../src/app.module.js");
  const { configureApp } = await import("../src/setup.js");
  app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app);
  await app.listen(0, "127.0.0.1");
  base = await app.getUrl();

  const connection = app.get<Connection>(getConnectionToken());
  if (connection.host !== "127.0.0.1") throw new Error("Los tests solo pueden usar la base de datos en memoria");
  await connection.collection("account_suspensions").insertOne({ userId: "cuenta-suspendida", reason: "prueba", at: new Date() });
  await connection.collection("account_deletions").insertOne({ userId: "cuenta-borrando", requestedAt: new Date(), deleteAt: new Date(Date.now() + 86_400_000) });

  const stack = (app.getHttpAdapter().getInstance() as any).router.stack as { route?: { path: string; methods: Record<string, boolean> } }[];
  routes = stack.flatMap(({ route }) =>
    route ? Object.keys(route.methods).map((m) => ({ method: m.toUpperCase(), path: route.path.replace(/:\w+/g, "x") })) : [],
  );
});
afterAll(async () => {
  await app?.close();
  await mongo?.stop();
});

const isPublic = (path: string) => path === "/health";
const isAccount = (path: string) => path.startsWith("/me/account");

describe("entrada de la API", () => {
  it("hay rutas que comprobar", () => {
    expect(routes.length).toBeGreaterThan(80);
  });
  it("sin sesión no se entra en ninguna ruta salvo /health", async () => {
    expect(await offenders(routes.filter((r) => !isPublic(r.path)), undefined, (r) => r.status === 401)).toEqual([]);
    expect((await request("GET", "/health")).status).toBe(200);
  });
  it("un token falso no vale en ninguna", async () => {
    expect(await offenders(routes.filter((r) => !isPublic(r.path)), "falso", (r) => r.status === 401)).toEqual([]);
  });
  it("solo se aceptan tokens de acceso de este grupo de usuarios", async () => {
    await request("GET", "/me/account", "ana");
    expect(verifierOptions[0]).toEqual({ userPoolId: "eu-west-1_prueba", clientId: "prueba", tokenUse: "access" });
  });
  it("nada de Admin responde a quien no es administrador", async () => {
    const admin = routes.filter((r) => r.path.startsWith("/admin"));
    expect(admin.length).toBeGreaterThan(10);
    expect(await offenders(admin, "ana", (r) => r.status === 403)).toEqual([]);
    expect((await request("GET", "/admin/users", "jefe")).status).toBe(200);
  });
  it.each([
    ["suspendida", "account_suspended"],
    ["borrando", "account_pending_deletion"],
  ])("una cuenta %s no puede usar nada más que su cuenta", async (token, code) => {
    const rest = routes.filter((r) => !isPublic(r.path) && !isAccount(r.path));
    expect(await offenders(rest, token, (r) => r.status === 403 && r.body.code === code)).toEqual([]);
    expect((await request("GET", "/me/account", token)).status).toBe(200);
  });
  it("solo el chat del entrenador admite peticiones grandes", async () => {
    const big = JSON.stringify({ text: "x".repeat(600 * 1024) });
    expect((await request("PUT", "/me/photo", "ana", { body: big })).status).toBe(413);
    expect((await request("POST", "/coach/chat", "ana", { body: big })).status).not.toBe(413);
  });
  describe("idioma", () => {
    const en = { "Accept-Language": "en" };
    const settingsOf = (userId: string) => app.get<Connection>(getConnectionToken()).collection("settings").findOne({ userId });
    const waitFor = async <T>(read: () => Promise<T>, ok: (v: T) => boolean) => {
      for (let i = 0; i < 40; i++) {
        const v = await read();
        if (ok(v)) return v;
        await new Promise((r) => setTimeout(r, 25));
      }
      return read();
    };

    it("los errores salen en el idioma de la petición (español si no dice nada)", async () => {
      expect((await request("GET", "/admin/users", "ana")).body.message).toBe("Solo para administradores");
      expect((await request("GET", "/admin/users", "ana", { headers: { "Accept-Language": "es" } })).body.message).toBe("Solo para administradores");
      expect((await request("GET", "/admin/users", "ana", { headers: en })).body.message).toBe("Administrators only");
      expect((await request("GET", "/health")).status).toBe(200);
    });
    it("también los de sin sesión, cuenta suspendida y petición grande, sin perder el código", async () => {
      expect((await request("GET", "/me/weights", undefined, { headers: en })).body.message).toBe("Missing token");
      expect((await request("GET", "/me/weights", "falso", { headers: en })).body.message).toBe("Invalid token");
      const suspended = await request("GET", "/me/weights", "suspendida", { headers: en });
      expect(suspended.body).toMatchObject({ message: "Your account is suspended", code: "account_suspended" });
      const big = JSON.stringify({ text: "x".repeat(600 * 1024) });
      expect((await request("PUT", "/me/photo", "ana", { body: big, headers: en })).body.message).toBe("The request is too large");
    });
    it("un idioma que no tenemos se queda en español", async () => {
      expect((await request("GET", "/admin/users", "ana", { headers: { "Accept-Language": "fr-FR,fr;q=0.9" } })).body.message).toBe("Solo para administradores");
    });
    it("se guarda el idioma de cada persona y se actualiza si lo cambia", async () => {
      await request("GET", "/me/account", "ana", { headers: en });
      expect((await waitFor(() => settingsOf("cuenta-ana"), (d) => d?.language === "en"))?.language).toBe("en");
      await request("GET", "/me/account", "ana", { headers: { "Accept-Language": "es" } });
      expect((await waitFor(() => settingsOf("cuenta-ana"), (d) => d?.language === "es"))?.language).toBe("es");
    });
    it("quien no ha iniciado sesión no deja ningún idioma guardado", async () => {
      await request("GET", "/me/account", "falso", { headers: en });
      expect(await settingsOf("falso")).toBeNull();
    });
  });
  it("«Nuevo ciclo» sube el ciclo del entrenamiento actual, y cambiar de entrenamiento no", async () => {
    const auth = { Authorization: "Bearer ana", "Content-Type": "application/json" };
    const send = async (method: string, path: string, body?: unknown) => (await fetch(base + path, { method, headers: auth, body: body ? JSON.stringify(body) : undefined })).json() as Promise<any>;
    const one = await send("POST", "/trainings", { name: "Uno", startDate: "2026-11-27", durationWeeks: 4 });
    const two = await send("POST", "/trainings", { name: "Dos", startDate: "2026-11-27", durationWeeks: 4 });
    expect(one.cycle).toBe(1);
    await send("PUT", "/me/settings", { activeTrainingId: one.id });
    expect((await send("GET", `/trainings/${one.id}`)).cycle).toBe(1);
    await send("PUT", "/me/settings", { routinesResetAt: new Date().toISOString() });
    await send("PUT", "/me/settings", { routinesResetAt: new Date().toISOString() });
    expect((await send("GET", `/trainings/${one.id}`)).cycle).toBe(3);
    expect((await send("GET", `/trainings/${two.id}`)).cycle).toBe(1);
    await send("PUT", "/me/settings", { activeTrainingId: two.id });
    expect((await send("GET", `/trainings/${two.id}`)).cycle).toBe(1);
    expect((await send("PATCH", `/trainings/${one.id}`, { cycle: 2 })).cycle).toBe(2);
  });
  it("otra web no puede llamar a la API desde el navegador", async () => {
    const res = await fetch(`${base}/health`, { headers: { Origin: "https://otra.example" } });
    expect(res.headers.get("access-control-allow-origin")).not.toBe("https://otra.example");
  });
});
