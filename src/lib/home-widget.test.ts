import { describe, expect, it } from "vitest";
import {
  buildHomeWidgetSnapshot,
  rutaDesdeDeepLink,
  EVENTO_PLAN_WIDGET,
} from "./home-widget";
import { routines } from "./data";
import { getPlanSemanal } from "./weekly-plans";
import { sesionDeHoy } from "./weekly-plan";
import type { WorkoutSession } from "./types";

/** Viernes 2026-12-11 a las 10:00 (hora local). */
const AHORA = new Date(2026, 11, 11, 10, 0, 0, 0);

/** Fecha del día ISO `dia` de la semana de `now`, a mediodía. */
function fechaDelDia(now: Date, dia: number): Date {
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  const offsetDesdeLunes = (base.getDay() + 6) % 7;
  base.setDate(base.getDate() - offsetDesdeLunes + (dia - 1));
  return base;
}

function sesion(overrides: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id: "sesion-1",
    clientId: "cliente-1",
    ownerUserId: "usuario-1",
    createdAt: "2026-12-01T09:00:00.000Z",
    modifiedAt: "2026-12-01T09:00:00.000Z",
    version: 1,
    routineId: 1,
    mode: "guided",
    startTime: "2026-12-01T09:00:00.000Z",
    exercises: [],
    completed: true,
    ...overrides,
  };
}

/** ISO de una fecha local concreta (para no depender de la zona del runner). */
function isoLocal(anio: number, mes: number, dia: number, hora: number): string {
  return new Date(anio, mes - 1, dia, hora, 0, 0).toISOString();
}

describe("buildHomeWidgetSnapshot", () => {
  const plan = getPlanSemanal("fullbody-3")!;

  it("incluye las siete claves y cada día coincide con sesionDeHoy()", () => {
    const snapshot = buildHomeWidgetSnapshot({ plan, sessions: [], now: AHORA });

    expect(Object.keys(snapshot.semana).sort()).toEqual([
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
    ]);

    for (let dia = 1; dia <= 7; dia += 1) {
      const sesionEsperada = sesionDeHoy(plan, fechaDelDia(AHORA, dia));
      const entrada = snapshot.semana[String(dia)];

      expect(entrada.etiqueta).toBe(sesionEsperada.etiqueta);
      expect(entrada.descanso).toBe(sesionEsperada.esDescanso);

      if (sesionEsperada.esDescanso) {
        expect(entrada.dias).toEqual([]);
        expect(entrada.ejercicios).toBe(0);
      } else {
        const rutina = routines.find((r) => r.day === sesionEsperada.dias[0])!;
        expect(entrada.dias).toEqual(sesionEsperada.dias);
        expect(entrada.titulo).toBe(rutina.title);
        expect(entrada.detalle).toContain(rutina.duration);
        expect(entrada.detalle).toContain(`${rutina.exercises.length} ejercicios`);
        expect(entrada.ejercicios).toBe(rutina.exercises.length);
      }
    }
  });

  it("en día de entreno usa el título y la duración de la rutina", () => {
    const snapshot = buildHomeWidgetSnapshot({ plan, sessions: [], now: AHORA });
    const rutina = routines.find((r) => r.day === 3)!;

    expect(snapshot.semana["5"].titulo).toBe(rutina.title);
    expect(snapshot.semana["5"].detalle).toBe(
      `${rutina.duration} · ${rutina.exercises.length} ejercicios`,
    );
    expect(snapshot.semana["5"].descanso).toBe(false);
    expect(snapshot.semana["5"].ejercicios).toBe(rutina.exercises.length);
  });

  it("distingue descanso obligatorio y opcional, y nombra el plan", () => {
    const snapshot = buildHomeWidgetSnapshot({ plan, sessions: [], now: AHORA });

    // Martes = descanso opcional en fullbody-3.
    expect(snapshot.semana["2"].descanso).toBe(true);
    expect(snapshot.semana["2"].opcional).toBe(true);
    expect(snapshot.semana["2"].titulo).toBe("Descanso opcional");
    expect(snapshot.semana["2"].detalle).toBe(`Puedes entrenar si quieres · ${plan.name}`);

    // Domingo = descanso obligatorio.
    expect(snapshot.semana["7"].descanso).toBe(true);
    expect(snapshot.semana["7"].opcional).toBe(false);
    expect(snapshot.semana["7"].titulo).toBe("Descanso");
    expect(snapshot.semana["7"].detalle).toBe(`Hoy toca descansar · ${plan.name}`);
  });

  it("sin plan invita a elegir plan en los siete días", () => {
    const snapshot = buildHomeWidgetSnapshot({ plan: null, sessions: [], now: AHORA });

    expect(snapshot.planId).toBeNull();
    expect(snapshot.planName).toBeNull();
    expect(snapshot.racha).toBe(0);
    expect(snapshot.completadoFecha).toBeNull();
    expect(snapshot.completadoDias).toEqual([]);

    for (let dia = 1; dia <= 7; dia += 1) {
      const entrada = snapshot.semana[String(dia)];
      expect(entrada.titulo).toBe("Elige tu plan");
      expect(entrada.detalle).toBe("Abre FORTIXAM y elige tu plan semanal");
      expect(entrada.etiqueta).toBe("Sin plan");
      expect(entrada.descanso).toBe(true);
      expect(entrada.opcional).toBe(false);
      expect(entrada.dias).toEqual([]);
      expect(entrada.ejercicios).toBe(0);
    }
  });

  it("una sesión completada hoy deja su routineId y la fecha local", () => {
    const snapshot = buildHomeWidgetSnapshot({
      plan,
      sessions: [
        sesion({
          routineId: 3,
          completed: true,
          endTime: isoLocal(2026, 12, 11, 9),
        }),
      ],
      now: AHORA,
    });

    expect(snapshot.completadoDias).toEqual([3]);
    expect(snapshot.completadoFecha).toBe("2026-12-11");
  });

  it("ignora sesiones sin completar o de otro día", () => {
    const snapshot = buildHomeWidgetSnapshot({
      plan,
      sessions: [
        sesion({ routineId: 3, completed: false, endTime: isoLocal(2026, 12, 11, 9) }),
        sesion({ routineId: 1, completed: true, endTime: isoLocal(2026, 12, 10, 9) }),
        sesion({ routineId: 2, completed: true }),
      ],
      now: AHORA,
    });

    expect(snapshot.completadoDias).toEqual([]);
    expect(snapshot.completadoFecha).toBeNull();
  });

  it("calcula la racha con el `now` recibido, no con el reloj", () => {
    const snapshot = buildHomeWidgetSnapshot({
      plan,
      sessions: [
        sesion({ id: "a", endTime: isoLocal(2026, 12, 8, 20) }),
        sesion({ id: "b", endTime: isoLocal(2026, 12, 9, 20) }),
        sesion({ id: "c", endTime: isoLocal(2026, 12, 10, 20) }),
      ],
      now: AHORA,
    });

    expect(snapshot.racha).toBe(3);
  });

  it("a las 00:30 la fecha completada es la local, no la UTC anterior", () => {
    const ahora = new Date(2026, 11, 12, 0, 30, 0, 0);
    const snapshot = buildHomeWidgetSnapshot({
      plan,
      sessions: [sesion({ routineId: 3, endTime: isoLocal(2026, 12, 12, 0) })],
      now: ahora,
    });

    expect(snapshot.completadoFecha).toBe("2026-12-12");
    expect(snapshot.actualizado).toBe(ahora.toISOString());
  });
});

describe("rutaDesdeDeepLink", () => {
  it("acepta el deep link del widget, con o sin barra final", () => {
    expect(rutaDesdeDeepLink("fortixam://workout/hoy")).toBe("/workout/hoy");
    expect(rutaDesdeDeepLink("fortixam://workout/hoy/")).toBe("/workout/hoy");
  });

  it("rechaza cualquier otra URL sin lanzar", () => {
    expect(rutaDesdeDeepLink("https://workout/hoy")).toBeNull();
    expect(rutaDesdeDeepLink("fortixam://weight")).toBeNull();
    expect(rutaDesdeDeepLink("no es una url")).toBeNull();
    expect(rutaDesdeDeepLink("")).toBeNull();
  });

  it("el evento del plan tiene un nombre estable", () => {
    expect(EVENTO_PLAN_WIDGET).toBe("fortixam:plan-semanal");
  });
});
