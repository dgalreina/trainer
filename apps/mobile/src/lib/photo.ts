import { Platform } from 'react-native';

import { PHOTO_MAX_BYTES } from '@trainer/shared';
import { tr } from '@/i18n';

/** Hoy solo en la web (PWA); en la app nativa irá con `expo-image-picker`. */
export const photoSupported = Platform.OS === 'web' && typeof document !== 'undefined';

/** Lado de la foto que se sube. */
const OUTPUT = 512;
/** Lado más largo con el que se trabaja al encuadrar: una foto de 12 Mpx no hace falta entera para sacar 512 px. */
const WORKING = 1600;

/** La foto elegida, ya con la rotación aplicada y reducida: lo que se encuadra y de lo que sale el recorte. */
export interface PickedPhoto {
  canvas: HTMLCanvasElement;
  /** Para enseñarla en pantalla. */
  url: string;
  width: number;
  height: number;
}

/** Deja elegir una foto. `null` si se cancela. */
export function pickFile(accept = 'image/*'): Promise<File | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    // En Safari de iPhone, un campo que no está en la página puede perderse antes de que se elija la foto y el
    // aviso de «foto elegida» nunca llega: se deja puesto (invisible) hasta terminar.
    input.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none';
    document.body.appendChild(input);
    input.onchange = () => {
      const file = input.files?.[0] ?? null;
      input.remove();
      resolve(file);
    };
    input.oncancel = () => {
      input.remove();
      resolve(null);
    };
    input.click();
  });
}

/** Con la rotación de la foto aplicada; si el navegador no admite esa opción, se carga como imagen normal (que ya la respeta). */
async function decode(file: File): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = url;
      await image.decode();
      return await createImageBitmap(image);
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

/** Abre la foto y la deja lista para encuadrarla. */
export async function openPhoto(file: File): Promise<PickedPhoto> {
  const bitmap = await decode(file);
  const scale = Math.min(1, WORKING / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  if (!context) throw new Error(tr().photo.couldnTPrepareThe);
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return { canvas, url: canvas.toDataURL('image/jpeg', 0.9), width, height };
}

/**
 * Recorta de la foto el cuadrado que se ha encuadrado (`x`, `y` y `side`, en píxeles de la foto de trabajo), lo reduce
 * a 512 px y lo devuelve como JPEG en base64. Al volver a dibujarla se pierden los datos ocultos del original
 * (ubicación, fecha, modelo del móvil).
 */
export async function cropPhoto(photo: PickedPhoto, x: number, y: number, side: number): Promise<string> {
  const out = document.createElement('canvas');
  out.width = OUTPUT;
  out.height = OUTPUT;
  const context = out.getContext('2d');
  if (!context) throw new Error(tr().photo.couldnTPrepareThe);
  context.drawImage(photo.canvas, x, y, side, side, 0, 0, OUTPUT, OUTPUT);
  // Si pesa demasiado, se baja la calidad hasta que quepa.
  for (const quality of [0.85, 0.7, 0.55, 0.4]) {
    const blob = await new Promise<Blob | null>((done) => out.toBlob(done, 'image/jpeg', quality));
    if (blob && blob.size <= PHOTO_MAX_BYTES) return toBase64(blob);
  }
  throw new Error(tr().photo.thePhotoIsToo);
}

/** Una foto lista para mandar por un chat: reducida (sin recortar), sin metadatos y como mucho de `PHOTO_MAX_BYTES`. */
export interface ChatPhoto {
  image: string;
  width: number;
  height: number;
  /** Para enseñarla antes de enviarla. */
  url: string;
}

/** Lado más largo con el que se empieza; si pesa demasiado, se va reduciendo. */
const CHAT_SIDE = 1280;

export async function chatPhoto(file: File, limits: { maxSide?: number; maxBytes?: number } = {}): Promise<ChatPhoto> {
  const maxSide = limits.maxSide ?? CHAT_SIDE;
  const maxBytes = limits.maxBytes ?? PHOTO_MAX_BYTES;
  const bitmap = await decode(file);
  try {
    for (let side = Math.min(maxSide, Math.max(bitmap.width, bitmap.height)); side >= 480; side = Math.round(side * 0.8)) {
      const scale = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
      const width = Math.max(1, Math.round(bitmap.width * scale));
      const height = Math.max(1, Math.round(bitmap.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d');
      if (!context) throw new Error(tr().photo.couldnTPrepareThe);
      context.drawImage(bitmap, 0, 0, width, height);
      for (const quality of [0.8, 0.7, 0.6, 0.5]) {
        const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));
        if (blob && blob.size <= maxBytes) {
          const image = await toBase64(blob);
          return { image, width, height, url: `data:image/jpeg;base64,${image}` };
        }
      }
    }
  } finally {
    bitmap.close();
  }
  throw new Error(tr().photo.thePhotoIsToo);
}

/** Un archivo (un PDF, por ejemplo) como base64. */
export const fileToBase64 = (file: Blob): Promise<string> => toBase64(file);

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error(tr().photo.couldnTReadThe));
    reader.readAsDataURL(blob);
  });
}
