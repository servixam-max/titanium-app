import { describe, expect, it } from "vitest";
import { findRoutineForSession, sessionWeights } from "./repeat-workout";
import type { Routine, SetLog, WorkoutSession } from "./types";

function routine(overrides: Partial<Routine> = {}): Routine {
  return ({
    day: 1,
    title: "Día 1: Empuje",
    subtitle: "Pecho y hombro",
    type: "strength",
    duration: "30 min",
    difficulty: "Intermedio",
    equipment: "Mancuernas",
    exercises: [
      {
        id: "press-banca",
        name: "Press de Banca",
        sets: 3,
        reps: "10",
        restSeconds: 60,
        equipment: "dumbbells",
      },
    ],
    ...overrides,
  }) as unknown as Routine;
}

function session(overrides: Partial<WorkoutSession> = {}): WorkoutSession {
  return ({
    id: "s1",
    routineId: 1,
    routineName: "Día 1: Empuje",
    mode: "guided",
    startTime: "2026-12-15T10:00:00.000Z",
    completed: true,
    exercises: [],
    ...overrides,
  }) as unknown as WorkoutSession;
}

describe("repetir un entreno del historial", () => {
  it("encuentra la rutina de fábrica por su día aunque la sesión no guarde título", () => {
    const found = findRoutineForSession(session({ routineName: undefined }), [routine()]);
    expect(found?.day).toBe(1);
  });

  it("prefiere el título exacto cuando dos rutinas comparten el día 18", () => {
    const libre = routine({ day: 18, title: "Día 18: Extra: Entrenamiento Libre" });
    const propia = routine({ day: 18, title: "Mi rutina de espalda" });
    const found = findRoutineForSession(
      session({ routineId: 18, routineName: "Mi rutina de espalda" }),
      [libre],
      [propia],
    );
    expect(found?.title).toBe("Mi rutina de espalda");
  });

  it("devuelve null si la rutina se borró: no inventa una sesión", () => {
    const found = findRoutineForSession(
      session({ routineId: 18, routineName: "Rutina borrada" }),
      [routine({ day: 18, title: "Día 18: Extra: Entrenamiento Libre" })],
      [],
    );
    expect(found).toBeNull();
  });

  it("recoge el último peso válido de cada ejercicio de aquella sesión", () => {
    const weights = sessionWeights(
      session({
        exercises: [
          {
            id: "e1",
            exerciseId: "press-banca",
            exerciseName: "Press de Banca",
            order: 0,
            sets: [
              { setNumber: 1, reps: 10, weight: 40, completed: true },
              { setNumber: 2, reps: 8, weight: 45, completed: true },
              { setNumber: 3, reps: 8, weight: 0, completed: false },
            ] as unknown as SetLog[],
          },
          {
            id: "e2",
            exerciseId: "plancha",
            exerciseName: "Plancha",
            order: 1,
            sets: [{ setNumber: 1, reps: 1, weight: 0, completed: true }] as unknown as SetLog[],
          },
        ] as unknown as WorkoutSession["exercises"],
      }),
    );
    expect(weights).toEqual({ "press-banca": 45 });
  });
});
