// FORTIXAM — compresión de la foto antes de guardarla (F13.4).
//
// Una foto de cámara pesa 3–8 MB. Guardarla tal cual en IndexedDB llenaría el
// móvil en pocas semanas. Aquí se decodifica, se encaja en 1280 px de lado y
// se re-codifica en JPEG al 72 %: el resultado ronda 100–300 KB y se ve bien
// en pantalla. No se sube a ningún sitio: el `data:` URL se queda en el
// dispositivo.

import {
  estimateDataUrlBytes,
  fitWithin,
  MAX_PHOTO_EDGE,
  MAX_PHOTO_SOURCE_BYTES,
  PHOTO_JPEG_QUALITY,
} from "./progress-photos";

export interface CompressedPhoto {
  dataUrl: string;
  width: number;
  height: number;
  bytes: number;
}

function assertReadableImage(file: File): void {
  const type = (file.type || "").toLowerCase();
  if (type && !type.startsWith("image/")) {
    throw new Error("Ese archivo no es una imagen.");
  }
  if (file.size > MAX_PHOTO_SOURCE_BYTES) {
    throw new Error("La foto pesa más de 25 MB. Elige otra o hazla desde la cámara.");
  }
}

async function loadBitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      // Navegadores antiguos sin la opción: se intenta sin ella.
      return await createImageBitmap(file);
    }
  }

  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    return image;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function sourceSize(source: ImageBitmap | HTMLImageElement): { width: number; height: number } {
  if (source instanceof HTMLImageElement) {
    return { width: source.naturalWidth, height: source.naturalHeight };
  }
  return { width: source.width, height: source.height };
}

/**
 * Decodifica y comprime la imagen elegida. Lanza un error en español si el
 * archivo no se puede leer (por ejemplo, un HEIC que el WebView no entiende).
 */
export async function compressPhotoFile(file: File): Promise<CompressedPhoto> {
  assertReadableImage(file);

  let source: ImageBitmap | HTMLImageElement;
  try {
    source = await loadBitmap(file);
  } catch {
    throw new Error("No se pudo leer la imagen. Prueba con una foto en JPG o PNG.");
  }

  try {
    const original = sourceSize(source);
    if (original.width < 1 || original.height < 1) {
      throw new Error("La imagen no tiene tamaño.");
    }

    const target = fitWithin(original.width, original.height, MAX_PHOTO_EDGE);
    const canvas = document.createElement("canvas");
    canvas.width = target.width;
    canvas.height = target.height;

    const context = canvas.getContext("2d");
    if (!context) throw new Error("El móvil no pudo preparar la imagen.");

    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    // JPEG no guarda transparencia: sin fondo, un PNG con alfa saldría negro.
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, target.width, target.height);
    context.drawImage(source as CanvasImageSource, 0, 0, target.width, target.height);

    const dataUrl = canvas.toDataURL("image/jpeg", PHOTO_JPEG_QUALITY);
    if (!dataUrl.startsWith("data:image/jpeg")) {
      throw new Error("El móvil no pudo comprimir la imagen.");
    }

    return {
      dataUrl,
      width: target.width,
      height: target.height,
      bytes: estimateDataUrlBytes(dataUrl),
    };
  } finally {
    if (typeof ImageBitmap !== "undefined" && source instanceof ImageBitmap) {
      source.close();
    }
  }
}
