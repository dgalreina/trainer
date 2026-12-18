import { HttpException } from "@nestjs/common";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { CoachUsageDoc, CoachUsageSchema } from "../src/coach/coach-usage.schema.js";
import { CoachUsageService } from "../src/coach/coach-usage.service.js";
import { CoachService } from "../src/coach/coach.service.js";
import { MONTHLY_TOKEN_CAP } from "../src/coach/plans.js";
import { PromoCodeDoc, PromoCodeSchema, PromoRedemptionDoc, PromoRedemptionSchema } from "../src/plan/promo.schema.js";
import { PromoService } from "../src/plan/promo.service.js";
import { SettingsDoc, SettingsSchema } from "../src/settings/settings.schema.js";
import { SettingsService } from "../src/settings/settings.service.js";
import { testDb, type TestDb } from "./mongo.js";

let db: TestDb;
let usage: CoachUsageService;
let settings: SettingsService;
let coach: CoachService;
let promo: PromoService;
let codes: any;

const user = (userId: string, isAdmin = false) => ({ userId, isAdmin }) as any;
const spend = (userId: string, inputTokens: number, extra: Partial<Record<string, number>> = {}, model = "claude-sonnet-5-5") =>
  usage.record(userId, model, { inputTokens, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, ...extra }, "end_turn");
/** El código de error con el que la API rechaza (o "ok"). */
const outcome = (run: Promise<unknown>) =>
  run.then(
    () => "ok",
    (e) => (e instanceof HttpException ? ((e.getResponse() as any).code as string) : Promise.reject(e)),
  );

beforeAll(async () => {
  db = await testDb();
  usage = new CoachUsageService(await db.model(CoachUsageDoc, CoachUsageSchema));
  settings = new SettingsService(await db.model(SettingsDoc, SettingsSchema), null as any, null as any);
  const none = null as any;
  coach = new CoachService(none, none, none, none, none, usage, settings, none, none);
  codes = await db.model(PromoCodeDoc, PromoCodeSchema);
  promo = new PromoService(codes, await db.model(PromoRedemptionDoc, PromoRedemptionSchema), settings);
});
afterAll(() => db.stop());
beforeEach(() => db.clear());

describe("acceso a la IA según el plan", () => {
  it("una cuenta nueva no tiene IA", async () => {
    expect(await outcome(coach.assertQuota(user("nueva")))).toBe("ai_not_included");
  });
  it.each(["pro", "legacy", "prueba"] as const)("con %s deja pasar hasta su tope y no más", async (plan) => {
    await settings.setAiPlan("u", plan);
    await spend("u", MONTHLY_TOKEN_CAP[plan] - 1);
    expect(await outcome(coach.assertQuota(user("u")))).toBe("ok");
    await spend("u", 1);
    expect(await outcome(coach.assertQuota(user("u")))).toBe("ai_quota_exceeded");
  });
  it("cuentan también los tokens de caché", async () => {
    await settings.setAiPlan("u", "prueba");
    await spend("u", 0, { cacheReadTokens: 100_000, cacheWriteTokens: 100_000 });
    expect(await outcome(coach.assertQuota(user("u")))).toBe("ai_quota_exceeded");
  });
  it("lo gastado el mes pasado no cuenta", async () => {
    await settings.setAiPlan("u", "pro");
    await spend("u", MONTHLY_TOKEN_CAP.pro);
    const before = new Date();
    before.setUTCDate(0);
    await db.connection.collection("coach_usage").updateMany({}, { $set: { createdAt: before } });
    expect(await outcome(coach.assertQuota(user("u")))).toBe("ok");
  });
  it("el gasto de una persona no le quita margen a otra", async () => {
    await settings.setAiPlan("a", "prueba");
    await settings.setAiPlan("b", "prueba");
    await spend("a", MONTHLY_TOKEN_CAP.prueba);
    expect(await outcome(coach.assertQuota(user("b")))).toBe("ok");
  });
  it("un administrador tiene Pro aunque no tenga nada guardado", async () => {
    expect(await outcome(coach.assertQuota(user("jefe", true)))).toBe("ok");
  });
  it("cada modelo se cobra a su precio", async () => {
    await spend("s", 1_000_000);
    await spend("h", 1_000_000, {}, "claude-haiku-5-5");
    expect((await usage.month("s")).costUsd).toBeCloseTo(2);
    expect((await usage.month("h")).costUsd).toBeCloseTo(0.1);
  });
});

describe("códigos promocionales", () => {
  const code = (over: object = {}) => codes.create({ code: "AMIGOS", maxUses: 1, ...over });

  it("canjear pasa a legacy y gasta un uso", async () => {
    await code();
    expect(await promo.redeem(user("u"), "AMIGOS")).toBe("legacy");
    expect(await settings.aiPlan("u")).toBe("legacy");
    expect((await codes.findOne()).uses).toBe(1);
  });
  it("dos personas a la vez no pasan las dos por el último hueco", async () => {
    await code();
    const results = await Promise.all([outcome(promo.redeem(user("a"), "AMIGOS")), outcome(promo.redeem(user("b"), "AMIGOS"))]);
    expect(results.sort()).toEqual(["exhausted", "ok"]);
    expect((await codes.findOne()).uses).toBe(1);
  });
  it.each([
    ["inexistente", { code: "OTRO" }, "invalid"],
    ["desactivado", { active: false }, "invalid"],
    ["caducado", { expiresOn: "2020-01-01" }, "expired"],
  ])("un código %s no sirve", async (_name, over, expected) => {
    await code(over);
    expect(await outcome(promo.redeem(user("u"), "AMIGOS"))).toBe(expected);
    expect(await settings.aiPlan("u")).toBe("gratis");
  });
  it("corta a quien prueba códigos sin parar", async () => {
    for (let i = 0; i < 10; i += 1) await outcome(promo.redeem(user("curioso"), `NO${i}`));
    expect(await outcome(promo.redeem(user("curioso"), "NO"))).toBe("too_many");
  });
});
