import { describe, expect, it } from "vitest";
import { calculateStreak, sameDay } from "./metrics";
import type { WorkoutSession } from "./types";

function sesion(id: string, endTime: string): WorkoutSession {
  return {
    id,
    clientId: "cliente-1",
    ownerUserId: "usuario-1",
    createdAt: endTime,
    modifiedAt: endTime,
    version: 1,
    routineId: 1,
    mode: "guided",
    startTime: endTime,
    endTime,
    exercises: [],
    completed: true,
  };
}

/** ISO de una fecha local concreta. */
function isoLocal(anio: number, mes: number, dia: number): string {
  return new Date(anio, mes - 1, dia, 20, 0, 0).toISOString();
}

describe("calculateStreak", () => {
  it("cuenta días consecutivos hasta ayer si hoy aún no se ha entrenado", () => {
    const sesiones = [
      sesion("a", isoLocal(2026, 12, 8)),
      sesion("b", isoLocal(2026, 12, 9)),
      sesion("c", isoLocal(2026, 12, 10)),
    ];

    expect(calculateStreak(sesiones, new Date(2026, 11, 11, 10, 0))).toBe(3);
  });

  it("usa el `hoy` recibido en vez del reloj del sistema", () => {
    const sesiones = [sesion("a", isoLocal(2026, 12, 8))];

    // Con hoy = 9 de diciembre la racha es 1; con el reloj real, 0.
    expect(calculateStreak(sesiones, new Date(2026, 11, 9, 10, 0))).toBe(1);
  });

  it("sin sesiones completadas la racha es cero", () => {
    expect(calculateStreak([], new Date(2026, 11, 11, 10, 0))).toBe(0);
  });
});

describe("sameDay", () => {
  it("compara año, mes y día locales", () => {
    expect(sameDay(new Date(2026, 11, 11, 0, 5), new Date(2026, 11, 11, 23, 55))).toBe(true);
    expect(sameDay(new Date(2026, 11, 11, 23, 55), new Date(2026, 11, 12, 0, 5))).toBe(false);
  });
});
