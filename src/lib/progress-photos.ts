// FORTIXAM — fotos de progreso (F13.4).
//
// El peso dice una parte y el espejo la otra: aquí se guarda una foto por
// fecha en el propio dispositivo (IndexedDB), sin subir nada a ningún
// servidor. Las fotos viajan comprimidas en un `data:` URL — máximo 1280 px
// de lado y JPEG al 72 % — para que una foto de móvil pase de varios MB a
// unas decenas o cientos de KB.
//
// La base va aparte de `fortixam-db-v8` a propósito: las fotos son locales,
// no entran en la sincronización ni en la copia de seguridad, así que no
// necesitan `version`/`modifiedAt`/`deleted` ni acabar en la cola de sync.

import Dexie, { type Table } from "dexie";
import { getActiveUserId } from "./auth";

export const MAX_PHOTO_EDGE = 1280;
export const PHOTO_JPEG_QUALITY = 0.72;
export const MAX_PHOTO_SOURCE_BYTES = 25 * 1024 * 1024;
export const MIN_PHOTO_WEIGHT_KG = 20;
export const MAX_PHOTO_WEIGHT_KG = 300;

export interface ProgressPhoto {
  id: string;
  ownerUserId: string;
  /** Fecha de la foto, `YYYY-MM-DD` (hora local del dispositivo). */
  date: string;
  /** Momento en que se guardó, para desempatar dos fotos del mismo día. */
  createdAt: string;
  /** JPEG comprimido listo para pintar. */
  dataUrl: string;
  width: number;
  height: number;
  /** Bytes aproximados que ocupa el `data:` URL. */
  bytes: number;
  /** Peso del día si se conocía al guardarla; si no, `null`. */
  weightKg: number | null;
}

export interface PhotoComparison {
  earlier: ProgressPhoto;
  later: ProgressPhoto;
  days: number;
  weightFrom: number | null;
  weightTo: number | null;
  weightDelta: number | null;
}

// =========================================================
// Helpers puros (sin IndexedDB, fáciles de probar)
// =========================================================

/** Tamaño que ocupa la carga base64 de un `data:` URL. */
export function estimateDataUrlBytes(dataUrl: string): number {
  const comma = dataUrl.indexOf(",");
  if (comma < 0) return 0;
  const payload = dataUrl.slice(comma + 1);
  if (!payload) return 0;
  const padding = payload.endsWith("==") ? 2 : payload.endsWith("=") ? 1 : 0;
  return Math.max(0, Math.floor((payload.length * 3) / 4) - padding);
}

/** Encaja una imagen dentro de un cuadrado de `maxEdge` sin deformarla. */
export function fitWithin(
  width: number,
  height: number,
  maxEdge: number = MAX_PHOTO_EDGE,
): { width: number; height: number } {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  const edge = Math.max(w, h);
  if (!Number.isFinite(edge) || edge <= maxEdge) return { width: w, height: h };
  const scale = maxEdge / edge;
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

const MONTHS_ES = [
  "ene", "feb", "mar", "abr", "may", "jun",
  "jul", "ago", "sep", "oct", "nov", "dic",
];

/** `2026-12-14` → `14 dic 2026`. Formato fijo, sin depender del ICU del móvil. */
export function formatPhotoDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  const [, year, month, day] = match;
  const monthIndex = Number(month) - 1;
  if (monthIndex < 0 || monthIndex > 11) return iso;
  return `${Number(day)} ${MONTHS_ES[monthIndex]} ${year}`;
}

/** `412 KB`, `1,4 MB`: tamaño legible con coma decimal española. */
export function formatPhotoBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 KB";
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.round(kb)} KB`;
  return `${(kb / 1024).toFixed(1).replace(".", ",")} MB`;
}

/** Fecha local de hoy en `YYYY-MM-DD` (no UTC: un pesaje de las 23:00 es de hoy). */
export function todayIso(now: Date = new Date()): string {
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Valida una fecha de calendario real (2026-02-30 no cuela). */
export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function isoToUtcMs(iso: string): number {
  const [year, month, day] = iso.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

/** Días de calendario entre dos fechas (later − earlier). */
export function daysBetweenIso(earlier: string, later: string): number {
  if (!isValidIsoDate(earlier) || !isValidIsoDate(later)) return 0;
  return Math.round((isoToUtcMs(later) - isoToUtcMs(earlier)) / 86_400_000);
}

/** Más recientes primero; a igual fecha, la guardada después. */
export function sortProgressPhotos(photos: ProgressPhoto[]): ProgressPhoto[] {
  return [...photos].sort((a, b) => {
    const byDate = b.date.localeCompare(a.date);
    if (byDate !== 0) return byDate;
    return b.createdAt.localeCompare(a.createdAt);
  });
}

/**
 * Pareja que se enseña al abrir el comparador: la foto más antigua contra la
 * más reciente. Es la comparación con más recorrido y no obliga a elegir nada.
 */
export function defaultComparisonIds(
  photos: ProgressPhoto[],
): [string | null, string | null] {
  const ordered = [...photos].sort((a, b) => {
    const byDate = a.date.localeCompare(b.date);
    if (byDate !== 0) return byDate;
    return a.createdAt.localeCompare(b.createdAt);
  });
  if (ordered.length === 0) return [null, null];
  if (ordered.length === 1) return [ordered[0].id, null];
  return [ordered[0].id, ordered[ordered.length - 1].id];
}

/** Último peso conocido por fecha (la lista de pesajes viene de más nuevo a más viejo). */
export function photoWeightByDate(
  weights: Array<{ date: string; weight: number }>,
): Map<string, number> {
  const byDate = new Map<string, number>();
  for (const entry of weights) {
    if (!Number.isFinite(entry.weight)) continue;
    if (!byDate.has(entry.date)) byDate.set(entry.date, entry.weight);
  }
  return byDate;
}

function resolvePhotoWeight(
  photo: ProgressPhoto,
  weightByDate: Map<string, number>,
): number | null {
  if (photo.weightKg !== null && Number.isFinite(photo.weightKg)) return photo.weightKg;
  const fromEntries = weightByDate.get(photo.date);
  return fromEntries !== undefined && Number.isFinite(fromEntries) ? fromEntries : null;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Compara dos fotos en orden cronológico, usando el peso guardado con la foto
 * y, si no lo hay, el pesaje de ese mismo día. Sin ninguno de los dos no se
 * inventa la diferencia: `weightDelta` queda en `null`.
 */
export function compareProgressPhotos(
  a: ProgressPhoto,
  b: ProgressPhoto,
  weightByDate: Map<string, number> = new Map(),
): PhotoComparison | null {
  if (!a || !b || a.id === b.id) return null;

  const [earlier, later] =
    a.date < b.date || (a.date === b.date && a.createdAt <= b.createdAt)
      ? [a, b]
      : [b, a];

  const weightFrom = resolvePhotoWeight(earlier, weightByDate);
  const weightTo = resolvePhotoWeight(later, weightByDate);
  const weightDelta =
    weightFrom !== null && weightTo !== null ? round1(weightTo - weightFrom) : null;

  return {
    earlier,
    later,
    days: daysBetweenIso(earlier.date, later.date),
    weightFrom,
    weightTo,
    weightDelta,
  };
}

/** `+3,4` / `−2,1` / `0,0` con el signo menos tipográfico que usa la app. */
export function formatWeightDelta(delta: number): string {
  const rounded = round1(delta);
  if (rounded === 0) return "0,0";
  const abs = Math.abs(rounded).toFixed(1).replace(".", ",");
  return `${rounded > 0 ? "+" : "−"}${abs}`;
}

// =========================================================
// Almacén local (IndexedDB, solo dispositivo)
// =========================================================

class ProgressPhotosDatabase extends Dexie {
  photos!: Table<ProgressPhoto, string>;

  constructor() {
    super("fortixam-progress-photos");
    this.version(1).stores({
      photos: "id, ownerUserId, date, createdAt, [ownerUserId+date]",
    });
  }
}

let photosDb: ProgressPhotosDatabase | null = null;

function getPhotosDb(): ProgressPhotosDatabase {
  if (!photosDb) photosDb = new ProgressPhotosDatabase();
  return photosDb;
}

function resolveOwner(ownerUserId?: string | null): string {
  return ownerUserId || getActiveUserId() || "xam-seed-id";
}

/** Fotos del usuario, de la más reciente a la más antigua. */
export async function listProgressPhotos(
  ownerUserId?: string | null,
): Promise<ProgressPhoto[]> {
  const owner = resolveOwner(ownerUserId);
  try {
    const rows = await getPhotosDb().photos.where("ownerUserId").equals(owner).toArray();
    return sortProgressPhotos(rows);
  } catch (error) {
    console.error("Error leyendo las fotos de progreso:", error);
    return [];
  }
}

export interface SaveProgressPhotoInput {
  ownerUserId?: string | null;
  date: string;
  dataUrl: string;
  width: number;
  height: number;
  bytes?: number;
  weightKg?: number | null;
}

/**
 * Guarda la foto de una fecha. Hay una foto por día: si ya existía, se
 * sustituye (así el comparador no enseña dos fotos del mismo día).
 */
export async function saveProgressPhoto(
  input: SaveProgressPhotoInput,
): Promise<{ photo: ProgressPhoto; replaced: boolean }> {
  if (!isValidIsoDate(input.date)) throw new Error("La fecha de la foto no es válida.");
  if (!input.dataUrl.startsWith("data:image/")) {
    throw new Error("La foto no se pudo preparar.");
  }
  if (
    input.weightKg !== undefined &&
    input.weightKg !== null &&
    (!Number.isFinite(input.weightKg) ||
      input.weightKg < MIN_PHOTO_WEIGHT_KG ||
      input.weightKg > MAX_PHOTO_WEIGHT_KG)
  ) {
    throw new Error(`El peso debe estar entre ${MIN_PHOTO_WEIGHT_KG} y ${MAX_PHOTO_WEIGHT_KG} kg.`);
  }

  const owner = resolveOwner(input.ownerUserId);
  const database = getPhotosDb();
  const photo: ProgressPhoto = {
    id: `photo_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    ownerUserId: owner,
    date: input.date,
    createdAt: new Date().toISOString(),
    dataUrl: input.dataUrl,
    width: Math.max(1, Math.round(input.width)),
    height: Math.max(1, Math.round(input.height)),
    bytes: input.bytes ?? estimateDataUrlBytes(input.dataUrl),
    weightKg: input.weightKg ?? null,
  };

  const replaced = await database.transaction("rw", database.photos, async () => {
    const existing = await database.photos
      .where("[ownerUserId+date]")
      .equals([owner, photo.date])
      .toArray();
    if (existing.length > 0) {
      await database.photos.bulkDelete(existing.map((row) => row.id));
    }
    await database.photos.put(photo);
    return existing.length > 0;
  });

  return { photo, replaced };
}

/** Borra la foto de verdad: no deja lápida ni copia, el espacio se libera. */
export async function deleteProgressPhoto(id: string): Promise<void> {
  await getPhotosDb().photos.delete(id);
}

/** Cuántas fotos hay y cuánto ocupan en el dispositivo. */
export async function progressPhotoStorage(
  ownerUserId?: string | null,
): Promise<{ count: number; bytes: number }> {
  const photos = await listProgressPhotos(ownerUserId);
  return {
    count: photos.length,
    bytes: photos.reduce((total, photo) => total + photo.bytes, 0),
  };
}
