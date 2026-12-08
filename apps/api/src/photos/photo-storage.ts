import { CopyObjectCommand, DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Injectable } from "@nestjs/common";

/** Los enlaces se firman con la hora en punto y duran dos horas: dentro de una hora el enlace es el mismo (el navegador lo guarda). */
const LINK_WINDOW_MS = 60 * 60 * 1000;
const LINK_SECONDS = 2 * 60 * 60;

/**
 * Dónde viven las fotos: un bucket de S3 privado y cifrado en la UE. Nadie las lee sin un enlace firmado que caduca.
 * Sin `PHOTOS_BUCKET` (desarrollo y pruebas) se guardan en memoria y el «enlace» es la propia imagen.
 */
@Injectable()
export class PhotoStorage {
  private s3?: S3Client;
  private readonly bucket = process.env.PHOTOS_BUCKET;
  private readonly memory = new Map<string, Buffer>();

  constructor() {
    // En producción sin bucket las fotos se perderían al reiniciar: mejor no arrancar.
    if (process.env.NODE_ENV === "production" && !this.bucket) throw new Error("Falta PHOTOS_BUCKET");
  }

  private client(): S3Client {
    return (this.s3 ??= new S3Client({ region: process.env.AWS_REGION ?? "eu-west-1" }));
  }

  async put(key: string, bytes: Buffer, contentType = "image/jpeg", cacheControl = "private, max-age=3600"): Promise<void> {
    if (!this.bucket) {
      this.memory.set(key, bytes);
      return;
    }
    await this.client().send(
      new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: bytes, ContentType: contentType, CacheControl: cacheControl }),
    );
  }

  /** Los bytes de un archivo guardado (para volver a mostrárselo a la IA), o null si ya no está. */
  async read(key: string): Promise<Buffer | null> {
    if (!this.bucket) return this.memory.get(key) ?? null;
    try {
      const out = await this.client().send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
      return out.Body ? Buffer.from(await out.Body.transformToByteArray()) : null;
    } catch {
      return null;
    }
  }

  async remove(key: string): Promise<void> {
    if (!this.bucket) {
      this.memory.delete(key);
      return;
    }
    await this.client().send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }

  /** Una copia del objeto con otra clave (por ejemplo, la foto denunciada, que no debe caducar con el chat). */
  async copy(from: string, to: string): Promise<void> {
    if (!this.bucket) {
      const bytes = this.memory.get(from);
      if (bytes) this.memory.set(to, bytes);
      return;
    }
    await this.client().send(new CopyObjectCommand({ Bucket: this.bucket, CopySource: `${this.bucket}/${from}`, Key: to }));
  }

  /** `brief`: un enlace de un par de minutos, para las fotos de un solo vistazo (no el de una hora de las demás). */
  async url(key: string, brief = false): Promise<string> {
    if (!this.bucket) {
      const bytes = this.memory.get(key);
      return `data:image/jpeg;base64,${bytes ? bytes.toString("base64") : ""}`;
    }
    if (brief) return getSignedUrl(this.client(), new GetObjectCommand({ Bucket: this.bucket, Key: key }), { expiresIn: 120 });
    const signingDate = new Date(Math.floor(Date.now() / LINK_WINDOW_MS) * LINK_WINDOW_MS);
    return getSignedUrl(this.client(), new GetObjectCommand({ Bucket: this.bucket, Key: key }), { expiresIn: LINK_SECONDS, signingDate });
  }
}
