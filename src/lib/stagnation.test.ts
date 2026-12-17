import { describe, expect, it } from "vitest";
import { getStagnation, describeMark, STAGNATION_SESSIONS } from "./stagnation";
import type { Exercise, SetLog, WorkoutSession } from "./types";

const PRESS: Exercise = {
  id: "d1-1",
  name: "Press de Banca Plano",
  sets: 3,
  reps: "10-12",
  restSeconds: 90,
  equipment: "dumbbells",
  category: "chest",
};

function set(number: number, weight: number, reps: number, completed = true): SetLog {
  return {
    id: `set-${number}-${weight}-${reps}-${completed}`,
    setNumber: number,
    weight,
    reps,
    completed,
    timestamp: "2026-12-01T10:00:00.000Z",
  } as SetLog;
}

/** Sesión completada hace `daysAgo` días con las series indicadas. */
function session(
  daysAgo: number,
  sets: Array<[number, number] | [number, number, boolean]>,
  overrides: Partial<WorkoutSession> = {},
): WorkoutSession {
  const date = new Date(Date.UTC(2026, 11, 15, 18, 0) - daysAgo * 86_400_000).toISOString();
  return {
    id: `s-${daysAgo}`,
    routineId: 1,
    mode: "guided",
    startTime: date,
    endTime: date,
    completed: true,
    exercises: [
      {
        id: `log-${daysAgo}`,
        exerciseId: PRESS.id,
        exerciseName: PRESS.name,
        order: 0,
        sets: sets.map(([weight, reps, completed = true], i) =>
          set(i + 1, weight, reps, completed),
        ),
      },
    ],
    ...overrides,
  } as WorkoutSession;
}

/** Tres sesiones iguales de 40 kg × 10 en 3 series. */
function threeIdentical(): WorkoutSession[] {
  const sets: Array<[number, number]> = [
    [40, 10],
    [40, 10],
    [40, 10],
  ];
  return [session(2, sets), session(5, sets), session(8, sets)];
}

describe("aviso de estancamiento (F14.2)", () => {
  it("tres sesiones idénticas muestran el aviso", () => {
    const info = getStagnation(threeIdentical(), PRESS);

    expect(info.stagnant).toBe(true);
    expect(info.streak).toBe(STAGNATION_SESSIONS);
    expect(info.records).toBe(3);
    expect(info.mark).toEqual({ weight: 40, reps: 10, sets: 3 });
    expect(info.markLabel).toBe("40 kg × 10 reps · 3 series");
    expect(info.suggestion?.title).toBeTruthy();
    expect(info.suggestion?.detail).toBeTruthy();
  });

  it("añadir una serie lo quita", () => {
    const sets: Array<[number, number]> = [
      [40, 10],
      [40, 10],
      [40, 10],
    ];
    const added: Array<[number, number]> = [...sets, [40, 10]];
    const sessions = [
      session(2, added),
      session(5, sets),
      session(8, sets),
      session(11, sets),
    ];

    const info = getStagnation(sessions, PRESS);

    expect(info.stagnant).toBe(false);
    expect(info.streak).toBe(1);
    expect(info.records).toBe(4);
  });

  it("no salta con menos de tres registros", () => {
    const sets: Array<[number, number]> = [
      [40, 10],
      [40, 10],
      [40, 10],
    ];
    const info = getStagnation([session(2, sets), session(5, sets)], PRESS);

    expect(info.stagnant).toBe(false);
    expect(info.records).toBe(2);
    expect(info.suggestion).toBeUndefined();
  });

  it("no cuenta sesiones a medias ni series sin completar", () => {
    const sets: Array<[number, number]> = [
      [40, 10],
      [40, 10],
      [40, 10],
    ];
    const sessions = [
      ...threeIdentical(),
      // Sesión cancelada (no cuenta).
      session(20, sets, { completed: false }),
      // Sesión completada pero con las series sin hacer (no cuenta).
      session(25, [
        [40, 10, false],
        [40, 10, false],
      ]),
    ];

    const info = getStagnation(sessions, PRESS);

    expect(info.stagnant).toBe(true);
    expect(info.records).toBe(3);
  });

  it("una sesión distinta en medio corta la racha", () => {
    const sets: Array<[number, number]> = [
      [40, 10],
      [40, 10],
      [40, 10],
    ];
    const diff: Array<[number, number]> = [
      [45, 8],
      [45, 8],
      [45, 8],
    ];
    const sessions = [session(2, sets), session(5, diff), session(8, sets), session(11, sets)];

    const info = getStagnation(sessions, PRESS);

    expect(info.stagnant).toBe(false);
    expect(info.streak).toBe(1);
  });

  it("tres iguales después de una distinta sí avisan", () => {
    const sets: Array<[number, number]> = [
      [40, 10],
      [40, 10],
      [40, 10],
    ];
    const diff: Array<[number, number]> = [
      [45, 8],
      [45, 8],
      [45, 8],
    ];
    const sessions = [
      session(2, sets),
      session(5, sets),
      session(8, sets),
      session(11, diff),
      session(14, diff),
    ];

    const info = getStagnation(sessions, PRESS);

    expect(info.stagnant).toBe(true);
    expect(info.streak).toBe(3);
    expect(info.records).toBe(5);
  });

  it("sugiere subir una serie cuando está en el tope del rango", () => {
    const sets: Array<[number, number]> = [
      [40, 12],
      [40, 12],
      [40, 12],
    ];
    const info = getStagnation(
      [session(2, sets), session(5, sets), session(8, sets)],
      PRESS,
    );

    expect(info.suggestion?.kind).toBe("add-set");
    expect(info.suggestion?.detail).toContain("de 3 a 4");
    expect(info.suggestion?.detail).toContain("40 kg");
  });

  it("sugiere bajar peso y subir reps cuando está dentro del rango", () => {
    const info = getStagnation(threeIdentical(), PRESS);

    expect(info.suggestion?.kind).toBe("reps");
    expect(info.suggestion?.detail).toContain("35 kg");
    expect(info.suggestion?.detail).toContain("12 repeticiones");
  });

  it("cuarta sesión igual: propone cambiar el rango", () => {
    const sets: Array<[number, number]> = [
      [40, 12],
      [40, 12],
      [40, 12],
    ];
    const sessions = [2, 5, 8, 11].map((d) => session(d, sets));

    const info = getStagnation(sessions, PRESS);

    expect(info.stagnant).toBe(true);
    expect(info.streak).toBe(4);
    expect(info.suggestion?.kind).toBe("range");
    expect(info.suggestion?.detail).toContain("8-10 repeticiones");
  });

  it("sin rango o por tiempo propone cambiar el estímulo", () => {
    const timed: Exercise = { ...PRESS, reps: "30s", workSeconds: 30 };
    const sets: Array<[number, number]> = [
      [0, 30],
      [0, 30],
      [0, 30],
    ];
    const info = getStagnation(
      [session(2, sets), session(5, sets), session(8, sets)],
      timed,
    );

    expect(info.stagnant).toBe(true);
    expect(info.suggestion?.kind).toBe("range");
  });

  it("peso corporal: suma repeticiones o una serie sin inventar kilos", () => {
    const bodyweight: Exercise = {
      ...PRESS,
      equipment: "dumbbells",
    };
    const sets: Array<[number, number]> = [
      [0, 12],
      [0, 12],
      [0, 12],
    ];
    const sessions = [session(2, sets), session(5, sets), session(8, sets)];

    const info = getStagnation(sessions, bodyweight);
    expect(info.stagnant).toBe(true);
    expect(info.markLabel).toBe("12 reps · 3 series");
    expect(info.suggestion?.kind).toBe("add-set");

    const mid: Array<[number, number]> = [
      [0, 10],
      [0, 10],
      [0, 10],
    ];
    const infoMid = getStagnation(
      [session(2, mid), session(5, mid), session(8, mid)],
      { ...bodyweight, reps: "10-12" },
    );
    expect(infoMid.suggestion?.kind).toBe("reps");
    expect(infoMid.suggestion?.detail).toContain("variante más difícil");
  });

  it("reconoce el ejercicio por nombre aunque el id sea de otro día", () => {
    const sets: Array<[number, number]> = [
      [40, 10],
      [40, 10],
      [40, 10],
    ];
    const sessions = [2, 5, 8].map((d) =>
      session(d, sets, {
        exercises: [
          {
            id: `log-${d}`,
            exerciseId: "d5-1",
            exerciseName: "Press de Banca Plano",
            order: 0,
            sets: [
              set(1, 40, 10),
              set(2, 40, 10),
              set(3, 40, 10),
            ],
          },
        ],
      } as Partial<WorkoutSession>),
    );

    const info = getStagnation(sessions, { ...PRESS, id: "d1-1" });

    expect(info.stagnant).toBe(true);
  });

  it("ignora otros ejercicios y no explota sin datos", () => {
    const other = session(2, [
      [40, 10],
      [40, 10],
    ]);
    other.exercises[0].exerciseId = "otro";
    other.exercises[0].exerciseName = "Otro ejercicio";

    expect(getStagnation([other, other, other], PRESS).stagnant).toBe(false);
    expect(getStagnation([], PRESS)).toEqual({ stagnant: false, streak: 0, records: 0 });
    expect(getStagnation(threeIdentical(), null)).toEqual({
      stagnant: false,
      streak: 0,
      records: 0,
    });
  });

  it("describe la marca con decimales españoles y singular", () => {
    expect(describeMark({ weight: 42.5, reps: 8, sets: 1 })).toBe(
      "42,5 kg × 8 reps · 1 serie",
    );
  });
});
