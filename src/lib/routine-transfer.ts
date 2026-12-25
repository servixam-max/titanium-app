// FORTIXAM — exportar e importar una rutina propia (F14.6).
//
// Todo lo que se puede decidir sin depender del WebView vive aquí, para
// probarlo sin móvil: la forma del archivo exportado, la lectura y validación
// de una rutina ajena, el nombre determinista del fichero y la reconstrucción
// de la rutina lista para `saveRoutine`.
//
// El formato es un JSON legible (claves en español y sangría de 2 espacios)
// pensado para llevar una rutina de un móvil a otro o para recuperarla si se
// borra. Las rutinas importadas conviven con las de fábrica y con las creadas
// a mano en «Mis Rutinas» del constructor.

import type { Difficulty, EquipmentType, Exercise, MuscleCategory, Routine } from "./types";
import { duracionMinutos } from "./duration";

export const ROUTINE_EXPORT_APP = "FORTIXAM";
export const ROUTINE_EXPORT_KIND = "rutina";
export const ROUTINE_EXPORT_FORMAT = 1;

export type RoutineExportType = "fuerza" | "hiit";

/** Un ejercicio tal y como se escribe en el archivo. */
export interface RoutineExportExercise {
  id?: string;
  nombre: string;
  series: number;
  /** Solo en fuerza: repeticiones objetivo. */
  repeticiones?: number;
  /** Solo en HIIT/Tabata: segundos de trabajo por serie. */
  segundos?: number;
  descanso: number;
  musculo?: MuscleCategory;
  equipo?: EquipmentType;
  dificultad?: Difficulty;
  imagen?: string;
  descripcion?: string;
}

/** Lo que se escribe en el archivo .json. */
export interface RoutineExportFile {
  app: typeof ROUTINE_EXPORT_APP;
  tipo: typeof ROUTINE_EXPORT_KIND;
  formato: number;
  exportada: string;
  rutina: {
    nombre: string;
    tipo: RoutineExportType;
    duracion: string;
    ejercicios: RoutineExportExercise[];
  };
}

/** Lo que devuelve leer un archivo de rutina (ya validado y normalizado). */
export interface ParsedRoutine {
  title: string;
  type: "strength" | "hiit";
  duration: string;
  exercises: Exercise[];
  counts: {
    exercises: number;
    sets: number;
  };
  exportedAt: string | null;
}

export type RoutineParseErrorCode =
  | "invalid-json"
  | "not-fortixam"
  | "invalid-routine"
  | "no-exercises"
  | "invalid-exercise";

const ROUTINE_ERROR_MESSAGES: Record<RoutineParseErrorCode, string> = {
  "invalid-json": "El archivo no es un JSON válido.",
  "not-fortixam": "El archivo no es una rutina de FORTIXAM.",
  "invalid-routine": "La rutina no es válida.",
  "no-exercises": "La rutina no tiene ejercicios.",
  "invalid-exercise": "La rutina trae un ejercicio no válido.",
};

export class RoutineParseError extends Error {
  readonly code: RoutineParseErrorCode;
  readonly userMessage: string;

  constructor(code: RoutineParseErrorCode, userMessage?: string) {
    const message = userMessage ?? ROUTINE_ERROR_MESSAGES[code];
    super(message);
    this.name = "RoutineParseError";
    this.code = code;
    this.userMessage = message;
  }
}

export const MUSCLE_CATEGORIES: MuscleCategory[] = [
  "chest",
  "back",
  "shoulders",
  "biceps",
  "triceps",
  "legs",
  "core",
  "full_body",
  "hiit",
  "mobility",
  "arms",
];

export const EQUIPMENT_TYPES: EquipmentType[] = ["dumbbells", "bodyweight", "both"];

export const DIFFICULTIES: Difficulty[] = ["Principiante", "Intermedio", "Avanzado", "Cardio HIIT"];

/** Igual que el constructor: un ejercicio es HIIT si trabaja por tiempo. */
export function isHiitExercise(exercise: Exercise): boolean {
  return Boolean(exercise.workSeconds) || /^\d+\s*s$/i.test(exercise.reps || "");
}

/** Repeticiones objetivo de un ejercicio de fuerza; 12 si no hay número. */
function exportReps(exercise: Exercise): number {
  const parsed = Number.parseInt(exercise.reps || "", 10);
  if (!Number.isFinite(parsed) || parsed <= 0) return 12;
  return parsed;
}

/** Segundos de trabajo de un ejercicio HIIT (de `workSeconds` o de «20s»). */
function exportWorkSeconds(exercise: Exercise): number {
  const fromWork = Number(exercise.workSeconds);
  if (Number.isFinite(fromWork) && fromWork > 0) return Math.round(fromWork);
  const parsed = Number.parseInt(exercise.reps || "", 10);
  if (Number.isFinite(parsed) && parsed > 0) return parsed;
  return 20;
}

/** Construye el objeto que se serializa al exportar. Puro y determinista. */
export function buildRoutineExport(routine: Routine, exportedAt?: string): RoutineExportFile {
  const exercises = routine.exercises ?? [];
  const hiitCount = exercises.filter(isHiitExercise).length;
  const isHiit = routine.type === "hiit" || hiitCount > exercises.length / 2;

  return {
    app: ROUTINE_EXPORT_APP,
    tipo: ROUTINE_EXPORT_KIND,
    formato: ROUTINE_EXPORT_FORMAT,
    exportada: exportedAt ?? new Date().toISOString(),
    rutina: {
      nombre: routine.title,
      tipo: isHiit ? "hiit" : "fuerza",
      duracion: routine.duration,
      ejercicios: exercises.map((exercise) => {
        const hiit = isHiitExercise(exercise);
        // El orden de claves es el del formato: id, nombre, series,
        // repeticiones/segundos, descanso y los metadatos opcionales.
        return {
          ...(exercise.id ? { id: exercise.id } : {}),
          nombre: exercise.name,
          series: exercise.sets,
          ...(hiit
            ? { segundos: exportWorkSeconds(exercise) }
            : { repeticiones: exportReps(exercise) }),
          descanso: exercise.restSeconds,
          ...(exercise.category && MUSCLE_CATEGORIES.includes(exercise.category)
            ? { musculo: exercise.category }
            : {}),
          ...(exercise.equipment && EQUIPMENT_TYPES.includes(exercise.equipment)
            ? { equipo: exercise.equipment }
            : {}),
          ...(exercise.difficulty && DIFFICULTIES.includes(exercise.difficulty)
            ? { dificultad: exercise.difficulty }
            : {}),
          ...(exercise.image ? { imagen: exercise.image } : {}),
          ...(exercise.description ? { descripcion: exercise.description } : {}),
        } satisfies RoutineExportExercise;
      }),
    },
  };
}

/** Texto del archivo: JSON con sangría de 2 espacios, legible a simple vista. */
export function routineExportText(routine: Routine, exportedAt?: string): string {
  return JSON.stringify(buildRoutineExport(routine, exportedAt), null, 2);
}

/**
 * Nombre determinista del archivo:
 * `fortixam-rutina-<slug>-AAAA-MM-DD.json`. El slug va sin acentos, en
 * minúsculas y con guiones; si no queda nada útil, se usa «rutina».
 */
export function routineFileName(title: string, isoDate: string): string {
  const slug = (title || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/^-+|-+$/g, "");
  const date = (isoDate || new Date().toISOString()).slice(0, 10);
  return `fortixam-rutina-${slug || "rutina"}-${date}.json`;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max;
}

/**
 * Lee y valida el texto de una rutina exportada. Lanza `RoutineParseError`
 * con un mensaje claro para el usuario cuando el archivo no sirve.
 */
export function parseRoutineJson(text: string): ParsedRoutine {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new RoutineParseError("invalid-json");
  }

  if (!isPlainObject(raw)) throw new RoutineParseError("not-fortixam");
  if (raw.app !== ROUTINE_EXPORT_APP) throw new RoutineParseError("not-fortixam");
  if (raw.tipo !== ROUTINE_EXPORT_KIND) throw new RoutineParseError("not-fortixam");
  if (!isPlainObject(raw.rutina)) throw new RoutineParseError("not-fortixam");

  const source = raw.rutina;

  const title = typeof source.nombre === "string" ? source.nombre.trim() : "";
  if (!title) {
    throw new RoutineParseError("invalid-routine", "La rutina no tiene nombre.");
  }

  if (!Array.isArray(source.ejercicios) || source.ejercicios.length === 0) {
    throw new RoutineParseError("no-exercises");
  }
  if (source.ejercicios.length > 50) {
    throw new RoutineParseError("invalid-routine", "La rutina trae demasiados ejercicios.");
  }

  const exercises: Exercise[] = [];

  source.ejercicios.forEach((value, index) => {
    const number = index + 1;
    if (!isPlainObject(value)) {
      throw new RoutineParseError(
        "invalid-exercise",
        `El ejercicio ${number} no tiene nombre.`,
      );
    }

    const name = typeof value.nombre === "string" ? value.nombre.trim() : "";
    if (!name) {
      throw new RoutineParseError(
        "invalid-exercise",
        `El ejercicio ${number} no tiene nombre.`,
      );
    }

    if (!isIntegerInRange(value.series, 1, 20)) {
      throw new RoutineParseError(
        "invalid-exercise",
        `«${name}» no dice cuántas series tiene (1-20).`,
      );
    }

    const seconds = isIntegerInRange(value.segundos, 1, 3600) ? value.segundos : undefined;
    const reps = isIntegerInRange(value.repeticiones, 1, 200) ? value.repeticiones : undefined;
    if (seconds === undefined && reps === undefined) {
      throw new RoutineParseError(
        "invalid-exercise",
        `«${name}» no dice cuántas repeticiones o segundos hacer.`,
      );
    }

    let restSeconds = 60;
    if (value.descanso !== undefined && value.descanso !== null) {
      if (
        typeof value.descanso !== "number" ||
        !Number.isFinite(value.descanso) ||
        value.descanso < 0 ||
        value.descanso > 600
      ) {
        throw new RoutineParseError(
          "invalid-exercise",
          `«${name}» no dice cuánto descansar (0-600 segundos).`,
        );
      }
      restSeconds = Math.round(value.descanso);
    }

    const category =
      typeof value.musculo === "string" &&
      MUSCLE_CATEGORIES.includes(value.musculo as MuscleCategory)
        ? (value.musculo as MuscleCategory)
        : undefined;

    const equipment =
      typeof value.equipo === "string" && EQUIPMENT_TYPES.includes(value.equipo as EquipmentType)
        ? (value.equipo as EquipmentType)
        : "bodyweight";

    const difficulty =
      typeof value.dificultad === "string" &&
      DIFFICULTIES.includes(value.dificultad as Difficulty)
        ? (value.dificultad as Difficulty)
        : seconds !== undefined
          ? "Cardio HIIT"
          : "Intermedio";

    const image =
      typeof value.imagen === "string" &&
      (value.imagen.startsWith("/") || value.imagen.startsWith("https://"))
        ? value.imagen
        : undefined;

    const description =
      typeof value.descripcion === "string"
        ? value.descripcion.trim().slice(0, 500)
        : undefined;

    const id =
      typeof value.id === "string" && value.id.trim() ? value.id : `imported-ex-${number}`;

    exercises.push({
      id,
      name,
      sets: value.series,
      reps: seconds !== undefined ? `${seconds}s` : String(reps),
      restSeconds,
      workSeconds: seconds,
      equipment,
      image,
      category,
      difficulty,
      description,
    });
  });

  const hiitCount = exercises.filter(isHiitExercise).length;
  const isHiit = source.tipo === "hiit" || hiitCount > exercises.length / 2;

  let duration: string;
  if (typeof source.duracion === "string" && /^\d+ min$/.test(source.duracion)) {
    duration = source.duracion;
  } else {
    duration = `${duracionMinutos(exercises, 0)} min`;
  }

  return {
    title,
    type: isHiit ? "hiit" : "strength",
    duration,
    exercises,
    counts: {
      exercises: exercises.length,
      sets: exercises.reduce((sum, exercise) => sum + exercise.sets, 0),
    },
    exportedAt: typeof raw.exportada === "string" ? raw.exportada : null,
  };
}

/**
 * Convierte una rutina ya validada en una `Routine` lista para `saveRoutine`.
 * Se le da identidad propia (id nuevo, día 18 y etiqueta de personalizada)
 * para que aparezca en «Mis Rutinas» junto a las de fábrica.
 */
export function routineFromImport(
  parsed: ParsedRoutine,
  options?: { id?: string; now?: string },
): Routine {
  const now = options?.now ?? new Date().toISOString();
  const id =
    options?.id ??
    `custom-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`;
  const isHiit = parsed.type === "hiit";
  const coverImage =
    parsed.exercises.find((exercise) => exercise.image)?.image ||
    "/images/exercises/classic_push_ups/screen.webp";

  return {
    id,
    day: 18,
    title: parsed.title,
    subtitle: `${parsed.exercises.length} ejercicios configurados a medida`,
    type: isHiit ? "hiit" : "strength",
    duration: parsed.duration,
    difficulty: isHiit ? "Cardio HIIT" : "Intermedio",
    equipment: "Personalizado",
    categoryTag: "personalizado",
    coverImage,
    exercises: parsed.exercises,
    createdAt: now,
  };
}

/** Atajo: leer el texto del archivo y devolver la rutina lista para guardar. */
export function importRoutineFromJson(
  text: string,
  options?: { id?: string; now?: string },
): Routine {
  return routineFromImport(parseRoutineJson(text), options);
}
