import { describe, it, expect } from "vitest";
import {
  BACKUP_APP_ID,
  BackupParseError,
  backupFileName,
  buildBackupPayload,
  mergeLastExerciseWeights,
  parseBackupJson,
  planRoutineRestore,
  restoreSummary,
} from "./backup";
import type { Routine, WeightEntry, WorkoutSession } from "./types";

// La copia de seguridad JSON (F3.1). Lo que decide sin WebView: cómo se
// construye el archivo, qué se acepta al restaurar (con sus mensajes de
// error para el usuario), el nombre del fichero y la fusión de la última
// marca por ejercicio. El camino nativo (escribir + compartir) se prueba
// en `backup-save.test.ts` y en el emulador.

const SESION: WorkoutSession = {
  id: "s-1",
  clientId: "c-1",
  ownerUserId: "u-1",
  createdAt: "2026-09-01T10:00:00.000Z",
  modifiedAt: "2026-09-01T10:00:00.000Z",
  version: 1,
  routineId: 1,
  routineName: "Día 1: Empuje",
  mode: "individual",
  startTime: "2026-09-01T10:00:00.000Z",
  endTime: "2026-09-01T10:40:00.000Z",
  completed: true,
  exercises: [
    {
      id: "e-1",
      clientId: "c-1",
      ownerUserId: "u-1",
      createdAt: "2026-09-01T10:05:00.000Z",
      modifiedAt: "2026-09-01T10:05:00.000Z",
      version: 1,
      exerciseId: "ex-1",
      exerciseName: "Press de Banca Plano",
      order: 0,
      sets: [
        {
          id: "set-1",
          clientId: "c-1",
          ownerUserId: "u-1",
          createdAt: "2026-09-01T10:05:00.000Z",
          modifiedAt: "2026-09-01T10:05:00.000Z",
          version: 1,
          setNumber: 1,
          weight: 40,
          reps: 12,
          completed: true,
          timestamp: "2026-09-01T10:05:00.000Z",
        },
      ],
    },
  ],
};

const PESAJE: WeightEntry = {
  id: "w-1",
  clientId: "c-1",
  ownerUserId: "u-1",
  createdAt: "2026-09-01T00:00:00.000Z",
  modifiedAt: "2026-09-01T00:00:00.000Z",
  version: 1,
  weight: 80.5,
  date: "2026-09-01",
};

const RUTINA: Routine = {
  id: "custom-1759000000000",
  day: 18,
  title: "Mi Rutina de Empuje",
  subtitle: "2 ejercicios configurados a medida",
  type: "strength",
  duration: "24 min",
  difficulty: "Intermedio",
  equipment: "Personalizado",
  categoryTag: "personalizado",
  coverImage: "/images/exercises/classic_push_ups/screen.webp",
  createdAt: "2026-10-01T09:00:00.000Z",
  exercises: [
    {
      id: "ex-press",
      name: "Press de Banca Plano",
      sets: 4,
      reps: "10",
      restSeconds: 90,
      equipment: "dumbbells",
      image: "/images/exercises/classic_push_ups/screen.webp",
      category: "chest",
      difficulty: "Intermedio",
    },
    {
      id: "ex-curl",
      name: "Curl de Bíceps Clásico",
      sets: 3,
      reps: "12",
      restSeconds: 60,
      equipment: "dumbbells",
      category: "biceps",
    },
  ],
};

describe("buildBackupPayload — forma del archivo exportado", () => {
  it("incluye app, versión, fecha, usuario, sesiones, pesajes, marcas y rutinas", () => {
    const payload = buildBackupPayload({
      version: "8.5.94",
      user: { id: "u-1", username: "Xam", email: "xam@fortixam.com" },
      sessions: [SESION],
      weights: [PESAJE],
      lastExerciseWeights: { "ex-1": 40 },
      routines: [RUTINA],
      exportedAt: "2026-10-03T08:00:00.000Z",
    });

    expect(payload.app).toBe(BACKUP_APP_ID);
    expect(payload.version).toBe("8.5.94");
    expect(payload.exportedAt).toBe("2026-10-03T08:00:00.000Z");
    expect(payload.user.username).toBe("Xam");
    expect(payload.sessions).toHaveLength(1);
    expect(payload.weights).toHaveLength(1);
    expect(payload.lastExerciseWeights).toEqual({ "ex-1": 40 });
    expect(payload.routines).toEqual([RUTINA]);
  });

  it("sin datos deja arrays vacíos, no undefined", () => {
    const payload = buildBackupPayload({
      version: "8.5.34",
      sessions: [],
      weights: [],
      lastExerciseWeights: {},
      exportedAt: "2026-10-03T08:00:00.000Z",
    });

    expect(payload.sessions).toEqual([]);
    expect(payload.weights).toEqual([]);
    expect(payload.lastExerciseWeights).toEqual({});
    expect(payload.routines).toEqual([]);
    expect(payload.user).toEqual({});
    // Y el timestamp por defecto es ISO válido
    const auto = buildBackupPayload({ version: "1", sessions: [], weights: [], lastExerciseWeights: {} });
    expect(Number.isNaN(new Date(auto.exportedAt).getTime())).toBe(false);
  });
});

describe("parseBackupJson — lectura y validación de una copia", () => {
  it("lee una copia completa y cuenta lo que trae", () => {
    const payload = buildBackupPayload({
      version: "8.5.34",
      sessions: [SESION],
      weights: [PESAJE],
      lastExerciseWeights: { "ex-1": 40, "ex-2": 22.5 },
      routines: [RUTINA],
      exportedAt: "2026-10-03T08:00:00.000Z",
    });

    const parsed = parseBackupJson(JSON.stringify(payload));
    expect(parsed.sessions).toHaveLength(1);
    expect(parsed.weights).toHaveLength(1);
    expect(parsed.lastExerciseWeights).toEqual({ "ex-1": 40, "ex-2": 22.5 });
    expect(parsed.routines).toHaveLength(1);
    expect(parsed.routines[0].title).toBe("Mi Rutina de Empuje");
    expect(parsed.counts).toEqual({ sessions: 1, weights: 1, lastWeights: 2, routines: 1 });
    expect(parsed.exportedAt).toBe("2026-10-03T08:00:00.000Z");
  });

  it("acepta copias antiguas sin lastExerciseWeights ni rutinas", () => {
    const oldStyle = {
      app: "FORTIXAM",
      version: "8.5.20",
      exportedAt: "2026-09-10T08:00:00.000Z",
      user: { id: "u-1", username: "Xam" },
      sessions: [SESION],
      weights: [PESAJE],
    };

    const parsed = parseBackupJson(JSON.stringify(oldStyle));
    expect(parsed.sessions).toHaveLength(1);
    expect(parsed.weights).toHaveLength(1);
    expect(parsed.lastExerciseWeights).toEqual({});
    expect(parsed.routines).toEqual([]);
    expect(parsed.counts.lastWeights).toBe(0);
    expect(parsed.counts.routines).toBe(0);
  });

  it("con texto sin JSON explica que el archivo no es válido", () => {
    expect(() => parseBackupJson("esto no es json")).toThrowError(BackupParseError);
    try {
      parseBackupJson("esto no es json");
    } catch (err) {
      expect((err as BackupParseError).code).toBe("invalid-json");
      expect((err as BackupParseError).userMessage).toContain("no es un JSON válido");
    }
  });

  it("con un JSON de otra app dice claramente que no es de FORTIXAM", () => {
    try {
      parseBackupJson(JSON.stringify({ app: "OTRA-APP", sessions: [SESION] }));
      throw new Error("no debería llegar aquí");
    } catch (err) {
      expect((err as BackupParseError).code).toBe("not-fortixam");
      expect((err as BackupParseError).userMessage).toContain("no es una copia de seguridad de FORTIXAM");
    }
  });

  it("con un array suelto (no objeto) tampoco lo acepta", () => {
    expect(() => parseBackupJson(JSON.stringify([1, 2, 3]))).toThrowError(BackupParseError);
  });

  it("con una copia vacía avisa de que no había nada", () => {
    try {
      parseBackupJson(JSON.stringify({ app: "FORTIXAM", sessions: [], weights: [] }));
      throw new Error("no debería llegar aquí");
    } catch (err) {
      expect((err as BackupParseError).code).toBe("empty");
      expect((err as BackupParseError).userMessage).toContain("no contiene entrenamientos");
    }
  });

  it("ignora basura dentro de los arrays y de las marcas", () => {
    const parsed = parseBackupJson(
      JSON.stringify({
        app: "FORTIXAM",
        sessions: [SESION, null, 42, "texto", { sinId: true }],
        weights: [PESAJE, { noEsPeso: true }, { weight: "pesado" }, { id: "w-2", weight: 79 }],
        lastExerciseWeights: { ok: 40, malo: "mucho", tambienMal: null },
        routines: [
          RUTINA,
          null,
          "texto",
          { id: "sin-titulo", exercises: [{ name: "X", sets: 3, reps: "10", restSeconds: 60, equipment: "both" }] },
          { id: "sin-ejercicios", title: "Vacía", exercises: [] },
        ],
      }),
    );

    // Solo entran sesiones con id, pesos numéricos y rutinas con título y ejercicios.
    expect(parsed.counts.sessions).toBe(1);
    expect(parsed.counts.weights).toBe(2);
    expect(parsed.lastExerciseWeights).toEqual({ ok: 40 });
    expect(parsed.counts.routines).toBe(1);
    expect(parsed.routines[0].id).toBe("custom-1759000000000");
  });
});

describe("backupFileName — nombre determinista del archivo", () => {
  it("normaliza el usuario y pone la fecha", () => {
    expect(backupFileName("Xam", "2026-10-03T08:00:00.000Z")).toBe(
      "fortixam-backup-xam-2026-10-03.json",
    );
  });

  it("con caracteres raros los convierte en guiones bajos", () => {
    expect(backupFileName("Antonio & Rocío", "2026-11-14T00:00:00.000Z")).toBe(
      "fortixam-backup-antonio___roc_o-2026-11-14.json",
    );
  });

  it("sin usuario usa 'usuario'", () => {
    expect(backupFileName(undefined, "2026-10-03T08:00:00.000Z")).toBe(
      "fortixam-backup-usuario-2026-10-03.json",
    );
  });
});

describe("mergeLastExerciseWeights — no pisar lo más reciente", () => {
  it("rellena lo que falta sin tocar lo que ya hay", () => {
    const merged = mergeLastExerciseWeights(
      { "ex-1": 45 },
      { "ex-1": 40, "ex-2": 22.5 },
    );
    expect(merged).toEqual({ "ex-1": 45, "ex-2": 22.5 });
  });

  it("en instalación nueva todo viene del archivo", () => {
    expect(mergeLastExerciseWeights({}, { "ex-1": 40 })).toEqual({ "ex-1": 40 });
  });

  it("tolera entradas vacías o basura", () => {
    expect(mergeLastExerciseWeights(undefined, undefined)).toEqual({});
    expect(mergeLastExerciseWeights({}, { "ex-1": NaN })).toEqual({});
  });
});

describe("restoreSummary — el aviso que ve el usuario", () => {
  it("cuenta entrenamientos, pesajes y marcas", () => {
    expect(restoreSummary({ sessions: 12, weights: 3, lastWeights: 8 })).toBe(
      "¡Datos restaurados! 12 entrenamientos, 3 pesajes, 8 marcas por ejercicio.",
    );
  });

  it("con singular no dice '1 entrenamientos'", () => {
    expect(restoreSummary({ sessions: 1, weights: 1, lastWeights: 1 })).toBe(
      "¡Datos restaurados! 1 entrenamiento, 1 pesaje, 1 marca por ejercicio.",
    );
  });

  it("sin nada que restaurar lo dice", () => {
    expect(restoreSummary({ sessions: 0, weights: 0, lastWeights: 0 })).toBe(
      "No había nada que restaurar.",
    );
  });

  it("dice cuántas rutinas entraron, en singular y en plural (F15.1)", () => {
    expect(restoreSummary({ sessions: 12, weights: 3, routines: 2, lastWeights: 8 })).toBe(
      "¡Datos restaurados! 12 entrenamientos, 3 pesajes, 2 rutinas, 8 marcas por ejercicio.",
    );
    expect(restoreSummary({ sessions: 0, weights: 0, routines: 1, lastWeights: 0 })).toBe(
      "¡Datos restaurados! 1 rutina.",
    );
    // Sin rutinas el aviso de siempre no cambia.
    expect(restoreSummary({ sessions: 1, weights: 0, routines: 0, lastWeights: 0 })).toBe(
      "¡Datos restaurados! 1 entrenamiento.",
    );
  });
});

describe("rutinas en la copia de seguridad (F15.1)", () => {
  it("una copia solo con rutinas es válida y no se queja de vacía", () => {
    const parsed = parseBackupJson(JSON.stringify({ app: "FORTIXAM", routines: [RUTINA] }));
    expect(parsed.counts.routines).toBe(1);
    expect(parsed.sessions).toEqual([]);
    expect(parsed.weights).toEqual([]);
    expect(parsed.routines[0].title).toBe("Mi Rutina de Empuje");
    expect(parsed.routines[0].exercises).toHaveLength(2);
  });

  it("la rutina vuelve igual a «Mis Rutinas» (mismos ejercicios y presentación)", () => {
    const parsed = parseBackupJson(JSON.stringify({ app: "FORTIXAM", routines: [RUTINA] }));
    expect(parsed.routines[0]).toEqual(RUTINA);
  });

  it("sanea una rutina con ejercicios incompletos sin romper la restauración", () => {
    const parsed = parseBackupJson(
      JSON.stringify({
        app: "FORTIXAM",
        routines: [
          {
            id: "custom-rota",
            title: "Rutina a medias",
            exercises: [
              { name: "Sentadilla", sets: 4, reps: "8", restSeconds: 120, equipment: "dumbbells" },
              { name: "", sets: 3, reps: "10", restSeconds: 60 },
              { name: "Sin series", sets: 0, reps: "10", restSeconds: 60 },
              { sinNombre: true },
            ],
          },
        ],
      }),
    );

    expect(parsed.routines).toHaveLength(1);
    const rutina = parsed.routines[0];
    expect(rutina.id).toBe("custom-rota");
    expect(rutina.categoryTag).toBe("personalizado");
    expect(rutina.day).toBe(18);
    expect(rutina.exercises).toHaveLength(1);
    expect(rutina.exercises[0]).toMatchObject({ name: "Sentadilla", sets: 4, reps: "8", restSeconds: 120 });
  });

  it("planRoutineRestore: en un móvil sin rutinas entran todas con su dueño", () => {
    const plan = planRoutineRestore({ incoming: [RUTINA], existing: [], ownerUserId: "u-2" });
    expect(plan.added).toBe(1);
    expect(plan.skipped).toBe(0);
    expect(plan.toSave[0]).toMatchObject({
      id: RUTINA.id,
      title: RUTINA.title,
      ownerUserId: "u-2",
      deleted: false,
    });
    expect(plan.toSave[0].exercises).toEqual(RUTINA.exercises);
  });

  it("planRoutineRestore: no duplica la que ya está (por id)", () => {
    const plan = planRoutineRestore({ incoming: [RUTINA], existing: [RUTINA], ownerUserId: "u-1" });
    expect(plan.added).toBe(0);
    expect(plan.skipped).toBe(1);
    expect(plan.toSave).toEqual([]);
  });

  it("planRoutineRestore: no duplica por contenido aunque el id sea otro", () => {
    const mismaDeOtroMovil: Routine = {
      ...RUTINA,
      id: "custom-1760000000000",
      title: "  mi rutina de EMPUJE ",
    };
    const plan = planRoutineRestore({
      incoming: [mismaDeOtroMovil],
      existing: [RUTINA],
      ownerUserId: "u-1",
    });
    expect(plan.added).toBe(0);
    expect(plan.skipped).toBe(1);
  });

  it("planRoutineRestore: restaura solo las nuevas y avisa de las saltadas", () => {
    const nueva: Routine = {
      ...RUTINA,
      id: "custom-nueva",
      title: "Rutina nueva",
      exercises: [{ ...RUTINA.exercises[0], id: "ex-squat", name: "Sentadilla", sets: 5 }],
    };
    const plan = planRoutineRestore({
      incoming: [RUTINA, nueva, { ...nueva, id: "custom-nueva-2" }],
      existing: [RUTINA],
      ownerUserId: "u-1",
    });
    expect(plan.added).toBe(1);
    expect(plan.skipped).toBe(2);
    expect(plan.toSave.map((routine) => routine.id)).toEqual(["custom-nueva"]);
  });
});
