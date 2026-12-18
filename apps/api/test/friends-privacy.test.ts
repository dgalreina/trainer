import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ExerciseDoc, ExerciseSchema } from "../src/exercises/exercise.schema.js";
import { FriendMessageDoc, FriendMessageSchema, FriendshipDoc, FriendshipSchema, SocialLocationDoc, SocialLocationSchema, SocialProfileDoc, SocialProfileSchema } from "../src/friends/friends.schema.js";
import { FriendsService } from "../src/friends/friends.service.js";
import { NearbyService } from "../src/friends/nearby.service.js";
import { SharedTrainingsService } from "../src/friends/shared-trainings.service.js";
import { TrainingDoc, TrainingSchema } from "../src/trainings/training.schema.js";
import { testDb, type TestDb } from "./mongo.js";

let db: TestDb;
let friends: FriendsService;
let shared: SharedTrainingsService;
let nearby: NearbyService;
let profiles: any;
let trainings: any;
let exercises: any;

const push = { notify: async () => {}, seen: () => {} } as any;
const photos = { approvedUrls: async () => new Map<string, string>() } as any;
const storage = { put: async () => {}, remove: async () => {}, url: async (k: string) => k } as any;
const counter = { countNew: async () => 0 } as any;
/** El id público de cada persona (el que viaja por la API). */
let ids: Record<string, string>;

beforeAll(async () => {
  db = await testDb();
  profiles = await db.model(SocialProfileDoc, SocialProfileSchema);
  const friendships = await db.model<FriendshipDoc>(FriendshipDoc, FriendshipSchema);
  const chat = await db.model<FriendMessageDoc>(FriendMessageDoc, FriendMessageSchema);
  const locations = await db.model<SocialLocationDoc>(SocialLocationDoc, SocialLocationSchema);
  trainings = await db.model(TrainingDoc, TrainingSchema);
  exercises = await db.model(ExerciseDoc, ExerciseSchema);
  friends = new FriendsService(profiles, friendships, chat, push, photos, storage, counter, counter);
  shared = new SharedTrainingsService(trainings, exercises, friendships, profiles, null as any, null as any, photos);
  nearby = new NearbyService(profiles, friendships, locations);
});
afterAll(() => db.stop());
beforeEach(async () => {
  await db.clear();
  ids = {};
  for (const name of ["ana", "berta", "carla"]) {
    ids[name] = (await profiles.create({ userId: `cuenta-${name}`, username: name })).id;
  }
});

const befriend = async (a: string, b: string) => {
  await friends.request(`cuenta-${a}`, ids[b]);
  await friends.accept(`cuenta-${b}`, ids[a]);
};
const names = async (who: string, query: string) => (await friends.search(`cuenta-${who}`, query)).map((p) => p.username);

describe("lo que se ve de otra persona", () => {
  it("la búsqueda no devuelve ids de cuenta", async () => {
    const found = await friends.search("cuenta-ana", "ber");
    expect(found).toHaveLength(1);
    expect(JSON.stringify(found)).not.toContain("cuenta-");
  });
  it("quien te ha bloqueado no aparece, y bloquear rompe la amistad", async () => {
    await befriend("ana", "berta");
    await friends.block("cuenta-berta", ids.ana);
    expect(await names("ana", "ber")).toEqual([]);
    expect((await friends.overview("cuenta-ana")).friends).toEqual([]);
    await friends.unblock("cuenta-berta", ids.ana);
    expect((await friends.overview("cuenta-ana")).friends).toEqual([]);
  });
  it("una solicitud solo la puede aceptar quien la recibe", async () => {
    await friends.request("cuenta-ana", ids.berta);
    await expect(friends.accept("cuenta-ana", ids.berta)).rejects.toThrow();
  });
});

describe("chat", () => {
  it("sin ser amigos no se puede escribir ni leer", async () => {
    await friends.request("cuenta-ana", ids.berta);
    await expect(friends.send("cuenta-ana", ids.berta, "hola", "1")).rejects.toThrow();
    await expect(friends.messages("cuenta-ana", ids.berta)).rejects.toThrow();
  });
  it("una tercera persona no ve la conversación ni puede citarla", async () => {
    await befriend("ana", "berta");
    await befriend("ana", "carla");
    const secret = await friends.send("cuenta-berta", ids.ana, "secreto", "1");
    expect(await friends.messages("cuenta-carla", ids.ana)).toEqual([]);
    const reply = await friends.send("cuenta-carla", ids.ana, "cuéntame", "2", secret.id);
    expect(JSON.stringify(reply)).not.toContain("secreto");
  });
  it("al dejar de ser amigos se borra", async () => {
    await befriend("ana", "berta");
    await friends.send("cuenta-ana", ids.berta, "hola", "1");
    await friends.remove("cuenta-ana", ids.berta);
    expect(await db.connection.collection("friend_messages").countDocuments()).toBe(0);
  });
});

describe("entrenamientos compartidos", () => {
  const share = async () => {
    const exercise = await exercises.create({ name: "Press de banca", nameKey: "press de banca", category: "pecho", ownerId: null });
    return trainings.create({
      userId: "cuenta-ana",
      name: "Fuerza",
      startDate: "2027-01-01",
      durationWeeks: 8,
      shared: true,
      sharedAt: new Date(),
      routines: [{ name: "PECHO", restSeconds: 90, slots: [{ exerciseId: exercise.id, sets: [{ reps: 8, weightKg: 100 }] }] }],
    });
  };

  it("los ve un amigo, sin los pesos", async () => {
    await befriend("ana", "berta");
    const view = await shared.view("cuenta-berta", (await share()).id);
    expect(view.routines[0].slots[0].sets).toEqual([{ reps: 8 }]);
    expect(JSON.stringify(view)).not.toMatch(/weightKg|cuenta-/);
  });
  it("quien no es amigo no los ve, ni con el enlace", async () => {
    const training = await share();
    expect(await shared.list("cuenta-carla")).toEqual([]);
    await expect(shared.view("cuenta-carla", training.id)).rejects.toThrow("ya no está compartido");
  });
  it("dejan de verse al dejar de compartirlos", async () => {
    await befriend("ana", "berta");
    const training = await share();
    await trainings.updateOne({ _id: training.id }, { shared: false });
    await expect(shared.view("cuenta-berta", training.id)).rejects.toThrow();
  });
});

describe("personas cerca", () => {
  const here = { lat: 37.38917, lon: -5.98446 };

  it("solo se ve a quien también lo activó", async () => {
    await nearby.setLocation("cuenta-berta", here);
    expect(await nearby.overview("cuenta-ana")).toEqual({ enabled: false, people: [] });
  });
  it("nunca guarda la posición exacta ni devuelve coordenadas", async () => {
    await nearby.setLocation("cuenta-berta", here);
    const view = await nearby.setLocation("cuenta-ana", here);
    const stored = await db.connection.collection("social_locations").findOne({ userId: "cuenta-ana" });
    expect(stored?.location.coordinates[1]).not.toBe(here.lat);
    expect(view.people.map((p) => p.username)).toEqual(["berta"]);
    expect(JSON.stringify(view)).not.toMatch(/coordinates|37\.38|-5\.98|cuenta-/);
  });
  it("no salen los amigos ni quien tiene un bloqueo de por medio", async () => {
    await befriend("ana", "berta");
    await friends.block("cuenta-carla", ids.ana);
    for (const name of ["berta", "carla"]) await nearby.setLocation(`cuenta-${name}`, here);
    expect((await nearby.setLocation("cuenta-ana", here)).people).toEqual([]);
  });
});
