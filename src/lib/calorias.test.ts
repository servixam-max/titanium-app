import { describe, expect, it } from "vitest";
import {
  PESO_POR_DEFECTO_KG,
  clasificarEsfuerzo,
  duracionDeSesion,
  estimarCalorias,
  resumenSaludDeSesion,
  tipoEjercicioPara,
  TIPO_EJERCICIO_SALUD,
} from "./calorias";
import type { WorkoutSession } from "./types";

function sesion(parcial: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id: "sesion-1",
    clientId: "cliente-1",
    ownerUserId: "user-1",
    createdAt: "2026-12-11T09:00:00.000Z",
    modifiedAt: "2026-12-11T10:00:00.000Z",
    version: 1,
    routineId: "push-pull-4",
    routineName: "Empuje · Tirón",
    mode: "individual",
    startTime: "2026-12-11T09:00:00.000Z",
    endTime: "2026-12-11T09:30:00.000Z",
    exercises: [],
    completed: true,
    ...parcial,
  };
}

describe("estimarCalorias (F13.2)", () => {
  it("usa la fórmula MET con el peso del usuario", () => {
    // 5 MET · 3,5 · 70 kg / 200 · 30 min = 183,75 → 184
    expect(estimarCalorias({ pesoKg: 70, duracionSegundos: 30 * 60, rutina: "Empuje" })).toBe(184);
  });

  it("sube el gasto en HIIT y en cardio", () => {
    expect(
      estimarCalorias({ pesoKg: 70, duracionSegundos: 20 * 60, rutina: "Tabata Quemagrasa" }),
    ).toBe(196);
    expect(
      estimarCalorias({ pesoKg: 60, duracionSegundos: 40 * 60, rutina: "Cardio en bici" }),
    ).toBe(294);
  });

  it("cae al peso por defecto si no hay pesajes", () => {
    const esperado = Math.round((5 * 3.5 * PESO_POR_DEFECTO_KG * 30) / 200);
    expect(estimarCalorias({ duracionSegundos: 30 * 60, rutina: "Fuerza" })).toBe(esperado);
  });

  it("nunca devuelve negativos ni cifras de otro mundo", () => {
    expect(estimarCalorias({ pesoKg: 70, duracionSegundos: -50, rutina: "Fuerza" })).toBe(0);
    expect(estimarCalorias({ pesoKg: 5000, duracionSegundos: 99 * 3600, rutina: "Fuerza" })).toBeLessThan(
      5 * 3.5 * 250 * 300 / 200 + 1,
    );
  });
});

describe("clasificarEsfuerzo y tipo de ejercicio", () => {
  it("reconoce HIIT y cardio por el nombre de la rutina", () => {
    expect(clasificarEsfuerzo("Día 4: HIIT Quema Grasa")).toBe("hiit");
    expect(clasificarEsfuerzo("Carrera suave")).toBe("cardio");
    expect(clasificarEsfuerzo("Empuje · Tirón")).toBe("fuerza");
  });

  it("elige el tipo concreto de Health Connect", () => {
    expect(tipoEjercicioPara("Empuje · Tirón")).toBe(TIPO_EJERCICIO_SALUD.fuerza);
    expect(tipoEjercicioPara("Tabata Core")).toBe(TIPO_EJERCICIO_SALUD.hiit);
    expect(tipoEjercicioPara("Running 5K")).toBe(TIPO_EJERCICIO_SALUD.carrera);
    expect(tipoEjercicioPara("Bici estática")).toBe(TIPO_EJERCICIO_SALUD.bici);
  });
});

describe("resumenSaludDeSesion", () => {
  it("calcula la duración desde las fechas y deja un intervalo válido", () => {
    const resumen = resumenSaludDeSesion(sesion(), 70);

    expect(resumen.duracionSegundos).toBe(1800);
    expect(new Date(resumen.fin).getTime()).toBeGreaterThan(new Date(resumen.inicio).getTime());
    expect(resumen.calorias).toBe(184);
    expect(resumen.tipoEjercicio).toBe(TIPO_EJERCICIO_SALUD.fuerza);
  });

  it("prioriza la duración guardada sobre las fechas", () => {
    const resumen = resumenSaludDeSesion(sesion({ durationSeconds: 2400 }), 70);
    expect(resumen.duracionSegundos).toBe(2400);
  });

  it("si el reloj quedó atrás, el fin sigue siendo posterior al inicio", () => {
    const resumen = resumenSaludDeSesion(
      sesion({ startTime: "2026-12-11T10:00:00.000Z", endTime: "2026-12-11T09:00:00.000Z" }),
      70,
    );
    expect(new Date(resumen.fin).getTime()).toBeGreaterThan(new Date(resumen.inicio).getTime());
    expect(resumen.duracionSegundos).toBeGreaterThan(0);
  });

  it("duración de una sesión sin fin ni durationSeconds es 0 y el resumen usa 1 s", () => {
    const sinFin = sesion({ endTime: undefined, durationSeconds: undefined });
    expect(duracionDeSesion(sinFin)).toBe(0);
    expect(resumenSaludDeSesion(sinFin, 70).duracionSegundos).toBe(1);
  });
});
