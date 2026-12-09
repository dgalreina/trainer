import { randomUUID } from "node:crypto";
import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { InjectModel } from "@nestjs/mongoose";
import {
  ageFromBirthDate,
  PHOTO_MAX_BYTES,
  STUDY_CONSENT_VERSION,
  STUDY_MAX_PHOTOS,
  STUDY_MAX_SIDE,
  STUDY_MIN_AGE,
  type StudyEligibility,
  type StudyOverview,
  type StudyPhoto,
  type UpdateStudyPhoto,
  type UploadStudyPhoto,
} from "@trainer/shared";
import { isValidObjectId, type Model } from "mongoose";
import { sanitizeJpegSized } from "../photos/jpeg.js";
import { PhotoStorage } from "../photos/photo-storage.js";
import { ProfileService } from "../profile/profile.service.js";
import { WeightDoc } from "../weights/weight.schema.js";
import { StudyComparisonService } from "./study-comparison.service.js";
import { StudyConsentDoc, StudyPhotoDoc, type StudyPhotoDocument } from "./study.schema.js";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Una pesada a más de esto de la foto ya no dice cuánto pesaba ese día. */
const WEIGHT_WINDOW_MS = 7 * DAY_MS;

/**
 * Las fotos del cuerpo. Toda consulta filtra por `userId`: no hay forma de pedir las de otra persona, ni desde
 * Amigos ni desde Admin. Ni los logs ni la base guardan la imagen.
 */
@Injectable()
export class StudyService {
  constructor(
    @InjectModel(StudyPhotoDoc.name) private readonly photos: Model<StudyPhotoDoc>,
    @InjectModel(StudyConsentDoc.name) private readonly consents: Model<StudyConsentDoc>,
    @InjectModel(WeightDoc.name) private readonly weights: Model<WeightDoc>,
    private readonly storage: PhotoStorage,
    private readonly profiles: ProfileService,
    private readonly comparisons: StudyComparisonService,
  ) {}

  async overview(userId: string): Promise<StudyOverview> {
    const [consent, eligibility, docs] = await Promise.all([
      this.hasConsent(userId),
      this.eligibility(userId),
      this.photos.find({ userId }).sort({ day: 1, createdAt: 1 }),
    ]);
    const weights = docs.length ? await this.weights.find({ userId }, { date: 1, weightKg: 1 }).lean() : [];
    const nearestWeight = (day: string): number | null => {
      const noon = Date.parse(`${day}T12:00:00Z`);
      let best: { gap: number; kg: number } | null = null;
      for (const w of weights) {
        const gap = Math.abs(w.date.getTime() - noon);
        if (gap <= WEIGHT_WINDOW_MS && (!best || gap < best.gap)) best = { gap, kg: w.weightKg };
      }
      return best?.kg ?? null;
    };
    return {
      consented: consent,
      eligibility,
      photos: await Promise.all(docs.map((doc) => this.toPhoto(doc, nearestWeight(doc.day)))),
    };
  }

  async consent(userId: string): Promise<StudyOverview> {
    await this.requireAdult(userId);
    await this.consents.updateOne({ userId }, { $set: { userId, acceptedAt: new Date(), version: STUDY_CONSENT_VERSION } }, { upsert: true });
    return this.overview(userId);
  }

  async upload(userId: string, input: UploadStudyPhoto): Promise<StudyOverview> {
    await this.requireAdult(userId);
    if (!(await this.hasConsent(userId))) throw new ForbiddenException("Primero hay que aceptar que se guarden las fotos");
    // Un día de margen por las zonas horarias.
    if (Date.parse(input.day) > Date.now() + DAY_MS) throw new BadRequestException("La fecha de la foto no puede ser futura");
    if ((await this.photos.countDocuments({ userId })) >= STUDY_MAX_PHOTOS) {
      throw new BadRequestException("Has llegado al máximo de fotos. Borra alguna para subir otra.");
    }
    const clean = sanitizeJpegSized(Buffer.from(input.image, "base64"), STUDY_MAX_SIDE);
    if (!clean || clean.bytes.length > PHOTO_MAX_BYTES) throw new BadRequestException("La foto no es válida");

    const key = `study/${randomUUID()}.jpg`;
    // Primero la ficha: así nunca queda en el bucket una imagen que «Borrar todas» no pueda encontrar.
    const doc = await this.photos.create({ userId, pose: input.pose, day: input.day, key, width: clean.width, height: clean.height, crop: input.crop });
    try {
      // Sin caché: al borrarla no debe quedar copia en el navegador.
      await this.storage.put(key, clean.bytes, "image/jpeg", "private, no-store");
    } catch (error) {
      await doc.deleteOne();
      throw error;
    }
    // Si mientras se subía se borró todo (desde otro dispositivo), esta tampoco se queda.
    if (!(await this.photos.exists({ _id: doc._id })) || !(await this.hasConsent(userId))) {
      await this.storage.remove(key);
      await this.photos.deleteOne({ _id: doc._id });
    }
    return this.overview(userId);
  }

  async update(userId: string, id: string, changes: UpdateStudyPhoto): Promise<StudyOverview> {
    // Un día de margen por las zonas horarias, como al subir.
    if (changes.day && Date.parse(changes.day) > Date.now() + DAY_MS) throw new BadRequestException("La fecha de la foto no puede ser futura");
    const set: { crop?: UpdateStudyPhoto["crop"]; day?: string } = {};
    if (changes.crop) set.crop = changes.crop;
    if (changes.day) set.day = changes.day;
    const found = isValidObjectId(id) ? await this.photos.updateOne({ _id: id, userId }, { $set: set }) : null;
    if (!found?.matchedCount) throw new NotFoundException("Foto no encontrada");
    return this.overview(userId);
  }

  async remove(userId: string, id: string): Promise<StudyOverview> {
    const doc = isValidObjectId(id) ? await this.photos.findOne({ _id: id, userId }) : null;
    if (!doc) throw new NotFoundException("Foto no encontrada");
    // Primero la imagen: si fallara, la foto sigue a la vista y se puede volver a intentar.
    await this.storage.remove(doc.key);
    await doc.deleteOne();
    await this.comparisons.removeForPhoto(userId, doc.id);
    return this.overview(userId);
  }

  /** Borra todas las fotos y retira el consentimiento. */
  async removeAll(userId: string): Promise<StudyOverview> {
    await this.consents.deleteOne({ userId });
    for (const doc of await this.photos.find({ userId })) {
      await this.storage.remove(doc.key);
      await doc.deleteOne();
    }
    // Los análisis al final: uno que estuviera en marcha ya no encuentra sus fotos y no guarda nada.
    await this.comparisons.removeAll(userId);
    return this.overview(userId);
  }

  /** Ha aceptado la versión actual del texto (quien aceptó una anterior tiene que volver a hacerlo). */
  private async hasConsent(userId: string): Promise<boolean> {
    const consent = await this.consents.findOne({ userId }, { version: 1 }).lean();
    return Boolean(consent) && (consent?.version ?? 1) >= STUDY_CONSENT_VERSION;
  }

  private async eligibility(userId: string): Promise<StudyEligibility> {
    const { birthDate } = await this.profiles.get(userId);
    if (!birthDate) return "no_birthdate";
    return ageFromBirthDate(birthDate, new Date().toISOString().slice(0, 10)) >= STUDY_MIN_AGE ? "ok" : "underage";
  }

  private async requireAdult(userId: string): Promise<void> {
    const eligibility = await this.eligibility(userId);
    if (eligibility === "no_birthdate") throw new ForbiddenException("Pon tu fecha de nacimiento en Yo > Ficha técnica");
    if (eligibility === "underage") throw new ForbiddenException(`El estudio es solo para mayores de ${STUDY_MIN_AGE} años`);
  }

  private async toPhoto(doc: StudyPhotoDocument, weightKg: number | null): Promise<StudyPhoto> {
    return { id: doc.id, pose: doc.pose, day: doc.day, url: await this.storage.url(doc.key), width: doc.width, height: doc.height, crop: doc.crop ?? null, weightKg };
  }
}
