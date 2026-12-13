// FORTIXAM — el historial en una hoja de cálculo (F13.3).
//
// La copia de seguridad es un JSON: sirve para restaurar, no para leer. Aquí
// se decide, sin React ni WebView, el CSV que se entrega al usuario:
//
// - Una fila por SERIE, con fecha, rutina, ejercicio, peso, reps, RPE y
//   volumen. Es lo que se puede ordenar y sumar en Excel/Numbers.
// - Separador `;` y coma decimal: es lo que espera Excel en español, donde la
//   coma ya significa decimal (con `,` como separador, «42,5» se rompe en dos
//   columnas). Las comillas y los saltos de línea se escapan según RFC 4180.
// - BOM UTF-8 al principio y saltos CRLF: sin el BOM, Excel en Windows lee el
//   archivo como ANSI y «Pecho» acaba en «Pecho» con tilde rota.
// - Solo se exporta lo que el usuario está viendo: el mismo orden y los mismos
//   filtros (modo, periodo, grupo, búsqueda) que la pantalla del Historial.
//
// Nada de esto depende del ICU del dispositivo: fechas y cifras se formatean a
// mano, como en `share-summary.ts`, para que el archivo sea igual en cualquier
// móvil.

/** Lo mínimo de una serie para el CSV (SetLog encaja tal cual). */
export interface HistoryCsvSetLike {
  setNumber?: number | null;
  weight?: number | null;
  reps?: number | null;
  rpe?: number | null;
  completed?: boolean | null;
}

/** Lo mínimo de un ejercicio registrado (ExerciseLog encaja tal cual). */
export interface HistoryCsvExerciseLike {
  exerciseId?: string | null;
  exerciseName?: string | null;
  sets?: Array<HistoryCsvSetLike | null> | null;
}

/** Lo mínimo de una sesión (WorkoutSession encaja tal cual). */
export interface HistoryCsvSessionLike {
  routineId?: string | number | null;
  routineName?: string | null;
  mode?: string | null;
  startTime?: string | null;
  exercises?: Array<HistoryCsvExerciseLike | null> | null;
}

export interface HistoryCsvOptions {
  /** Nombre de la rutina tal y como lo pinta el Historial (manda sobre el guardado). */
  routineLabel?: (session: HistoryCsvSessionLike) => string | undefined;
  /** Reps prescritas cuando la serie no las guardó (el catálogo las tiene). */
  baseReps?: (
    session: HistoryCsvSessionLike,
    exercise: HistoryCsvExerciseLike,
  ) => number | undefined;
}

/** Cabecera del archivo, en el orden exacto de las columnas. */
export const HISTORY_CSV_COLUMNS = [
  "Fecha",
  "Hora",
  "Rutina",
  "Modo",
  "Ejercicio",
  "Serie",
  "Peso (kg)",
  "Reps",
  "RPE",
  "Volumen (kg)",
  "Completada",
] as const;

/** BOM UTF-8: lo que hace que Excel respete los acentos. */
export const HISTORY_CSV_BOM = "\uFEFF";

/** Fin de línea de Excel (RFC 4180). */
const CRLF = "\r\n";

/** Cifra con coma decimal y sin ceros de relleno: 42.5 → «42,5». */
export function formatDecimalEs(value: number, maxDecimals = 2): string {
  if (!Number.isFinite(value)) return "";
  const factor = 10 ** maxDecimals;
  const rounded = Math.round(value * factor) / factor;
  return String(rounded).replace(".", ",");
}

function pad2(value: number): string {
  return String(value).padStart(2, "0");
}

/** Fecha local dd/mm/aaaa y hora HH:MM; vacías si la fecha no es válida. */
export function formatCsvDateTime(startTime: string | null | undefined): {
  date: string;
  time: string;
} {
  if (typeof startTime !== "string" || startTime.length === 0) {
    return { date: "", time: "" };
  }
  const when = new Date(startTime);
  if (Number.isNaN(when.getTime())) return { date: "", time: "" };
  return {
    date: `${pad2(when.getDate())}/${pad2(when.getMonth() + 1)}/${when.getFullYear()}`,
    time: `${pad2(when.getHours())}:${pad2(when.getMinutes())}`,
  };
}

/**
 * Una celda segura: se entrecomilla si lleva separador, comillas o saltos, y
 * se neutraliza una fórmula (=, +, -, @) para que una hoja de cálculo no la
 * ejecute al abrir el archivo.
 */
function csvCell(value: string): string {
  let text = value;
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  if (/[;"\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function modeLabel(mode: string | null | undefined): string {
  if (mode === "guided") return "Guiado";
  if (mode === "individual") return "Individual";
  return typeof mode === "string" ? mode : "";
}

function routineLabelFor(
  session: HistoryCsvSessionLike,
  options: HistoryCsvOptions,
): string {
  const fromScreen = options.routineLabel?.(session)?.trim();
  if (fromScreen) return fromScreen;
  const stored = session.routineName?.trim();
  if (stored) return stored;
  const id = session.routineId;
  return id !== null && id !== undefined && String(id).trim() !== ""
    ? `Día ${id}`
    : "";
}

function repsFor(
  session: HistoryCsvSessionLike,
  exercise: HistoryCsvExerciseLike,
  set: HistoryCsvSetLike,
  options: HistoryCsvOptions,
): number | undefined {
  if (typeof set.reps === "number" && Number.isFinite(set.reps)) {
    return set.reps;
  }
  const base = options.baseReps?.(session, exercise);
  return typeof base === "number" && Number.isFinite(base) ? base : undefined;
}

/** Número de filas de datos (una por serie), para el resumen del botón. */
export function countHistoryCsvRows(
  sessions: Array<HistoryCsvSessionLike | null> | null | undefined,
): number {
  let rows = 0;
  for (const session of sessions ?? []) {
    for (const exercise of session?.exercises ?? []) {
      rows += exercise?.sets?.length ?? 0;
    }
  }
  return rows;
}

/**
 * Construye el CSV completo (BOM incluido). Las sesiones llegan en el orden de
 * la pantalla; dentro de cada una se respeta el orden de ejercicios y series.
 */
export function buildHistoryCsv(
  sessions: Array<HistoryCsvSessionLike | null> | null | undefined,
  options: HistoryCsvOptions = {},
): string {
  const lines: string[] = [HISTORY_CSV_COLUMNS.join(";")];

  for (const session of sessions ?? []) {
    if (!session) continue;
    const { date, time } = formatCsvDateTime(session.startTime);
    const routine = routineLabelFor(session, options);
    const mode = modeLabel(session.mode);

    for (const exercise of session.exercises ?? []) {
      if (!exercise) continue;
      const exerciseName =
        exercise.exerciseName?.trim() || exercise.exerciseId?.trim() || "";

      const sets = exercise.sets ?? [];
      sets.forEach((set, index) => {
        if (!set) return;
        const setNumber =
          typeof set.setNumber === "number" && Number.isFinite(set.setNumber)
            ? set.setNumber
            : index + 1;
        const reps = repsFor(session, exercise, set, options);
        const weight =
          typeof set.weight === "number" && Number.isFinite(set.weight)
            ? set.weight
            : undefined;
        const rpe =
          typeof set.rpe === "number" && Number.isFinite(set.rpe)
            ? set.rpe
            : undefined;
        const volume =
          weight !== undefined && reps !== undefined ? weight * reps : undefined;

        const cells = [
          date,
          time,
          routine,
          mode,
          exerciseName,
          String(setNumber),
          weight !== undefined ? formatDecimalEs(weight) : "",
          reps !== undefined ? String(reps) : "",
          rpe !== undefined ? formatDecimalEs(rpe, 1) : "",
          volume !== undefined ? formatDecimalEs(volume) : "",
          set.completed === true ? "Sí" : set.completed === false ? "No" : "",
        ];
        lines.push(cells.map(csvCell).join(";"));
      });
    }
  }

  return `${HISTORY_CSV_BOM}${lines.join(CRLF)}${CRLF}`;
}

/** Nombre determinista: `fortixam-historial-<usuario>-<aaaa-mm-dd>.csv`. */
export function historyCsvFileName(
  username: string | undefined,
  isoDate: string,
): string {
  const clean = (username || "usuario").toLowerCase().replace(/[^a-z0-9]/g, "_");
  const date = (isoDate || new Date().toISOString()).slice(0, 10);
  return `fortixam-historial-${clean}-${date}.csv`;
}
