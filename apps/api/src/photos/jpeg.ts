/** Lado mínimo y máximo (px) por defecto, el de una foto de perfil: el móvil la deja en 512. */
const MIN_SIDE = 64;
const MAX_SIDE = 1024;

export interface CleanJpeg {
  bytes: Buffer;
  width: number;
  height: number;
}

/**
 * Comprueba que los bytes son un JPEG de verdad (estructura, medidas razonables y final correcto) y devuelve una copia
 * SIN metadatos: se quitan los segmentos APP1…APP15 (EXIF con ubicación, XMP, ICC…) y los comentarios. No vuelve a
 * codificar la imagen. Devuelve `null` si no es un JPEG válido.
 */
export function sanitizeJpeg(bytes: Buffer): Buffer | null {
  return sanitizeJpegSized(bytes, MAX_SIDE)?.bytes ?? null;
}

/** Igual que `sanitizeJpeg` pero con otro lado máximo, y devuelve también las medidas. */
export function sanitizeJpegSized(bytes: Buffer, maxSide: number): CleanJpeg | null {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;
  const parts: Buffer[] = [bytes.subarray(0, 2)];
  let i = 2;
  let size: { width: number; height: number } | null = null;
  while (i < bytes.length) {
    if (bytes[i] !== 0xff) return null;
    while (bytes[i + 1] === 0xff) i += 1; // relleno
    const marker = bytes[i + 1];
    if (marker === undefined) return null;
    // Sin longitud: SOI, TEM y los reinicios.
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd8)) {
      parts.push(bytes.subarray(i, i + 2));
      i += 2;
      continue;
    }
    if (marker === 0xd9) return null; // fin antes de la imagen
    if (marker === 0xda) {
      // Empieza la imagen: el resto se copia tal cual y debe acabar en EOI.
      if (!size || bytes[bytes.length - 2] !== 0xff || bytes[bytes.length - 1] !== 0xd9) return null;
      if (size.width < MIN_SIDE || size.height < MIN_SIDE || size.width > maxSide || size.height > maxSide) return null;
      parts.push(bytes.subarray(i));
      return { bytes: Buffer.concat(parts), width: size.width, height: size.height };
    }
    if (i + 4 > bytes.length) return null;
    const length = bytes.readUInt16BE(i + 2);
    if (length < 2 || i + 2 + length > bytes.length) return null;
    const segment = bytes.subarray(i, i + 2 + length);
    if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
      if (length < 8) return null;
      size = { height: segment.readUInt16BE(5), width: segment.readUInt16BE(7) };
    }
    const metadata = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!metadata) parts.push(segment);
    i += 2 + length;
  }
  return null;
}
