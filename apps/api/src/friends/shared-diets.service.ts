import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import { dietMacros, foodMacros, mealMacros, type CreateMeal, type Diet, type FriendUser, type SaveSharedTraining, type SharedDietSummary, type SharedDietView } from "@trainer/shared";
import { isValidObjectId, type Model } from "mongoose";
import { DietDoc, type DietDocument } from "../diets/diet.schema.js";
import { DietsService } from "../diets/diets.service.js";
import { FoodDoc } from "../foods/food.schema.js";
import { PhotosService } from "../photos/photos.service.js";
import { FriendshipDoc, SocialProfileDoc } from "./friends.schema.js";

const LIMIT = 100;
/** Con cuántas dietas propias se deja de poder copiar más. */
const MAX_OWNED = 50;

/**
 * Dietas que los amigos comparten. Solo las ven amigos aceptados. Se ven las comidas con sus alimentos y gramos y las
 * calorías de un día (las calcula el código con los alimentos: no son un objetivo de nadie). Guardar una crea una copia
 * propia; los cambios posteriores del amigo no la tocan.
 */
@Injectable()
export class SharedDietsService {
  constructor(
    @InjectModel(DietDoc.name) private readonly diets: Model<DietDoc>,
    @InjectModel(FoodDoc.name) private readonly foods: Model<FoodDoc>,
    @InjectModel(FriendshipDoc.name) private readonly friendships: Model<FriendshipDoc>,
    @InjectModel(SocialProfileDoc.name) private readonly profiles: Model<SocialProfileDoc>,
    private readonly dietsService: DietsService,
    private readonly photos: PhotosService,
  ) {}

  private async friendIds(userId: string): Promise<string[]> {
    const links = await this.friendships.find({ users: userId, status: "accepted" });
    return links.map((l) => l.users.find((u) => u !== userId)!);
  }

  private async owners(ids: string[]): Promise<Map<string, FriendUser>> {
    const [people, photos] = await Promise.all([this.profiles.find({ userId: { $in: ids } }), this.photos.approvedUrls(ids)]);
    return new Map(people.map((p) => [p.userId, { id: p.id, username: p.display ?? p.username, photoUrl: photos.get(p.userId) ?? null }]));
  }

  private async foodsOf(docs: DietDocument[]): Promise<Map<string, FoodDoc & { id: string }>> {
    const ids = [...new Set(docs.flatMap((d) => d.meals.flatMap((m) => m.items.map((i) => i.foodId))))].filter((i) => isValidObjectId(i));
    const found = await this.foods.find({ _id: { $in: ids } });
    return new Map(found.map((f) => [String(f.id), f as FoodDoc & { id: string }]));
  }

  async list(userId: string): Promise<SharedDietSummary[]> {
    const friends = await this.friendIds(userId);
    if (friends.length === 0) return [];
    const [docs, mine, owners] = await Promise.all([
      this.diets.find({ userId: { $in: friends }, shared: true }).sort({ sharedAt: -1 }).limit(LIMIT),
      this.profiles.findOne({ userId }),
      this.owners(friends),
    ]);
    const foods = await this.foodsOf(docs);
    const seen = mine?.trainingsSeenAt?.getTime() ?? 0;
    return docs.flatMap((d) => {
      const owner = owners.get(d.userId);
      if (!owner) return [];
      const total = dietMacros({ meals: d.meals.map((m) => ({ id: String((m as { id?: string }).id), name: m.name, time: m.time, items: m.items })) }, foods);
      return [{ id: d.id, owner, name: d.name, kcal: total.kcal, protein: total.protein, carbs: total.carbs, fat: total.fat, meals: d.meals.length, isNew: (d.sharedAt?.getTime() ?? 0) > seen }];
    });
  }

  /** Cuántas hay nuevas desde la última vez que se miró (para el punto de aviso de la pestaña). */
  async countNew(friendIds: string[], seenAt?: Date): Promise<number> {
    if (friendIds.length === 0) return 0;
    return this.diets.countDocuments({ userId: { $in: friendIds }, shared: true, ...(seenAt ? { sharedAt: { $gt: seenAt } } : {}) });
  }

  /** La dieta compartida, solo si es de un amigo y sigue compartida. */
  private async visible(userId: string, id: string): Promise<DietDocument> {
    const doc = isValidObjectId(id) ? await this.diets.findOne({ _id: id, shared: true }) : null;
    if (!doc || !(await this.friendIds(userId)).includes(doc.userId)) throw new NotFoundException("Esa dieta ya no está compartida");
    return doc;
  }

  async view(userId: string, id: string): Promise<SharedDietView> {
    const doc = await this.visible(userId, id);
    const [owners, foods] = await Promise.all([this.owners([doc.userId]), this.foodsOf([doc])]);
    const owner = owners.get(doc.userId);
    if (!owner) throw new NotFoundException("Esa dieta ya no está compartida");
    const meals = [...doc.meals].sort((a, b) => a.time.localeCompare(b.time)).map((m) => ({ id: String((m as { id?: string }).id), name: m.name, time: m.time, items: m.items }));
    const total = dietMacros({ meals }, foods);
    return {
      id: doc.id,
      owner,
      name: doc.name,
      goal: doc.goal,
      totals: { kcal: total.kcal, protein: total.protein, carbs: total.carbs, fat: total.fat },
      meals: meals.map((m) => ({
        name: m.name,
        time: m.time,
        kcal: mealMacros(m, foods).kcal,
        items: m.items.flatMap((i) => {
          const food = foods.get(i.foodId);
          // Un alimento que ya no existe se omite (no hay con qué calcularlo).
          return food ? [{ name: food.name, grams: i.grams, kcal: foodMacros(food, i.grams).kcal }] : [];
        }),
      })),
    };
  }

  /** Para quien guarda: el alimento del catálogo base tal cual; uno que creó el amigo, el que ya tenga con ese nombre o una copia. */
  private async foodFor(userId: string, food: FoodDoc & { id: string }): Promise<string> {
    if (food.ownerId === null) return String(food.id);
    const own = await this.foods.findOne({ nameKey: food.nameKey, ownerId: { $in: [null, userId] } });
    if (own) return String(own.id);
    try {
      const created = await this.foods.create({
        name: food.name,
        nameKey: food.nameKey,
        category: food.category,
        kcal: food.kcal,
        protein: food.protein,
        carbs: food.carbs,
        fat: food.fat,
        portions: food.portions,
        ownerId: userId,
      });
      return String(created.id);
    } catch (error) {
      // Carrera con otra petición igual: el índice único lo impide y se usa el que ya está.
      if ((error as { code?: number } | null)?.code === 11000) {
        const winner = await this.foods.findOne({ nameKey: food.nameKey, ownerId: { $in: [null, userId] } });
        if (winner) return String(winner.id);
      }
      throw error;
    }
  }

  async save(userId: string, id: string, { startDate }: SaveSharedTraining): Promise<Diet> {
    const doc = await this.visible(userId, id);
    if ((await this.diets.countDocuments({ userId })) >= MAX_OWNED) throw new BadRequestException(`Ya tienes ${MAX_OWNED} dietas: borra alguna antes de guardar otra`);
    const foods = await this.foodsOf([doc]);
    const mapped = new Map<string, string>();
    for (const [foodId, food] of foods) mapped.set(foodId, await this.foodFor(userId, food));
    const meals: CreateMeal[] = doc.meals.map((m) => ({
      name: m.name,
      time: m.time,
      items: m.items.flatMap((i) => (mapped.has(i.foodId) ? [{ foodId: mapped.get(i.foodId) as string, grams: i.grams }] : [])),
    }));
    return this.dietsService.createWithMeals(userId, { name: doc.name, goal: doc.goal, startDate }, meals);
  }
}
