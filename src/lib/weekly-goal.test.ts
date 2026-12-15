import { describe, it, expect } from "vitest";
import {
  buildWeeklyGoal,
  describeWeeklyTotal,
  WEEKLY_MAX_PCT_LABEL,
} from "./weekly-goal";
import { buildMonthlyComparison } from "./monthly-comparison";
import type { MuscleSessionLike } from "./muscle-engine";
import { getPlanSemanal } from "./weekly-plans";

// El objetivo semanal (F13.5). Lo que se decide sin React: la ventana de lunes
// a domingo en hora local, la media de las cuatro semanas anteriores (solo las
// que tienen entreno), el reparto por grupo con la regla única del motor
// biomecánico y el aviso del tramo final —que calla en descanso obligatorio y
// sin historial—.
//
// Fechas locales a propósito: un entreno de las 23:30 del domingo pertenece a
// esa semana, no a la siguiente por el desfase con UTC.

/** Sesión completada con un ejercicio y series a una fecha local. */
function sessionAt(
  year: number,
  month: number,
  day: number,
  weight = 100,
  reps = 10,
  exerciseId = "press-banca",
  exerciseName = "Press de Banca Plano",
  hour = 18,
): MuscleSessionLike {
  return {
    completed: true,
    endTime: new Date(year, month, day, hour, 30).toISOString(),
    exercises: [
      {
        exerciseId,
        exerciseName,
        sets: [{ completed: true, weight, reps }],
      },
    ],
  };
}

/** Una sesión de press de banca de 100×10 en cada una de las 4 semanas. */
function historialCompleto(): MuscleSessionLike[] {
  // Sábado 12 dic 2026; las semanas anteriores empiezan el 30 nov, 23, 16 y 9.
  return [
    sessionAt(2026, 10, 30),
    sessionAt(2026, 10, 23),
    sessionAt(2026, 10, 16),
    sessionAt(2026, 10, 9),
  ];
}

const SABADO = new Date(2026, 11, 12, 12, 0); // 12 dic 2026
const VIERNES = new Date(2026, 11, 11, 12, 0);
const DOMINGO = new Date(2026, 11, 13, 12, 0);
const MARTES = new Date(2026, 11, 8, 12, 0);

const PLAN4 = getPlanSemanal("push-pull-4")!;

describe("buildWeeklyGoal — ventana y media", () => {
  it("la semana va de lunes a domingo y se etiqueta con fechas reales", () => {
    const goal = buildWeeklyGoal([], { today: SABADO });
    expect(goal.weekRangeLabel).toBe("7–13 dic");
    expect(goal.daysLeft).toBe(2);
  });

  it("la etiqueta cruza de mes sin partir la semana", () => {
    // Jueves 1 ene 2026: la semana empezó el lunes 29 dic 2025.
    const goal = buildWeeklyGoal([], { today: new Date(2026, 0, 1, 12, 0) });
    expect(goal.weekRangeLabel).toBe("29 dic – 4 ene");
  });

  it("cuenta solo los entrenos de esta semana (lunes a hoy)", () => {
    const goal = buildWeeklyGoal(
      [
        sessionAt(2026, 10, 6), // domingo pasado: fuera
        sessionAt(2026, 11, 7), // lunes: dentro
        sessionAt(2026, 11, 13), // domingo futuro: fuera
      ],
      { today: SABADO },
    );
    expect(goal.groups.find((g) => g.key === "chest")!.currentKg).toBe(1000);
  });

  it("suma el volumen efectivo con la regla única del motor biomecánico", () => {
    // Press de banca 100×10: pecho 1.000 + brazos 450 + hombros 450.
    const goal = buildWeeklyGoal([sessionAt(2026, 11, 8)], { today: SABADO });
    expect(goal.currentKg).toBe(1900);
    expect(goal.groups.find((g) => g.key === "chest")!.currentKg).toBe(1000);
    expect(goal.groups.find((g) => g.key === "arms")!.currentKg).toBe(450);
    expect(goal.groups.find((g) => g.key === "shoulders")!.currentKg).toBe(450);
  });

  it("la media es la de las cuatro semanas anteriores", () => {
    const goal = buildWeeklyGoal(
      [...historialCompleto(), sessionAt(2026, 11, 8, 50)],
      { today: SABADO },
    );
    expect(goal.weeksWithHistory).toBe(4);
    expect(goal.averageKg).toBe(1900);
    expect(goal.averageCaption).toBe(
      "Media de las 4 semanas anteriores: 1.900 kg",
    );
    expect(goal.ratioPct).toBe(50);
    expect(goal.ratioLabel).toBe("50 %");
  });

  it("no cuenta las semanas sin entreno como si fueran una semana normal", () => {
    // Solo dos semanas con datos: la media es de esas dos, no de cuatro.
    const goal = buildWeeklyGoal(
      [sessionAt(2026, 10, 30), sessionAt(2026, 10, 23)],
      { today: SABADO },
    );
    expect(goal.weeksWithHistory).toBe(2);
    expect(goal.averageKg).toBe(1900);
    expect(goal.averageCaption).toBe(
      "Media de tus 2 semanas con entreno: 1.900 kg",
    );
  });

  it("sin historial no hay media, ni porcentaje, ni aviso", () => {
    const goal = buildWeeklyGoal([sessionAt(2026, 11, 8, 50)], {
      today: SABADO,
    });
    expect(goal.hasHistory).toBe(false);
    expect(goal.averageKg).toBe(0);
    expect(goal.ratioPct).toBeNull();
    expect(goal.ratioLabel).toBe("");
    expect(goal.averageCaption).toBeNull();
    expect(goal.warning).toBeNull();
    expect(describeWeeklyTotal(goal)).toBe("950 kg");
  });

  it("acota una subida enorme en vez de enseñar un número absurdo", () => {
    const goal = buildWeeklyGoal(
      [...historialCompleto(), sessionAt(2026, 11, 8, 5000, 10)],
      { today: SABADO },
    );
    expect(goal.ratioPct).toBeGreaterThan(WEEKLY_MAX_PCT_LABEL);
    expect(goal.ratioLabel).toBe(`>${WEEKLY_MAX_PCT_LABEL} %`);
  });

  it("ignora sesiones sin completar, sin fecha o con fecha inválida", () => {
    const goal = buildWeeklyGoal(
      [
        { completed: false, endTime: new Date(2026, 11, 8, 18, 0).toISOString() },
        { completed: true, endTime: null },
        { completed: true, endTime: "no-es-una-fecha" },
        sessionAt(2026, 11, 8),
      ],
      { today: SABADO },
    );
    expect(goal.currentKg).toBe(1900);
  });

  it("no explota sin sesiones (undefined o null)", () => {
    expect(buildWeeklyGoal(undefined, { today: SABADO }).hasActivity).toBe(false);
    expect(buildWeeklyGoal(null, { today: SABADO }).hasActivity).toBe(false);
  });
});

describe("reparto por grupo muscular", () => {
  it("las cifras coinciden con la comparativa mensual", () => {
    // Lunes 1 jun 2026: el tramo de la comparativa mensual (1 jun) y la semana
    // del objetivo (1–7 jun) son el mismo día, así que deben dar lo mismo.
    const hoy = new Date(2026, 5, 1, 12, 0);
    const sessions = [sessionAt(2026, 5, 1)];
    const mensual = buildMonthlyComparison(sessions, { today: hoy });
    const semanal = buildWeeklyGoal(sessions, { today: hoy });

    expect(semanal.currentKg).toBe(mensual.currentTotalKg);
    for (const group of semanal.groups) {
      const mismo = mensual.groups.find((g) => g.key === group.key);
      expect(group.currentKg).toBe(mismo?.currentKg ?? 0);
    }
  });

  it("ordena por el peso de una semana normal, no por lo hecho esta semana", () => {
    // Piernas es el grupo fuerte del historial; el pecho, lo único de esta
    // semana. El objetivo que importa es piernas, aunque esta semana no se
    // haya tocado todavía.
    const historial = historialCompleto().map((s) =>
      sessionAt(2026, 10, new Date(s.endTime!).getDate(), 100, 10, "sentadilla", "Sentadillas Libres"),
    );
    const goal = buildWeeklyGoal(
      [...historial, sessionAt(2026, 11, 8, 200)],
      { today: SABADO },
    );
    expect(goal.groups[0].key).toBe("legs");
    expect(goal.groups.find((g) => g.key === "chest")!.currentKg).toBe(2000);
  });

  it("filtra los grupos sin actividad esta semana ni en el historial", () => {
    const goal = buildWeeklyGoal(
      [...historialCompleto(), sessionAt(2026, 11, 8, 30, 12, "curl-biceps", "Curl de Bíceps")],
      { today: SABADO },
    );
    // Solo brazos tiene actividad (el historial de banca solo toca pecho,
    // hombros y brazos).
    expect(goal.groups.map((g) => g.key).sort()).toEqual(["arms", "chest", "shoulders"]);
  });

  it("las barras comparten escala y el grupo más fuerte llega al 100 %", () => {
    const goal = buildWeeklyGoal(
      [...historialCompleto(), sessionAt(2026, 11, 8, 100)],
      { today: SABADO },
    );
    const max = Math.max(...goal.groups.map((g) => Math.max(g.currentKg, g.averageKg)));
    const fuerte = goal.groups.find(
      (g) => Math.max(g.currentKg, g.averageKg) === max,
    )!;
    expect(fuerte.currentBarPct === 100 || fuerte.averageBarPct === 100).toBe(true);
    // Todos los grupos con actividad tienen sus dos barras.
    for (const group of goal.groups) {
      expect(group.currentBarPct).toBeGreaterThanOrEqual(0);
      expect(group.averageBarPct).toBeGreaterThanOrEqual(0);
    }
  });

  it("un valor pequeño sigue teniendo una barra visible", () => {
    const goal = buildWeeklyGoal(
      [...historialCompleto(), sessionAt(2026, 11, 8, 1, 1, "curl-biceps", "Curl de Bíceps")],
      { today: SABADO },
    );
    const arms = goal.groups.find((g) => g.key === "arms")!;
    expect(arms.currentKg).toBeGreaterThan(0);
    expect(arms.currentBarPct).toBeGreaterThanOrEqual(4);
  });
});

describe("aviso de semana corta", () => {
  it("no avisa a mitad de semana aunque la semana vaya corta", () => {
    const goal = buildWeeklyGoal([...historialCompleto()], { today: MARTES });
    expect(goal.ratioPct).toBe(0);
    expect(goal.warning).toBeNull();
  });

  it("no avisa el viernes: aún quedan tres días", () => {
    const goal = buildWeeklyGoal(
      [...historialCompleto(), sessionAt(2026, 11, 8, 50)],
      { today: VIERNES },
    );
    expect(goal.daysLeft).toBe(3);
    expect(goal.warning).toBeNull();
  });

  it("avisa el sábado si va por debajo del 60 %", () => {
    const goal = buildWeeklyGoal(
      [...historialCompleto(), sessionAt(2026, 11, 8, 50)],
      { today: SABADO },
    );
    expect(goal.warning).toBe(
      "Semana corta: vas al 50 % de tu media y quedan 2 días.",
    );
    expect(goal.restNote).toBeNull();
  });

  it("el 60 % exacto no es 'por debajo del 60 %'", () => {
    const goal = buildWeeklyGoal(
      [...historialCompleto(), sessionAt(2026, 11, 8, 60)],
      { today: SABADO },
    );
    expect(goal.ratioPct).toBe(60);
    expect(goal.warning).toBeNull();
  });

  it("un kilo menos sí avisa", () => {
    const goal = buildWeeklyGoal(
      [...historialCompleto(), sessionAt(2026, 11, 8, 59)],
      { today: SABADO },
    );
    expect(goal.ratioPct).toBe(59);
    expect(goal.warning).toBe(
      "Semana corta: vas al 59 % de tu media y quedan 2 días.",
    );
  });

  it("no avisa sin historial aunque sea el tramo final", () => {
    const goal = buildWeeklyGoal([sessionAt(2026, 11, 8, 50)], {
      today: SABADO,
    });
    expect(goal.warning).toBeNull();
  });

  it("el descanso obligatorio calla el aviso y lo explica", () => {
    const goal = buildWeeklyGoal(
      [...historialCompleto(), sessionAt(2026, 11, 12, 50)],
      { today: DOMINGO, plan: PLAN4 },
    );
    expect(goal.daysLeft).toBe(1);
    expect(goal.isRestDay).toBe(true);
    expect(goal.isMandatoryRestDay).toBe(true);
    expect(goal.warning).toBeNull();
    expect(goal.restNote).toBe("Hoy toca descanso: el plan no pide más.");
  });

  it("el descanso opcional no impide el aviso: el plan deja entrenar", () => {
    const goal = buildWeeklyGoal(
      [...historialCompleto(), sessionAt(2026, 11, 8, 50)],
      { today: SABADO, plan: PLAN4 },
    );
    expect(goal.isRestDay).toBe(true);
    expect(goal.isMandatoryRestDay).toBe(false);
    expect(goal.warning).not.toBeNull();
  });

  it("sin plan, el tramo final avisa igual (no hay descanso que respetar)", () => {
    const goal = buildWeeklyGoal(
      [...historialCompleto(), sessionAt(2026, 11, 8, 50)],
      { today: SABADO, plan: null },
    );
    expect(goal.isRestDay).toBe(false);
    expect(goal.warning).not.toBeNull();
  });

  it("el domingo sin plan habla del último día", () => {
    const goal = buildWeeklyGoal(
      [...historialCompleto(), sessionAt(2026, 11, 12, 50)],
      { today: DOMINGO },
    );
    expect(goal.warning).toBe(
      "Semana corta: vas al 50 % de tu media y solo queda el día de hoy.",
    );
  });

  it("una semana por encima de la media no avisa", () => {
    const goal = buildWeeklyGoal(
      [...historialCompleto(), sessionAt(2026, 11, 8, 120)],
      { today: SABADO },
    );
    expect(goal.ratioPct).toBeGreaterThan(100);
    expect(goal.warning).toBeNull();
  });
});
