import { describe, expect, it, vi } from "vitest";

/**
 * F13.6 — control del entreno desde la notificación y los botones de volumen.
 *
 * Estas pruebas fijan las reglas puras: texto de la notificación, porcentaje,
 * traducción de teclas y ejecución de acciones contra un store falso.
 */

import {
  accionDeTeclaVolumen,
  esPantallaDeEntreno,
  estadoNotificacionEntreno,
  ejecutarAccionControl,
  repsPorDefecto,
  textoDescansoNotificacion,
  type EstadoEntrenoParaAviso,
  type StoreControlEntreno,
} from "./workout-control";
import type { Exercise, Routine, WorkoutSession } from "./types";

const ejercicio = (id: string, name: string, sets: number, reps: string): Exercise =>
  ({
    id,
    name,
    sets,
    reps,
    restSeconds: 60,
    equipment: "dumbbells",
  }) as Exercise;

const rutina: Routine = {
  id: "r1",
  day: 1,
  title: "Push",
  subtitle: "",
  type: "strength",
  duration: "40 min",
  difficulty: "Principiante",
  equipment: "dumbbells",
  exercises: [
    ejercicio("ex1", "Press banca", 3, "8-12"),
    ejercicio("ex2", "Fondos", 4, "10"),
  ],
};

const sesion = (overrides: Partial<WorkoutSession> = {}): WorkoutSession =>
  ({
    id: "s1",
    routineId: "r1",
    routineName: "Push",
    mode: "guided",
    startTime: "2026-12-16T10:00:00.000Z",
    exercises: [],
    completed: false,
    ...overrides,
  }) as WorkoutSession;

function estado(
  overrides: Partial<EstadoEntrenoParaAviso> = {},
): EstadoEntrenoParaAviso {
  return {
    routine: rutina,
    currentExerciseIndex: 0,
    currentSet: 1,
    currentRound: 1,
    isResting: false,
    isWorking: false,
    session: sesion(),
    justFinished: false,
    exerciseReps: {},
    ...overrides,
  };
}

describe("estadoNotificacionEntreno (F13.6)", () => {
  it("sin sesión ni rutina no hay notificación", () => {
    expect(
      estadoNotificacionEntreno(
        estado({ session: null, routine: null }),
      ),
    ).toBeNull();
  });

  it("con la sesión completada no hay notificación", () => {
    expect(
      estadoNotificacionEntreno(estado({ session: sesion({ completed: true }) })),
    ).toBeNull();
  });

  it("con justFinished no hay notificación aunque la sesión siga enlazada", () => {
    expect(estadoNotificacionEntreno(estado({ justFinished: true }))).toBeNull();
  });

  it("el título es el ejercicio actual", () => {
    const aviso = estadoNotificacionEntreno(
      estado({ currentExerciseIndex: 1, currentSet: 1 }),
    );
    expect(aviso?.title).toBe("Fondos");
  });

  it("sin ejercicio actual cae al nombre de la rutina y luego a Entreno", () => {
    expect(
      estadoNotificacionEntreno(estado({ routine: null }))?.title,
    ).toBe("Push");
    expect(
      estadoNotificacionEntreno(
        estado({ routine: null, session: sesion({ routineName: undefined }) }),
      )?.title,
    ).toBe("Entreno");
  });

  it("calcula serie y porcentaje de series completadas", () => {
    const inicio = estadoNotificacionEntreno(estado());
    expect(inicio?.text).toBe("Serie 1/3 · 0 % completado");
    expect(inicio?.resting).toBe(false);

    // 3 series del primer ejercicio + 1 hecha del segundo = 4 de 7 (57 %).
    const avance = estadoNotificacionEntreno(
      estado({ currentExerciseIndex: 1, currentSet: 2 }),
    );
    expect(avance?.text).toBe("Serie 2/4 · 57 % completado");
    expect(avance?.title).toBe("Fondos");
  });

  it("tiene en cuenta las rondas de la rutina", () => {
    const conRondas: Routine = { ...rutina, rounds: 2 };
    // Ronda 2: 7 series de la ronda 1 + 3 del ejercicio 1 = 10 de 14 (71 %).
    const aviso = estadoNotificacionEntreno(
      estado({
        routine: conRondas,
        currentRound: 2,
        currentExerciseIndex: 1,
        currentSet: 1,
      }),
    );
    expect(aviso?.text).toBe("Serie 1/4 · 71 % completado");
  });

  it("en descanso indica serie siguiente y resting true", () => {
    const aviso = estadoNotificacionEntreno(
      estado({ currentSet: 2, isResting: true }),
    );
    expect(aviso?.text).toBe("Descanso · siguiente: serie 2/3");
    expect(aviso?.resting).toBe(true);
  });

  it("en descanso con segundos restantes muestra la cuenta atrás (F14.5)", () => {
    const aviso = estadoNotificacionEntreno(
      estado({ currentSet: 2, isResting: true, restTimeRemaining: 75 }),
    );
    expect(aviso?.text).toBe("Descanso · 1:15 · siguiente: serie 2/3");
    expect(aviso?.resting).toBe(true);

    const casi = estadoNotificacionEntreno(
      estado({ currentSet: 2, isResting: true, restTimeRemaining: 9 }),
    );
    expect(casi?.text).toBe("Descanso · 0:09 · siguiente: serie 2/3");
  });

  it("el contador baja al cambiar los segundos y desaparece al dejar el descanso", () => {
    const diez = estadoNotificacionEntreno(
      estado({ currentSet: 2, isResting: true, restTimeRemaining: 10 }),
    );
    const nueve = estadoNotificacionEntreno(
      estado({ currentSet: 2, isResting: true, restTimeRemaining: 9 }),
    );
    expect(diez?.text).toBe("Descanso · 0:10 · siguiente: serie 2/3");
    expect(nueve?.text).toBe("Descanso · 0:09 · siguiente: serie 2/3");

    const trasDescanso = estadoNotificacionEntreno(
      estado({ currentSet: 2, isResting: false, restTimeRemaining: 0 }),
    );
    expect(trasDescanso?.text).toBe("Serie 2/3 · 14 % completado");
    expect(trasDescanso?.text).not.toContain("Descanso");
    expect(trasDescanso?.text).not.toContain("0:00");
  });

  it("al acabar el descanso avisa con texto y nunca se queda en 0", () => {
    const aviso = estadoNotificacionEntreno(
      estado({ currentSet: 2, isResting: true, restTimeRemaining: 0 }),
    );
    expect(aviso?.text).toBe("Descanso terminado · siguiente: serie 2/3");
    expect(aviso?.text).not.toContain("0:00");
    expect(aviso?.resting).toBe(true);
  });

  it("al cambiar de serie el contador se reinicia con la nueva serie", () => {
    const serie2 = estadoNotificacionEntreno(
      estado({ currentSet: 2, isResting: true, restTimeRemaining: 2 }),
    );
    const serie3 = estadoNotificacionEntreno(
      estado({ currentSet: 3, isResting: true, restTimeRemaining: 75 }),
    );
    expect(serie2?.text).toBe("Descanso · 0:02 · siguiente: serie 2/3");
    expect(serie3?.text).toBe("Descanso · 1:15 · siguiente: serie 3/3");
    expect(serie3?.sessionId).toBe("s1");
  });

  it("con el ejercicio fuera de rango usa 3 series por defecto y no rompe", () => {
    const aviso = estadoNotificacionEntreno(
      estado({ currentExerciseIndex: 99, currentSet: 1 }),
    );
    expect(aviso).not.toBeNull();
    expect(aviso?.title).toBe("Push");
    expect(aviso?.text).toBe("Serie 1/3 · 100 % completado");
  });

  it("respeta la serie del ejercicio actual aunque sean 5", () => {
    const cinco: Routine = {
      ...rutina,
      exercises: [ejercicio("ex1", "Plancha", 5, "40 s")],
    };
    const aviso = estadoNotificacionEntreno(
      estado({ routine: cinco, currentSet: 3, isResting: true }),
    );
    expect(aviso?.text).toBe("Descanso · siguiente: serie 3/5");
  });
});

describe("textoDescansoNotificacion (F14.5)", () => {
  it("formatea la cuenta atrás con minutos y segundos a dos cifras", () => {
    expect(textoDescansoNotificacion(75, 2, 3)).toBe(
      "Descanso · 1:15 · siguiente: serie 2/3",
    );
    expect(textoDescansoNotificacion(45, 1, 4)).toBe(
      "Descanso · 0:45 · siguiente: serie 1/4",
    );
    expect(textoDescansoNotificacion(5, 3, 5)).toBe(
      "Descanso · 0:05 · siguiente: serie 3/5",
    );
  });

  it("al agotarse avisa con texto en vez de 0:00", () => {
    expect(textoDescansoNotificacion(0, 2, 3)).toBe(
      "Descanso terminado · siguiente: serie 2/3",
    );
    expect(textoDescansoNotificacion(-4, 2, 3)).toBe(
      "Descanso terminado · siguiente: serie 2/3",
    );
  });

  it("sin contador conserva el texto de la serie siguiente", () => {
    expect(textoDescansoNotificacion(undefined, 2, 3)).toBe(
      "Descanso · siguiente: serie 2/3",
    );
    expect(textoDescansoNotificacion(Number.NaN, 2, 3)).toBe(
      "Descanso · siguiente: serie 2/3",
    );
  });
});

describe("repsPorDefecto (F13.6)", () => {
  it("toma el último número del texto de reps", () => {
    expect(repsPorDefecto({ reps: "8-12" })).toBe(12);
    expect(repsPorDefecto({ reps: "10" })).toBe(10);
    expect(repsPorDefecto({ reps: "40 s" })).toBe(40);
  });

  it("cae a 10 si no hay número ni ejercicio", () => {
    expect(repsPorDefecto({ reps: "" })).toBe(10);
    expect(repsPorDefecto({ reps: "al fallo" })).toBe(10);
    expect(repsPorDefecto(null)).toBe(10);
    expect(repsPorDefecto(undefined)).toBe(10);
  });
});

describe("accionDeTeclaVolumen (F13.6)", () => {
  it("subir volumen completa serie siempre", () => {
    expect(accionDeTeclaVolumen("up", false)).toBe("complete");
    expect(accionDeTeclaVolumen("up", true)).toBe("complete");
  });

  it("bajar volumen solo salta el descanso si hay descanso", () => {
    expect(accionDeTeclaVolumen("down", true)).toBe("skipRest");
    expect(accionDeTeclaVolumen("down", false)).toBeNull();
  });
});

describe("esPantallaDeEntreno (F13.6)", () => {
  it("reconoce las pantallas de entreno activo con o sin barra/.html", () => {
    expect(esPantallaDeEntreno("/workout/guided")).toBe(true);
    expect(esPantallaDeEntreno("/workout/individual")).toBe(true);
    expect(esPantallaDeEntreno("/workout/individual/")).toBe(true);
    expect(esPantallaDeEntreno("/workout/guided.html")).toBe(true);
    expect(esPantallaDeEntreno("/workout/individual?x=1")).toBe(true);
  });

  it("no confunde otras rutas con el entreno activo", () => {
    expect(esPantallaDeEntreno("/workout/complete")).toBe(false);
    expect(esPantallaDeEntreno("/workout/hoy")).toBe(false);
    expect(esPantallaDeEntreno("/")).toBe(false);
    expect(esPantallaDeEntreno("")).toBe(false);
    expect(esPantallaDeEntreno(null)).toBe(false);
    expect(esPantallaDeEntreno(undefined)).toBe(false);
  });
});

describe("ejecutarAccionControl (F13.6)", () => {
  function storeFalso(overrides: Partial<EstadoEntrenoParaAviso> = {}) {
    const activo = estado(overrides);
    const store = {
      activeWorkout: activo,
      completeSet: vi.fn(),
      skipRest: vi.fn(),
      skipWork: vi.fn(),
      setExerciseReps: vi.fn(),
      finishWorkout: vi.fn(),
    } satisfies StoreControlEntreno;
    return store;
  }

  it("complete usa las reps por defecto y llama a setExerciseReps y completeSet", () => {
    const store = storeFalso({ currentSet: 2 });
    expect(ejecutarAccionControl("complete", store)).toBe(true);
    expect(store.skipWork).not.toHaveBeenCalled();
    expect(store.setExerciseReps).toHaveBeenCalledWith("ex1", 12);
    expect(store.completeSet).toHaveBeenCalledWith(
      0,
      2,
      undefined,
      12,
      undefined,
      undefined,
    );
  });

  it("complete usa las reps guardadas si existen", () => {
    const store = storeFalso({ exerciseReps: { ex1: 9 } });
    expect(ejecutarAccionControl("complete", store)).toBe(true);
    expect(store.setExerciseReps).toHaveBeenCalledWith("ex1", 9);
    expect(store.completeSet).toHaveBeenCalledWith(
      0,
      1,
      undefined,
      9,
      undefined,
      undefined,
    );
  });

  it("complete corta el trabajo por tiempo si isWorking", () => {
    const store = storeFalso({ isWorking: true });
    expect(ejecutarAccionControl("complete", store)).toBe(true);
    expect(store.skipWork).toHaveBeenCalledTimes(1);
    expect(store.completeSet).toHaveBeenCalledTimes(1);
  });

  it("skipRest solo actúa si hay descanso en curso", () => {
    const sinDescanso = storeFalso({ isResting: false });
    expect(ejecutarAccionControl("skipRest", sinDescanso)).toBe(false);
    expect(sinDescanso.skipRest).not.toHaveBeenCalled();

    const conDescanso = storeFalso({ isResting: true });
    expect(ejecutarAccionControl("skipRest", conDescanso)).toBe(true);
    expect(conDescanso.skipRest).toHaveBeenCalledTimes(1);
  });

  it("finish llama a finishWorkout", () => {
    const store = storeFalso();
    expect(ejecutarAccionControl("finish", store)).toBe(true);
    expect(store.finishWorkout).toHaveBeenCalledTimes(1);
  });

  it("sin sesión, sesión completada o justFinished devuelve false y no toca el store", () => {
    for (const accion of ["complete", "skipRest", "finish"] as const) {
      const sinSesion = storeFalso({ session: null, routine: null, isResting: true });
      expect(ejecutarAccionControl(accion, sinSesion)).toBe(false);
      expect(sinSesion.completeSet).not.toHaveBeenCalled();
      expect(sinSesion.skipRest).not.toHaveBeenCalled();
      expect(sinSesion.finishWorkout).not.toHaveBeenCalled();

      const completada = storeFalso({
        session: sesion({ completed: true }),
        isResting: true,
      });
      expect(ejecutarAccionControl(accion, completada)).toBe(false);

      const recienTerminado = storeFalso({ justFinished: true, isResting: true });
      expect(ejecutarAccionControl(accion, recienTerminado)).toBe(false);
    }
  });
});
