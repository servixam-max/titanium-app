/**
 * Control del entreno desde fuera de la app (F13.6).
 *
 * Lógica pura sin React: calcula el texto de la notificación persistente,
 * traduce las teclas de volumen a acciones y ejecuta acciones («Completar
 * serie», «Saltar descanso», «Terminar») contra el store. Así el puente nativo
 * y los tests comparten exactamente las mismas reglas.
 */

import { formatRestClock } from "./rest-timer";
import type { Exercise, Routine, WorkoutSession } from "./types";

export type AccionControl = "complete" | "skipRest" | "finish";

export interface EstadoEntrenoParaAviso {
  routine: Routine | null;
  currentExerciseIndex: number;
  currentSet: number;
  currentRound?: number;
  isResting: boolean;
  /** Segundos que quedan de descanso; se actualiza cada segundo (F14.5). */
  restTimeRemaining?: number;
  isWorking?: boolean;
  session: WorkoutSession | null;
  justFinished?: boolean;
  exerciseReps?: Record<string, number>;
}

export interface EstadoNotificacionEntreno {
  title: string;
  text: string;
  resting: boolean;
  sessionId: string;
}

export interface StoreControlEntreno {
  activeWorkout: EstadoEntrenoParaAviso;
  completeSet: (
    exerciseIndex: number,
    setNumber: number,
    weight?: number,
    reps?: number,
    duration?: number,
    rpe?: number,
  ) => void;
  skipRest: () => void;
  skipWork: () => void;
  setExerciseReps: (exerciseId: string, reps: number) => void;
  finishWorkout: () => Promise<unknown> | void;
}

/** ¿Hay una sesión de entreno realmente activa (no terminada)? */
function hayEntrenoActivo(estado: EstadoEntrenoParaAviso): boolean {
  if (!estado.session && !estado.routine) return false;
  if (estado.session?.completed) return false;
  if (estado.justFinished) return false;
  return true;
}

/** Series del ejercicio actual (3 por defecto, como en las pantallas). */
function seriesDeEjercicio(exercise: Exercise | null | undefined): number {
  return exercise?.sets || 3;
}

/**
 * Texto del descanso con la cuenta atrás (F14.5).
 *
 * - Con segundos restantes: «Descanso · 0:45 · siguiente: serie 2/3».
 * - Al agotarse: avisa con texto, nunca se queda en «0:00».
 * - Sin contador (estado antiguo): conserva el texto anterior.
 */
export function textoDescansoNotificacion(
  restTimeRemaining: number | undefined,
  currentSet: number,
  sets: number,
): string {
  const siguiente = `siguiente: serie ${currentSet}/${sets}`;
  if (
    typeof restTimeRemaining !== "number" ||
    !Number.isFinite(restTimeRemaining)
  ) {
    return `Descanso · ${siguiente}`;
  }
  if (restTimeRemaining <= 0) {
    return `Descanso terminado · ${siguiente}`;
  }
  return `Descanso · ${formatRestClock(restTimeRemaining)} · ${siguiente}`;
}

/**
 * Estado visible de la notificación persistente, o null si no hay entreno
 * activo (sin sesión/rutina, sesión completada o recién terminado).
 */
export function estadoNotificacionEntreno(
  estado: EstadoEntrenoParaAviso,
): EstadoNotificacionEntreno | null {
  if (!hayEntrenoActivo(estado)) return null;

  const { routine, session, currentExerciseIndex, currentSet } = estado;
  const exercise = routine?.exercises[currentExerciseIndex];
  const sets = seriesDeEjercicio(exercise);
  const title = exercise?.name || session?.routineName || "Entreno";

  if (estado.isResting) {
    return {
      title,
      text: textoDescansoNotificacion(estado.restTimeRemaining, currentSet, sets),
      resting: true,
      sessionId: session?.id ?? "",
    };
  }

  // Mismo cálculo de porcentaje que las pantallas guiadas: rondas completas
  // + ejercicios previos de la ronda + series ya hechas del actual.
  const rounds = routine?.rounds ?? 1;
  const setsPerRound = routine
    ? routine.exercises.reduce((sum, ex) => sum + seriesDeEjercicio(ex), 0)
    : 0;
  const totalSets = Math.max(1, setsPerRound * rounds);
  const currentRound = estado.currentRound ?? 1;
  const completedRounds = Math.max(0, currentRound - 1);
  let completed = completedRounds * setsPerRound;
  if (routine) {
    for (let i = 0; i < currentExerciseIndex; i++) {
      completed += seriesDeEjercicio(routine.exercises[i]);
    }
  }
  completed += Math.max(0, currentSet - 1);
  const percent = Math.min(100, Math.round((completed / totalSets) * 100));

  return {
    title,
    text: `Serie ${currentSet}/${sets} · ${percent} % completado`,
    resting: false,
    sessionId: session?.id ?? "",
  };
}

/** Reps objetivo por defecto: último número de `reps` o 10 si no hay ninguno. */
export function repsPorDefecto(
  exercise: Pick<Exercise, "reps"> | null | undefined,
): number {
  const numeros = exercise?.reps?.match(/\d+/g);
  if (!numeros || numeros.length === 0) return 10;
  const valor = parseInt(numeros[numeros.length - 1], 10);
  return Number.isFinite(valor) && valor > 0 ? valor : 10;
}

/** Traduce una tecla de volumen a la acción aplicable (o null si no hay). */
export function accionDeTeclaVolumen(
  key: "up" | "down",
  resting: boolean,
): AccionControl | null {
  if (key === "up") return "complete";
  return resting ? "skipRest" : null;
}

/** ¿La ruta corresponde a una pantalla de entreno activo? */
export function esPantallaDeEntreno(
  pathname: string | null | undefined,
): boolean {
  if (!pathname) return false;
  let ruta = pathname.split(/[?#]/)[0];
  ruta = ruta.replace(/\/+$/, "");
  ruta = ruta.replace(/\.html$/i, "");
  ruta = ruta.replace(/\/+$/, "");
  return ruta === "/workout/guided" || ruta === "/workout/individual";
}

/**
 * Ejecuta una acción de control contra el store (o un doble en tests).
 * Devuelve true si la acción se aplicó; nunca lanza por falta de sesión.
 */
export function ejecutarAccionControl(
  accion: AccionControl,
  store: StoreControlEntreno,
): boolean {
  const estado = store.activeWorkout;
  if (!hayEntrenoActivo(estado)) return false;

  if (accion === "complete") {
    const exercise = estado.routine?.exercises[estado.currentExerciseIndex];
    if (!exercise) return false;
    if (estado.isWorking) store.skipWork();

    const reps = estado.exerciseReps?.[exercise.id] || repsPorDefecto(exercise);
    store.setExerciseReps(exercise.id, reps);
    store.completeSet(
      estado.currentExerciseIndex,
      estado.currentSet,
      undefined,
      reps,
      undefined,
      undefined,
    );
    return true;
  }

  if (accion === "skipRest") {
    if (!estado.isResting) return false;
    store.skipRest();
    return true;
  }

  // finish: el store ya marca la sesión como completada y pone justFinished.
  try {
    const resultado = store.finishWorkout();
    if (resultado && typeof (resultado as Promise<unknown>).catch === "function") {
      void (resultado as Promise<unknown>).catch(() => {});
    }
  } catch {
    // Un fallo al guardar no debe tumbar el puente nativo.
  }
  return true;
}
