import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { SocialProfileDoc, SocialProfileSchema } from "../src/friends/friends.schema.js";
import { sanitizeJpeg } from "../src/photos/jpeg.js";
import { PhotoStorage } from "../src/photos/photo-storage.js";
import { ProfilePhotoDoc, ProfilePhotoSchema } from "../src/photos/photos.schema.js";
import { PhotosService } from "../src/photos/photos.service.js";
import { StudyComparisonService } from "../src/study/study-comparison.service.js";
import { StudyComparisonDoc, StudyComparisonSchema, StudyConsentDoc, StudyConsentSchema, StudyPhotoDoc, StudyPhotoSchema } from "../src/study/study.schema.js";
import { StudyService } from "../src/study/study.service.js";
import { WeightDoc, WeightSchema } from "../src/weights/weight.schema.js";
import { jpeg } from "./jpeg.js";
import { testDb, type TestDb } from "./mongo.js";

delete process.env.PHOTOS_BUCKET;
delete process.env.COGNITO_USER_POOL_ID;

let db: TestDb;
let storage: PhotoStorage;
let photos: PhotosService;
let study: StudyService;
let comparisons: StudyComparisonService;
let birthDates: Record<string, string | undefined>;

const image = jpeg().toString("base64");
const stored = (key: string) => storage.read(key);
const col = (name: string) => db.connection.collection(name);

beforeAll(async () => {
  db = await testDb();
  storage = new PhotoStorage();
  const profiles = await db.model(SocialProfileDoc, SocialProfileSchema);
  photos = new PhotosService(await db.model(ProfilePhotoDoc, ProfilePhotoSchema), profiles as any, storage, { notify: async () => {} } as any);
  const studyPhotos = await db.model<StudyPhotoDoc>(StudyPhotoDoc, StudyPhotoSchema);
  const consents = await db.model<StudyConsentDoc>(StudyConsentDoc, StudyConsentSchema);
  comparisons = new StudyComparisonService(
    await db.model<StudyComparisonDoc>(StudyComparisonDoc, StudyComparisonSchema),
    studyPhotos,
    consents,
    storage,
    { assertQuota: async () => {} } as any,
    null as any,
  );
  // Nunca se llama a la IA: solo se prueban las reglas de antes de llamarla.
  vi.spyOn(comparisons as any, "run").mockResolvedValue(undefined);
  const profile = { get: async (userId: string) => ({ birthDate: birthDates[userId] }) } as any;
  study = new StudyService(studyPhotos, consents, await db.model(WeightDoc, WeightSchema), storage, profile, comparisons);
});
afterAll(() => db.stop());
beforeEach(async () => {
  await db.clear();
  birthDates = { ana: "1990-01-01", berta: "1990-01-01", menor: new Date(Date.now() - 15 * 365 * 86_400_000).toISOString().slice(0, 10) };
});

describe("limpieza de las imágenes", () => {
  it("quita la ubicación y los comentarios", () => {
    const clean = sanitizeJpeg(jpeg())!;
    expect(clean.toString("latin1")).not.toMatch(/Exif|GPS|secreto/);
  });
  it("no guarda lo que venga pegado detrás", () => {
    const clean = sanitizeJpeg(Buffer.concat([jpeg(), Buffer.from("<script>")]))!;
    expect(clean.toString("latin1")).not.toContain("script");
  });
  it.each([
    ["algo que no es un JPEG", Buffer.from("<svg onload=alert(1)>")],
    ["una imagen gigante", jpeg(9000, 9000)],
    ["una imagen cortada", jpeg().subarray(0, -2)],
  ])("rechaza %s", (_name, bytes) => {
    expect(sanitizeJpeg(bytes)).toBeNull();
  });
});

describe("foto de perfil", () => {
  const pending = () => col("profile_photos").findOne({ userId: "ana" });
  const later = () => col("profile_photos").updateMany({}, { $set: { lastUploadAt: new Date(Date.now() - 60_000) } });
  const approve = async () => {
    const doc = (await pending())!;
    await photos.approve(String(doc._id), doc.pendingKey);
    return doc.pendingKey as string;
  };

  it("no la ve nadie hasta que se aprueba", async () => {
    await photos.upload("ana", image);
    expect((await photos.approvedUrls(["ana"])).size).toBe(0);
    await approve();
    expect((await photos.approvedUrls(["ana"])).size).toBe(1);
  });
  it("se guarda sin la ubicación", async () => {
    await photos.upload("ana", image);
    expect((await stored((await pending())!.pendingKey))!.toString("latin1")).not.toContain("GPS");
  });
  it("no se aprueba una foto distinta de la que vio el administrador", async () => {
    await photos.upload("ana", image);
    const seen = (await pending())!;
    await later();
    await photos.upload("ana", image);
    await expect(photos.approve(String(seen._id), seen.pendingKey)).rejects.toThrow("ya no está pendiente");
    expect((await photos.approvedUrls(["ana"])).size).toBe(0);
    expect(await stored(seen.pendingKey)).toBeNull();
  });
  it("rechazar una nueva borra el archivo y deja la aprobada", async () => {
    await photos.upload("ana", image);
    const good = await approve();
    await later();
    await photos.upload("ana", image);
    const doc = (await pending())!;
    await photos.reject(String(doc._id), doc.pendingKey);
    expect(await stored(doc.pendingKey)).toBeNull();
    expect(await stored(good)).not.toBeNull();
  });
  it("no deja subir dos seguidas", async () => {
    await photos.upload("ana", image);
    await expect(photos.upload("ana", image)).rejects.toThrow("Espera un momento");
  });
  it("quitarla borra los archivos", async () => {
    await photos.upload("ana", image);
    const key = await approve();
    await photos.remove("ana");
    expect(await stored(key)).toBeNull();
  });
});

describe("fotos del Estudio", () => {
  const upload = (userId: string, day = "2026-01-10") => study.upload(userId, { pose: "frente", day, image } as any);
  const ready = async (userId: string) => {
    await study.consent(userId);
    return (await upload(userId)).photos[0];
  };
  const keys = async () => (await col("study_photos").find().toArray()).map((d) => d.key as string);

  it("solo para mayores de 18 y con la fecha de nacimiento puesta", async () => {
    await expect(study.consent("menor")).rejects.toThrow("mayores de 18");
    await expect(study.consent("sin-fecha")).rejects.toThrow("fecha de nacimiento");
    await expect(upload("menor")).rejects.toThrow("mayores de 18");
  });
  it("sin consentimiento, o con uno de un texto anterior, no se sube nada", async () => {
    await expect(upload("ana")).rejects.toThrow("aceptar");
    await col("study_consents").insertOne({ userId: "ana", acceptedAt: new Date(), version: 1 });
    await expect(upload("ana")).rejects.toThrow("aceptar");
    expect(await keys()).toEqual([]);
  });
  it("nadie más puede verlas, cambiarlas ni borrarlas", async () => {
    const mine = await ready("ana");
    expect((await study.overview("berta")).photos).toEqual([]);
    await expect(study.update("berta", mine.id, { day: "2025-01-01" } as any)).rejects.toThrow("no encontrada");
    await expect(study.remove("berta", mine.id)).rejects.toThrow("no encontrada");
    await study.removeAll("berta");
    expect((await study.overview("ana")).photos).toHaveLength(1);
  });
  it("tampoco puede pedir que la IA las compare", async () => {
    const first = await ready("ana");
    const second = (await upload("ana", "2026-03-10")).photos[1];
    await study.consent("berta");
    const input = { beforeId: first.id, afterId: second.id, facts: { weightKg: [null, null], lifts: [] } } as any;
    await expect(comparisons.start({ userId: "berta", isAdmin: false }, input)).rejects.toThrow("no encontrada");
  });
  it("el análisis de una pareja se puede repetir tres veces al día, no más", async () => {
    const first = await ready("ana");
    const second = (await upload("ana", "2026-03-10")).photos[1];
    const ask = async () => {
      await comparisons.start({ userId: "ana", isAdmin: false }, { beforeId: first.id, afterId: second.id, again: true, facts: { weightKg: [null, null], lifts: [] } } as any);
      await col("study_comparisons").updateMany({}, { $set: { status: "done" } });
    };
    for (let i = 0; i < 3; i += 1) await ask();
    await expect(ask()).rejects.toThrow("varias veces");
  });
  it("borrar todas elimina los archivos y retira el consentimiento", async () => {
    await ready("ana");
    const [key] = await keys();
    await study.removeAll("ana");
    expect(await stored(key)).toBeNull();
    expect(await col("study_consents").countDocuments()).toBe(0);
    await expect(upload("ana")).rejects.toThrow("aceptar");
  });
});
