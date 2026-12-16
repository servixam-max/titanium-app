import type { Routine, WorkoutSession } from "./types";

type SessionLike = Pick<WorkoutSession, "routineId" | "routineName" | "exercises">;

function normalizeTitle(value?: string): string {
  return (value || "").trim().toLowerCase();
}

/**
 * Encuentra la rutina con la que se hizo una sesión pasada.
 *
 * Las rutinas propias comparten el día 18 con «Sesión libre», así que el id
 * numérico no basta: primero se busca por título exacto (las de fábrica y las
 * propias) y solo si la sesión no guardó título se cae al día de fábrica.
 * Devuelve null si la rutina ya no existe; quien llama debe avisar sin romper.
 */
export function findRoutineForSession(
  session: SessionLike,
  builtIn: Routine[],
  custom: Routine[] = [],
): Routine | null {
  const title = normalizeTitle(session.routineName);

  if (title) {
    const customMatch = custom.find((r) => normalizeTitle(r.title) === title);
    if (customMatch) return customMatch;

    const builtInMatch = builtIn.find((r) => normalizeTitle(r.title) === title);
    if (builtInMatch) return builtInMatch;
  }

  const byDay = builtIn.find((r) => r.day === session.routineId);
  // El día 18 lo comparten «Sesión libre» y las rutinas propias: si la sesión
  // trae título y no coincidió con ninguna, no se cae al 18 de fábrica.
  if (byDay && (byDay.day !== 18 || !title)) return byDay;
  return null;
}

/**
 * Pesos del último registro válido de cada ejercicio en aquella sesión.
 * Se usan para precargar la repetición; los ejercicios sin peso anotado no
 * entran y conservan el peso recordado habitual.
 */
export function sessionWeights(session: SessionLike): Record<string, number> {
  const weights: Record<string, number> = {};

  for (const exercise of session.exercises) {
    const logged = [...(exercise.sets || [])]
      .reverse()
      .find((set) => typeof set.weight === "number" && set.weight > 0);
    if (logged?.weight) weights[exercise.exerciseId] = logged.weight;
  }

  return weights;
}
