import { Platform } from 'react-native';

import { PHOTO_MAX_BYTES } from '@trainer/shared';

/** Hoy solo en la web (PWA); en la app nativa irá con `expo-image-picker`. */
export const photoSupported = Platform.OS === 'web' && typeof document !== 'undefined';

const SIZE = 512;

/**
 * Deja elegir una foto, la recorta en cuadrado, la reduce a 512 px y la devuelve como JPEG en base64. Al volver a
 * dibujarla se pierden los datos ocultos de la foto original (ubicación, fecha, modelo del móvil). `null` si se cancela.
 */
export function pickPhoto(): Promise<string | null> {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    // En Safari de iPhone, un campo que no está en la página puede perderse antes de que se elija la foto y el
    // aviso de «foto elegida» nunca llega: se deja puesto (invisible) hasta terminar.
    input.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;opacity:0;pointer-events:none';
    document.body.appendChild(input);
    const done = () => input.remove();
    input.onchange = () => {
      const file = input.files?.[0];
      done();
      if (!file) return resolve(null);
      toJpeg(file).then(resolve, reject);
    };
    input.oncancel = () => {
      done();
      resolve(null);
    };
    input.click();
  });
}

async function toJpeg(file: File): Promise<string> {
  // `from-image` respeta la rotación que guarda el móvil: sin ella, las fotos de iPhone salen tumbadas.
  const bitmap = await decode(file);
  const side = Math.min(bitmap.width, bitmap.height);
  const canvas = document.createElement('canvas');
  canvas.width = SIZE;
  canvas.height = SIZE;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('No se ha podido preparar la foto');
  context.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, SIZE, SIZE);
  bitmap.close();
  // Si pesa demasiado, se baja la calidad hasta que quepa.
  for (const quality of [0.85, 0.7, 0.55, 0.4]) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', quality));
    if (blob && blob.size <= PHOTO_MAX_BYTES) return toBase64(blob);
  }
  throw new Error('La foto pesa demasiado');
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

function toBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error('No se ha podido leer la foto'));
    reader.readAsDataURL(blob);
  });
}
