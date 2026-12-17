// FORTIXAM — aviso de estancamiento (F14.2)
//
// ¿Por qué no estoy progresando? La app ya enseña la última marca y propone la
// carga de hoy, pero si tres sesiones seguidas se repiten con el mismo peso y
// las mismas repeticiones, el cuerpo se ha acostumbrado y nadie lo dice. Este
// módulo lo detecta con el historial local (sin red) y propone un ajuste
// concreto: subir una serie, bajar peso y subir repeticiones o cambiar el
// rango.
//
// Reglas:
// - Solo cuentan sesiones completadas con al menos una serie hecha de verdad
//   (con reps, peso o duración). Las sesiones a medias no son un registro.
// - La marca de una sesión es la lista completa de series hechas (peso, reps
//   y duración): añadir o quitar una serie cambia la marca y corta la racha,
//   que es justo lo que pide el criterio («añadir una serie lo quita»).
// - La racha se cuenta desde la sesión más reciente hacia atrás. Con menos de
//   tres sesiones iguales no se avisa.
// - El ejercicio se reconoce por id o por nombre: el mismo movimiento tiene
//   ids distintos según el día de la rutina, y para quien entrena es el mismo.

import type { Exercise, SetLog, WorkoutSession } from "./types";
import { incrementForExercise, parseRepRange } from "./progression";

/** Sesiones seguidas con la misma marca que hacen falta para avisar. */
export const STAGNATION_SESSIONS = 3;

export interface StagnationMark {
  /** Peso de la serie más pesada (0 en peso corporal). */
  weight: number;
  /** Repeticiones de esa serie más pesada. */
  reps: number;
  /** Series hechas en la sesión. */
  sets: number;
}

export interface StagnationSuggestion {
  kind: "add-set" | "reps" | "range";
  title: string;
  detail: string;
}

export interface StagnationInfo {
  stagnant: boolean;
  /** Sesiones consecutivas, desde la última, con la misma marca (1..n). */
  streak: number;
  /** Sesiones completadas con este ejercicio (registros). */
  records: number;
  /** Última marca registrada, si hay alguna. */
  mark?: StagnationMark;
  /** Última marca en texto corto: «40 kg × 10 reps · 3 series». */
  markLabel?: string;
  /** Propuesta concreta, solo cuando hay estancamiento. */
  suggestion?: StagnationSuggestion;
}

export type StagnationExercise = Pick<Exercise, "id" | "name"> & Partial<Exercise>;

interface SessionMarkEntry {
  sessionId: string;
  signature: string;
  mark: StagnationMark;
}

function normalize(value?: string): string {
  return (value || "").trim().toLowerCase();
}

function matchesExercise(
  exerciseId: string | undefined,
  exerciseName: string | undefined,
  exercise: StagnationExercise,
): boolean {
  if (exercise.id && exerciseId && exerciseId === exercise.id) return true;
  const wanted = normalize(exercise.name);
  return Boolean(wanted) && normalize(exerciseName) === wanted;
}

/** Series completadas con algo anotado: las que de verdad son un registro. */
function validSets(sets: SetLog[] | undefined): SetLog[] {
  return (sets || []).filter(
    (set) =>
      set &&
      set.completed &&
      ((set.reps || 0) > 0 || (set.weight || 0) > 0 || (set.duration || 0) > 0),
  );
}

function formatNumber(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return String(rounded).replace(".", ",");
}

/** Texto corto de una marca: «40 kg × 10 reps · 3 series». */
export function describeMark(mark: StagnationMark): string {
  const weight = mark.weight > 0 ? `${formatNumber(mark.weight)} kg × ` : "";
  const unit = mark.sets === 1 ? "serie" : "series";
  return `${weight}${mark.reps} reps · ${mark.sets} ${unit}`;
}

function collectMarks(
  sessions: WorkoutSession[],
  exercise: StagnationExercise,
): SessionMarkEntry[] {
  const ordered = [...(sessions || [])]
    .filter((s) => s && s.completed && Array.isArray(s.exercises) && s.exercises.length > 0)
    .sort((a, b) =>
      (b.endTime || b.startTime || "").localeCompare(a.endTime || a.startTime || ""),
    );

  const marks: SessionMarkEntry[] = [];

  for (const session of ordered) {
    const sets = session.exercises
      .filter((log) => matchesExercise(log.exerciseId, log.exerciseName, exercise))
      .flatMap((log) => validSets(log.sets));

    if (sets.length === 0) continue;

    sets.sort((a, b) => (a.setNumber || 0) - (b.setNumber || 0));

    // La marca completa (cada serie con su peso, reps y duración): si cambia
    // una serie, cambia el número o se añade otra, la marca ya no es la misma.
    const signature = sets
      .map((s) => `${s.weight || 0}|${s.reps || 0}|${s.duration || 0}`)
      .join("·");

    const weights = sets.map((s) => s.weight || 0);
    const topWeight = Math.max(...weights);
    const topSets = sets.filter((s) => (s.weight || 0) === topWeight);

    marks.push({
      sessionId: session.id,
      signature,
      mark: {
        weight: topWeight,
        reps: Math.max(...topSets.map((s) => s.reps || 0)),
        sets: sets.length,
      },
    });
  }

  return marks;
}

function buildSuggestion(
  mark: StagnationMark,
  exercise: StagnationExercise,
  streak: number,
): StagnationSuggestion {
  const range = parseRepRange(exercise.reps);
  const timed = Boolean(exercise.workSeconds && exercise.workSeconds > 0);
  const hasWeight = mark.weight > 0;

  // Ejercicios por tiempo o sin rango claro: no hay «tope» al que llegar.
  if (!range || timed) {
    return {
      kind: "range",
      title: "Cambia el rango de repeticiones",
      detail: hasWeight
        ? "Baja el peso y prueba un rango distinto (por ejemplo, 6-8 repeticiones) durante una semana."
        : "Prueba una variante más difícil o alarga las series durante una semana.",
    };
  }

  // Cuarta sesión igual: los ajustes anteriores no han bastado, toca cambiar
  // el estímulo (rango algo más bajo, más carga relativa).
  if (streak >= STAGNATION_SESSIONS + 1) {
    const min = Math.max(1, range.min - 2);
    const max = Math.max(min + 2, range.max - 2);
    return {
      kind: "range",
      title: "Cambia el rango de repeticiones",
      detail: `Llevas ${streak} sesiones iguales: prueba una semana en ${min}-${max} repeticiones.`,
    };
  }

  if (mark.reps >= range.max) {
    return {
      kind: "add-set",
      title: "Sube una serie",
      detail: hasWeight
        ? `Añade una serie más (de ${mark.sets} a ${mark.sets + 1}) manteniendo ${formatNumber(mark.weight)} kg.`
        : `Añade una serie más (de ${mark.sets} a ${mark.sets + 1}).`,
    };
  }

  const targetReps = Math.min(range.max, Math.max(range.min, mark.reps + 2));

  if (!hasWeight) {
    return {
      kind: "reps",
      title: "Suma repeticiones o dificultad",
      detail: `Busca ${targetReps} repeticiones en todas las series o pasa a una variante más difícil.`,
    };
  }

  const step = incrementForExercise(exercise as Exercise) || 2.5;
  let nextWeight = Math.round((mark.weight * 0.9) / step) * step;
  if (nextWeight >= mark.weight) nextWeight = Math.max(0, mark.weight - step);
  nextWeight = Math.round(nextWeight * 10) / 10;

  return {
    kind: "reps",
    title: "Baja el peso y sube repeticiones",
    detail: `Baja a ${formatNumber(nextWeight)} kg y busca ${targetReps} repeticiones en todas las series.`,
  };
}

/**
 * Analiza el historial local de un ejercicio y dice si lleva tres o más
 * sesiones seguidas con la misma marca. Nunca lanza: sin datos devuelve
 * `stagnant: false` y `records: 0`.
 */
export function getStagnation(
  sessions: WorkoutSession[],
  exercise?: StagnationExercise | null,
): StagnationInfo {
  if (!exercise) return { stagnant: false, streak: 0, records: 0 };

  const marks = collectMarks(sessions || [], exercise);
  if (marks.length === 0) return { stagnant: false, streak: 0, records: 0 };

  const latest = marks[0];
  let streak = 1;
  for (let i = 1; i < marks.length; i++) {
    if (marks[i].signature !== latest.signature) break;
    streak++;
  }

  const base: StagnationInfo = {
    stagnant: false,
    streak,
    records: marks.length,
    mark: latest.mark,
    markLabel: describeMark(latest.mark),
  };

  if (streak < STAGNATION_SESSIONS) return base;

  return {
    ...base,
    stagnant: true,
    suggestion: buildSuggestion(latest.mark, exercise, streak),
  };
}
