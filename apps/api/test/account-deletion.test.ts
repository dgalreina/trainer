import { Logger } from "@nestjs/common";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { AccountService } from "../src/account/account.service.js";
import { testDb, type TestDb } from "./mongo.js";

// Sin grupo de usuarios no se llama a Cognito.
delete process.env.COGNITO_USER_POOL_ID;
delete process.env.ACCOUNT_PURGE;

/** Todos los esquemas de la app: así una colección nueva entra sola en estos tests. */
const files = import.meta.glob<Record<string, any>>("../src/**/*.schema.ts", { eager: true });

/** Las colecciones donde lo de una persona lleva su `userId`, escritas aquí aparte a propósito. */
const PERSONAL = [
  "coach_jobs", "coach_messages", "coach_plans", "coach_proposals", "coach_reviews", "diets", "legal_consents", "meal_logs",
  "profile_photos", "profiles", "promo_redemptions", "push_subscriptions", "sessions", "settings", "social_locations",
  "social_profiles", "step_logs", "study_comparisons", "study_consents", "study_photos", "training_analyses", "trainings", "weights",
];

let db: TestDb;
let accounts: AccountService;
const removed: string[] = [];
const storage = { remove: async (key: string) => void removed.push(key) } as any;
const col = (name: string) => db.connection.collection(name);
const count = (name: string, filter: object) => col(name).countDocuments(filter);

beforeAll(async () => {
  db = await testDb();
  for (const exports of Object.values(files)) {
    for (const [name, schema] of Object.entries(exports)) {
      const doc = exports[name.replace(/Schema$/, "Doc")];
      // Sin crear índices: los datos de prueba son mínimos.
      if (name.endsWith("Schema") && doc && !db.connection.models[doc.name]) db.connection.model(doc.name, schema.set("autoIndex", false));
    }
  }
  const model = (name: string) => db.connection.models[name] as any;
  accounts = new AccountService(model("AccountDeletionDoc"), model("AccountSuspensionDoc"), db.connection, storage, model("LegalConsentDoc"));
});
afterAll(() => db.stop());
beforeEach(async () => {
  await db.clear();
  removed.length = 0;
});

async function seed(userId: string) {
  for (const name of PERSONAL) await col(name).insertOne({ userId });
  await col("profile_photos").updateOne({ userId }, { $set: { approvedKey: `photos/${userId}` } });
  await col("study_photos").updateOne({ userId }, { $set: { key: `study/${userId}` } });
  await col("coach_messages").updateOne({ userId }, { $set: { imageKey: `coach/${userId}-img`, pdfKey: `coach/${userId}-pdf` } });
  await col("exercises").insertOne({ ownerId: userId, name: userId });
  await col("foods").insertOne({ ownerId: userId, name: userId });
  await col("coach_usage").insertOne({ userId, inputTokens: 5 });
}

describe("borrar una cuenta", () => {
  it("ninguna colección de la app se queda sin decidir", () => {
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
    accounts.onModuleInit();
    expect(warn).not.toHaveBeenCalled();
    expect(db.connection.modelNames().length).toBeGreaterThan(20);
    warn.mockRestore();
  });

  it("borra todo lo suyo, sus archivos y su conversación, y no toca lo de nadie más", async () => {
    await seed("ana");
    await seed("berta");
    await col("friendships").insertOne({ pair: "ana|berta", users: ["ana", "berta"] });
    await col("friend_messages").insertOne({ pair: "ana|berta", from: "berta", imageKey: "chat/1" });
    await col("exercises").insertOne({ ownerId: null, name: "del catálogo" });
    await col("friend_reports").insertOne({ reporterId: "berta", reportedId: "ana" });

    await accounts.deleteAccount("ana");

    for (const name of PERSONAL) {
      expect(await count(name, { userId: "ana" }), name).toBe(0);
      expect(await count(name, { userId: "berta" }), name).toBe(1);
    }
    expect(await count("exercises", {})).toBe(2);
    expect(await count("foods", { ownerId: "ana" })).toBe(0);
    expect(await count("friendships", {})).toBe(0);
    expect(await count("friend_messages", {})).toBe(0);
    // El gasto se conserva sin nombre, y la denuncia como prueba.
    expect(await count("coach_usage", { userId: "deleted" })).toBe(1);
    expect(await count("friend_reports", {})).toBe(1);
    expect(removed.sort()).toEqual(["chat/1", "coach/ana-img", "coach/ana-pdf", "photos/ana", "study/ana"]);
  });

  it("si falla el borrado de un archivo, los datos siguen ahí para repetirlo", async () => {
    await seed("ana");
    const spy = vi.spyOn(storage, "remove").mockRejectedValue(new Error("S3 caído"));
    await expect(accounts.deleteAccount("ana")).rejects.toThrow("S3 caído");
    expect(await count("study_photos", { userId: "ana" })).toBe(1);
    spy.mockRestore();
  });

  it("pedirlo oculta la cuenta sin borrar nada, repetirlo no alarga el plazo y se puede recuperar", async () => {
    await seed("ana");
    const first = await accounts.request("ana");
    const again = await accounts.request("ana");
    expect(again.pendingDeletion?.deleteAt).toBe(first.pendingDeletion?.deleteAt);
    expect(await count("social_profiles", { userId: "ana", hidden: true })).toBe(1);
    expect(await count("social_locations", { userId: "ana" })).toBe(0);
    expect(await count("trainings", { userId: "ana" })).toBe(1);

    expect((await accounts.recover("ana")).pendingDeletion).toBeNull();
    expect(await count("social_profiles", { userId: "ana", hidden: true })).toBe(0);
  });

  it("solo se purgan las cuentas cuyo plazo ha pasado", async () => {
    await seed("ana");
    await seed("berta");
    await accounts.request("ana");
    await accounts.request("berta");
    await col("account_deletions").updateOne({ userId: "ana" }, { $set: { deleteAt: new Date(Date.now() - 1000) } });
    await accounts.purgeDue();
    expect(await count("trainings", { userId: "ana" })).toBe(0);
    expect(await count("trainings", { userId: "berta" })).toBe(1);
  });

  it("no se puede borrar al momento sin haberlo pedido, ni estando suspendida", async () => {
    await seed("ana");
    await expect(accounts.deleteNow("ana")).rejects.toThrow("Primero pide");
    await accounts.suspend("ana", "prueba");
    await expect(accounts.request("ana")).rejects.toThrow("suspendida");
    await expect(accounts.deleteNow("ana")).rejects.toThrow("suspendida");
    expect(await count("trainings", { userId: "ana" })).toBe(1);
  });
});
