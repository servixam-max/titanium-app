// FORTIXAM — copia de seguridad de datos (F3.1).
//
// Todo lo que se puede decidir sin depender del WebView vive aquí, para
// probarlo sin móvil: la forma del archivo exportado, la lectura y validación
// de una copia, el nombre determinista del fichero, el resumen de restauración
// y la fusión de "última marca por ejercicio".
//
// El formato es el mismo que ya usaba la app (y que las copias antiguas
// respetan): { app, version, exportedAt, user, sessions, weights,
// lastExerciseWeights, routines }. Leer copias antiguas sigue funcionando
// aunque no traigan `lastExerciseWeights` ni `routines` (F15.1).

import type {
  Difficulty,
  EquipmentType,
  Exercise,
  MuscleCategory,
  Routine,
  WeightEntry,
  WorkoutSession,
} from "./types";
import {
  DIFFICULTIES,
  EQUIPMENT_TYPES,
  MUSCLE_CATEGORIES,
} from "./routine-transfer";

export const BACKUP_APP_ID = "FORTIXAM";

const DEFAULT_ROUTINE_COVER = "/images/exercises/classic_push_ups/screen.webp";
const ROUTINE_CATEGORY_TAGS = ["fuerza", "full_body", "hiit", "movilidad", "personalizado"] as const;

export interface BackupUserHeader {
  id?: string;
  username?: string;
  email?: string;
}

/** Lo que se escribe en el archivo .json. */
export interface SerializedBackup {
  app: typeof BACKUP_APP_ID;
  version: string;
  exportedAt: string;
  user: BackupUserHeader;
  sessions: WorkoutSession[];
  weights: WeightEntry[];
  lastExerciseWeights: Record<string, number>;
  /** Rutinas propias (constructor e importadas). Las copias antiguas no las traen. */
  routines: Routine[];
}

/** Lo que devuelve leer un archivo de copia (ya validado). */
export interface ParsedBackup {
  sessions: WorkoutSession[];
  weights: WeightEntry[];
  lastExerciseWeights: Record<string, number>;
  routines: Routine[];
  counts: {
    sessions: number;
    weights: number;
    lastWeights: number;
    routines: number;
  };
  exportedAt: string | null;
}

export type BackupParseErrorCode = "invalid-json" | "not-fortixam" | "empty";

export class BackupParseError extends Error {
  readonly code: BackupParseErrorCode;
  readonly userMessage: string;

  constructor(code: BackupParseErrorCode) {
    const userMessages: Record<BackupParseErrorCode, string> = {
      "invalid-json": "El archivo no es un JSON válido.",
      "not-fortixam": "El archivo no es una copia de seguridad de FORTIXAM.",
      empty: "La copia no contiene entrenamientos, pesajes ni rutinas.",
    };
    super(userMessages[code]);
    this.name = "BackupParseError";
    this.code = code;
    this.userMessage = userMessages[code];
  }
}

/** Construye el objeto que se serializa al exportar. Puro y determinista. */
export function buildBackupPayload(input: {
  version: string;
  user?: BackupUserHeader;
  sessions: WorkoutSession[];
  weights: WeightEntry[];
  lastExerciseWeights: Record<string, number>;
  routines?: Routine[];
  exportedAt?: string;
}): SerializedBackup {
  return {
    app: BACKUP_APP_ID,
    version: input.version,
    exportedAt: input.exportedAt ?? new Date().toISOString(),
    user: input.user ?? {},
    sessions: input.sessions ?? [],
    weights: input.weights ?? [],
    lastExerciseWeights: input.lastExerciseWeights ?? {},
    routines: input.routines ?? [],
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function asObjectArray(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isPlainObject);
}

/** Sesiones utilizables: objeto con `id` de texto (lo exige la base local). */
function asSessionArray(value: unknown): Record<string, unknown>[] {
  return asObjectArray(value).filter((s) => typeof s.id === "string" && s.id.length > 0);
}

/** Pesajes utilizables: objeto con `weight` numérico finito. */
function asWeightArray(value: unknown): Record<string, unknown>[] {
  return asObjectArray(value).filter(
    (w) => typeof w.weight === "number" && Number.isFinite(w.weight),
  );
}

function asWeightMap(value: unknown): Record<string, number> {
  if (!isPlainObject(value)) return {};
  const out: Record<string, number> = {};
  for (const [key, raw] of Object.entries(value)) {
    if (typeof raw === "number" && Number.isFinite(raw)) out[key] = raw;
  }
  return out;
}

/** Imagen utilizable: ruta local (`/…`) o https; cualquier otra cosa se ignora. */
function asImagePath(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return value.startsWith("/") || value.startsWith("https://") ? value : undefined;
}

/** Ejercicio de una rutina de la copia: solo lo que la app sabe pintar y usar. */
function asRoutineExercise(value: unknown, index: number): Exercise | null {
  if (!isPlainObject(value)) return null;
  const name = typeof value.name === "string" ? value.name.trim() : "";
  if (!name) return null;

  const sets =
    typeof value.sets === "number" && Number.isFinite(value.sets) ? Math.round(value.sets) : NaN;
  if (!Number.isFinite(sets) || sets < 1 || sets > 20) return null;

  const workSeconds =
    typeof value.workSeconds === "number" && Number.isFinite(value.workSeconds) && value.workSeconds > 0
      ? Math.round(value.workSeconds)
      : undefined;
  const reps = typeof value.reps === "string"
    ? value.reps.trim()
    : typeof value.reps === "number" && Number.isFinite(value.reps)
      ? String(Math.round(value.reps))
      : "";
  const cleanReps = reps || (workSeconds !== undefined ? `${workSeconds}s` : "");
  if (!cleanReps) return null;

  const rawRest =
    typeof value.restSeconds === "number" && Number.isFinite(value.restSeconds)
      ? Math.round(value.restSeconds)
      : 60;
  const restSeconds = Math.max(0, Math.min(600, rawRest));

  const equipment: EquipmentType = EQUIPMENT_TYPES.includes(value.equipment as EquipmentType)
    ? (value.equipment as EquipmentType)
    : "bodyweight";
  const category: MuscleCategory | undefined = MUSCLE_CATEGORIES.includes(
    value.category as MuscleCategory,
  )
    ? (value.category as MuscleCategory)
    : undefined;
  const difficulty: Difficulty | undefined = DIFFICULTIES.includes(value.difficulty as Difficulty)
    ? (value.difficulty as Difficulty)
    : undefined;
  const id = typeof value.id === "string" && value.id.trim() ? value.id : `backup-ex-${index + 1}`;
  const image = asImagePath(value.image);
  const description =
    typeof value.description === "string" ? value.description.trim().slice(0, 500) : undefined;
  const tempo = typeof value.tempo === "string" ? value.tempo.trim().slice(0, 40) : undefined;
  const supersetGroup =
    typeof value.supersetGroup === "string" && value.supersetGroup.trim()
      ? value.supersetGroup.trim()
      : undefined;

  return {
    id,
    name,
    sets,
    reps: cleanReps,
    restSeconds,
    equipment,
    ...(workSeconds !== undefined ? { workSeconds } : {}),
    ...(category ? { category } : {}),
    ...(difficulty ? { difficulty } : {}),
    ...(image ? { image } : {}),
    ...(description ? { description } : {}),
    ...(tempo ? { tempo } : {}),
    ...(supersetGroup ? { supersetGroup } : {}),
    ...(value.optional === true ? { optional: true } : {}),
  };
}

/**
 * Rutina propia utilizable de la copia: se conserva tal y como viajó (id,
 * título, ejercicios y presentación) para que al restaurarla quede igual en
 * «Mis Rutinas». Lo que no tenga forma de rutina se descarta sin romper la
 * restauración.
 */
function asRestorableRoutine(value: unknown): Routine | null {
  if (!isPlainObject(value)) return null;
  const id = typeof value.id === "string" ? value.id.trim() : "";
  if (!id) return null;
  const title = typeof value.title === "string" ? value.title.trim() : "";
  if (!title) return null;
  if (!Array.isArray(value.exercises)) return null;

  const exercises = value.exercises
    .map((exercise, index) => asRoutineExercise(exercise, index))
    .filter((exercise): exercise is Exercise => exercise !== null);
  if (exercises.length === 0) return null;

  const hiitCount = exercises.filter(
    (exercise) => exercise.workSeconds !== undefined || /^\d+\s*s$/i.test(exercise.reps),
  ).length;
  const type: "strength" | "hiit" =
    value.type === "hiit" || value.type === "strength"
      ? value.type
      : hiitCount > exercises.length / 2
        ? "hiit"
        : "strength";

  const difficulty: Difficulty = DIFFICULTIES.includes(value.difficulty as Difficulty)
    ? (value.difficulty as Difficulty)
    : type === "hiit"
      ? "Cardio HIIT"
      : "Intermedio";
  const duration =
    typeof value.duration === "string" && value.duration.trim() ? value.duration.trim() : "30 min";
  const subtitle =
    typeof value.subtitle === "string" && value.subtitle.trim()
      ? value.subtitle.trim()
      : `${exercises.length} ejercicios configurados a medida`;
  const equipment =
    typeof value.equipment === "string" && value.equipment.trim()
      ? value.equipment.trim()
      : "Personalizado";
  const coverImage =
    asImagePath(value.coverImage) ||
    exercises.find((exercise) => exercise.image)?.image ||
    DEFAULT_ROUTINE_COVER;
  const categoryTag = ROUTINE_CATEGORY_TAGS.includes(
    value.categoryTag as (typeof ROUTINE_CATEGORY_TAGS)[number],
  )
    ? (value.categoryTag as (typeof ROUTINE_CATEGORY_TAGS)[number])
    : "personalizado";
  const day = typeof value.day === "number" && Number.isFinite(value.day) ? Math.round(value.day) : 18;
  const createdAt =
    typeof value.createdAt === "string" && value.createdAt.trim() ? value.createdAt : undefined;

  return {
    id,
    day,
    title,
    subtitle,
    type,
    duration,
    difficulty,
    equipment,
    coverImage,
    categoryTag,
    exercises,
    ...(createdAt ? { createdAt } : {}),
  };
}

/** Rutinas utilizables de la copia; sin lista (copias antiguas) devuelve []. */
function asRoutineArray(value: unknown): Routine[] {
  if (!Array.isArray(value)) return [];
  const out: Routine[] = [];
  for (const item of value) {
    const routine = asRestorableRoutine(item);
    if (routine) out.push(routine);
  }
  return out;
}

/**
 * Huella del contenido de una rutina para no duplicarla al restaurar: mismo
 * título y mismos ejercicios (nombre, series, repeticiones, segundos y
 * descanso), sin importar el id ni las mayúsculas/espacios de más.
 */
function routineSignature(routine: Pick<Routine, "title"> & { exercises?: unknown }): string {
  const clean = (text: unknown) =>
    String(text ?? "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, " ");
  const exercises = Array.isArray(routine.exercises) ? routine.exercises : [];
  const parts = exercises.map((exercise) => {
    const item = isPlainObject(exercise) ? exercise : {};
    return [clean(item.name), item.sets ?? "", clean(item.reps), item.workSeconds ?? "", item.restSeconds ?? ""].join("~");
  });
  return `${clean(routine.title)}::${parts.join("|")}`;
}

export interface RoutineRestorePlan {
  /** Rutinas que hay que guardar en este dispositivo, ya con su dueño. */
  toSave: Routine[];
  /** Cuántas entran de verdad (es lo que dice el resumen de restauración). */
  added: number;
  /** Cuántas se descartan porque ya estaban en este dispositivo. */
  skipped: number;
}

/**
 * Decide qué rutinas de la copia se restauran sin duplicar las que ya estén:
 * se salta la rutina si ya hay una activa con su mismo id o con su mismo
 * contenido. Las que entran se guardan con el dueño de este dispositivo para
 * que aparezcan en «Mis Rutinas» (aunque la copia venga de otro móvil).
 */
export function planRoutineRestore(input: {
  incoming: Routine[];
  existing?: Pick<Routine, "id" | "title" | "exercises">[];
  ownerUserId: string;
}): RoutineRestorePlan {
  const ids = new Set<string>();
  const signatures = new Set<string>();

  for (const routine of input.existing ?? []) {
    if (routine.id) ids.add(routine.id);
    signatures.add(routineSignature(routine));
  }

  const toSave: Routine[] = [];
  for (const routine of input.incoming ?? []) {
    const id = typeof routine.id === "string" ? routine.id : "";
    const signature = routineSignature(routine);
    if ((id && ids.has(id)) || signatures.has(signature)) continue;
    if (id) ids.add(id);
    signatures.add(signature);
    toSave.push({ ...routine, ownerUserId: input.ownerUserId, deleted: false });
  }

  return { toSave, added: toSave.length, skipped: (input.incoming ?? []).length - toSave.length };
}

/**
 * Lee y valida el texto de una copia de seguridad. Lanza `BackupParseError`
 * con un mensaje claro para el usuario cuando el archivo no sirve.
 */
export function parseBackupJson(text: string): ParsedBackup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupParseError("invalid-json");
  }

  if (!isPlainObject(raw)) throw new BackupParseError("not-fortixam");

  // El campo `app` es obligatorio en todo lo exportado por FORTIXAM; si está y
  // no coincide, el archivo es de otra cosa.
  if (typeof raw.app === "string" && raw.app !== BACKUP_APP_ID) {
    throw new BackupParseError("not-fortixam");
  }

  const sessions = asSessionArray(raw.sessions);
  const weights = asWeightArray(raw.weights);
  const routines = asRoutineArray(raw.routines);
  const lastExerciseWeights = asWeightMap(raw.lastExerciseWeights);

  if (
    sessions.length === 0 &&
    weights.length === 0 &&
    routines.length === 0 &&
    Object.keys(lastExerciseWeights).length === 0
  ) {
    throw new BackupParseError("empty");
  }

  return {
    // El contenido se usa tal cual: cada sesión/pesaje pasa por `saveSession`
    // y `saveWeight`, que completan los campos de sincronización.
    sessions: sessions as unknown as WorkoutSession[],
    weights: weights as unknown as WeightEntry[],
    lastExerciseWeights,
    routines,
    counts: {
      sessions: sessions.length,
      weights: weights.length,
      lastWeights: Object.keys(lastExerciseWeights).length,
      routines: routines.length,
    },
    exportedAt: typeof raw.exportedAt === "string" ? raw.exportedAt : null,
  };
}

/** Nombre determinista del archivo: `fortixam-backup-<usuario>-AAAA-MM-DD.json`. */
export function backupFileName(username: string | undefined, isoDate: string): string {
  const clean = (username || "usuario").toLowerCase().replace(/[^a-z0-9]/g, "_");
  const date = (isoDate || new Date().toISOString()).slice(0, 10);
  return `fortixam-backup-${clean}-${date}.json`;
}

/**
 * Fusiona las marcas del archivo con las de este dispositivo: lo que ya hay
 * aquí no se pisa (puede ser más reciente), y lo que falta se rellena.
 * En una instalación nueva todo viene del archivo.
 */
export function mergeLastExerciseWeights(
  current: Record<string, number> | undefined,
  restored: Record<string, number> | undefined,
): Record<string, number> {
  const merged: Record<string, number> = { ...(current ?? {}) };
  for (const [exerciseId, weight] of Object.entries(restored ?? {})) {
    if (merged[exerciseId] === undefined && Number.isFinite(weight)) {
      merged[exerciseId] = weight;
    }
  }
  return merged;
}

/** Resumen humano de lo restaurado, para el aviso de Ajustes. */
export function restoreSummary(counts: {
  sessions: number;
  weights: number;
  lastWeights: number;
  routines?: number;
}): string {
  const parts: string[] = [];
  if (counts.sessions > 0) {
    parts.push(counts.sessions === 1 ? "1 entrenamiento" : `${counts.sessions} entrenamientos`);
  }
  if (counts.weights > 0) {
    parts.push(counts.weights === 1 ? "1 pesaje" : `${counts.weights} pesajes`);
  }
  const routines = counts.routines ?? 0;
  if (routines > 0) {
    parts.push(routines === 1 ? "1 rutina" : `${routines} rutinas`);
  }
  if (counts.lastWeights > 0) {
    parts.push(counts.lastWeights === 1 ? "1 marca por ejercicio" : `${counts.lastWeights} marcas por ejercicio`);
  }
  if (parts.length === 0) return "No había nada que restaurar.";
  return `¡Datos restaurados! ${parts.join(", ")}.`;
}
