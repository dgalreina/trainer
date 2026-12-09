import { Prop, Schema, SchemaFactory } from "@nestjs/mongoose";
import { NEARBY_EXPIRE_DAYS } from "@trainer/shared";
import type { HydratedDocument } from "mongoose";

/** Quién es cada uno de cara a los demás: solo existe cuando se pone un nombre de usuario. */
@Schema({ timestamps: true, collection: "social_profiles" })
export class SocialProfileDoc {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  @Prop({ type: String, required: true, unique: true })
  username!: string;

  /** Qué dicen sus avisos de mensajes: `full` (con el texto), `name` (quién escribe; por defecto) o `none` (nada). */
  @Prop({ type: String, enum: ["full", "name", "none"] })
  pushContent?: "full" | "name" | "none";

  /** Confirmaciones de lectura: envía y ve los ticks de lectura. Sin valor = encendido. */
  @Prop({ type: Boolean })
  receipts?: boolean;

  /** Aparece en los rankings de sus amigos (y ve los suyos). Apagado por defecto. */
  @Prop({ type: Boolean, default: false })
  rankings?: boolean;

  /** La última vez que miró lo compartido por sus amigos (entrenamientos y dietas), para el aviso de novedades. */
  @Prop({ type: Date })
  trainingsSeenAt?: Date;

  /** El nombre con las mayúsculas que eligió la persona; `username` (minúsculas) es el que cuenta para ser único. Los antiguos no lo tienen. */
  @Prop({ type: String })
  display?: string;

  /** Su cuenta est� pendiente de borrado: para los dem�s no existe (ver el filtro de abajo). */
  @Prop({ type: Boolean })
  hidden?: boolean;
}

export type SocialProfileDocument = HydratedDocument<SocialProfileDoc>;
export const SocialProfileSchema = SchemaFactory.createForClass(SocialProfileDoc);
// Por defecto ninguna consulta ve los perfiles ocultos (cuentas pendientes de borrado): as� no hay que acordarse en cada
// sitio. Solo con la opci�n `withHidden` se ven (el borrado de la cuenta).
SocialProfileSchema.pre(["find", "findOne", "countDocuments"], function () {
  if (!this.getOptions().withHidden) this.where({ hidden: { $ne: true } });
});

/**
 * Dónde estaba cada persona la última vez que abrió la app, SOLO si activó «Personas cerca». Nunca la posición exacta:
 * se redondea a una cuadrícula de ~1 km antes de guardarla. Caduca sola (índice TTL) y se borra al desactivarlo.
 */
@Schema({ collection: "social_locations" })
export class SocialLocationDoc {
  @Prop({ type: String, required: true, unique: true })
  userId!: string;

  /** Punto GeoJSON (`[lon, lat]`) ya redondeado; con índice 2dsphere para buscar por cercanía. */
  @Prop({ type: Object, required: true })
  location!: { type: "Point"; coordinates: [number, number] };

  @Prop({ type: Date, required: true })
  updatedAt!: Date;
}

export type SocialLocationDocument = HydratedDocument<SocialLocationDoc>;
export const SocialLocationSchema = SchemaFactory.createForClass(SocialLocationDoc);
SocialLocationSchema.index({ location: "2dsphere" });
// Se borra sola pasados NEARBY_EXPIRE_DAYS sin actualizarse.
SocialLocationSchema.index({ updatedAt: 1 }, { expireAfterSeconds: NEARBY_EXPIRE_DAYS * 24 * 3600 });

export type FriendshipStatus = "pending" | "accepted" | "blocked";

/** La relación entre dos personas: una sola por pareja (`pair`), pida quien pida. */
@Schema({ timestamps: true, collection: "friendships" })
export class FriendshipDoc {
  /** Los dos userId ordenados y unidos: el índice único impide dos relaciones de la misma pareja. */
  @Prop({ type: String, required: true, unique: true })
  pair!: string;

  @Prop({ type: [String], required: true, index: true })
  users!: string[];

  @Prop({ type: String, enum: ["pending", "accepted", "blocked"], required: true })
  status!: FriendshipStatus;

  /** Quién envió la solicitud. */
  @Prop({ type: String, required: true })
  by!: string;

  /** Quién ha bloqueado: cada uno el suyo (pueden ser los dos), y solo él puede quitarlo. */
  @Prop({ type: [String], default: [] })
  blockedBy!: string[];

  /** Quién ha silenciado los avisos de esta conversación. */
  @Prop({ type: [String], default: [] })
  mutedBy?: string[];

  /** Hasta cuándo ha recibido cada uno los mensajes (su app contactó con el servidor): el segundo tick gris. */
  @Prop({ type: Object, default: {} })
  deliveredAt?: Record<string, Date>;

  /** Hasta cuándo ha leído cada uno el chat (userId → fecha del último mensaje visto). */
  @Prop({ type: Object, default: {} })
  readAt?: Record<string, Date>;

  createdAt!: Date;
}

export type FriendshipDocument = HydratedDocument<FriendshipDoc>;
export const FriendshipSchema = SchemaFactory.createForClass(FriendshipDoc);

/** Un mensaje entre dos amigos. Es privado: solo lo leen ellos, y no va en los registros del servidor. */
@Schema({ collection: "friend_messages" })
export class FriendMessageDoc {
  @Prop({ type: String, required: true })
  pair!: string;

  @Prop({ type: String, required: true })
  from!: string;

  // Vacío si el mensaje es solo una foto.
  @Prop({ type: String, default: "" })
  text!: string;

  /** La foto del mensaje (clave en el almacenamiento privado) y sus medidas. Se guarda 30 días. */
  @Prop({ type: String })
  imageKey?: string;

  @Prop({ type: Number })
  imageWidth?: number;

  @Prop({ type: Number })
  imageHeight?: number;

  /** Foto de un solo vistazo: quien la recibe la abre una vez (`openedAt`) y después se borra. */
  @Prop({ type: Boolean })
  viewOnce?: boolean;

  @Prop({ type: Date })
  openedAt?: Date;

  /** El identificador del envío que puso la app. */
  @Prop({ type: String, required: true })
  clientId!: string;

  /** El mensaje al que responde (su id), de la misma conversación. */
  @Prop({ type: String })
  replyTo?: string;

  /** Quién lo ha eliminado «para mí» (userId): deja de verlo solo esa persona. */
  @Prop({ type: [String], default: undefined })
  deletedFor?: string[];

  @Prop({ type: Date, required: true })
  createdAt!: Date;
}

export type FriendMessageDocument = HydratedDocument<FriendMessageDoc>;
export const FriendMessageSchema = SchemaFactory.createForClass(FriendMessageDoc);

/**
 * Denuncias de mensajes. Quien denuncia comparte el mensaje y un poco de contexto con el administrador (se guarda una
 * copia: el original puede borrarse). Solo las lee el administrador.
 */
@Schema({ timestamps: true, collection: "friend_reports" })
export class FriendReportDoc {
  @Prop({ type: String, required: true })
  reporterId!: string;

  @Prop({ type: String, required: true })
  reportedId!: string;

  @Prop({ type: String, required: true })
  messageId!: string;

  @Prop({ type: String, required: true })
  reason!: string;

  @Prop({ type: String, default: "" })
  text!: string;

  /** Si el mensaje era una foto: copia guardada para revisarla (fuera de la caducidad de 30 días del chat). */
  @Prop({ type: String })
  imageKey?: string;

  @Prop({ type: [{ who: String, text: String, _id: false }], default: [] })
  context!: { who: "reporter" | "reported"; text: string }[];

  @Prop({ type: String, enum: ["open", "done", "dismissed"], default: "open" })
  status!: "open" | "done" | "dismissed";

  createdAt!: Date;
}

export type FriendReportDocument = HydratedDocument<FriendReportDoc>;
export const FriendReportSchema = SchemaFactory.createForClass(FriendReportDoc);
// Una denuncia por persona y mensaje.
FriendReportSchema.index({ reporterId: 1, messageId: 1 }, { unique: true });
FriendMessageSchema.index({ pair: 1, createdAt: -1 });
FriendMessageSchema.index({ pair: 1, from: 1, clientId: 1 }, { unique: true });
