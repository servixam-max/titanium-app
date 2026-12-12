import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * F13.2 — Health Connect: interruptor apagado por defecto, escritura solo con
 * permiso y ningún fallo que llegue a romper la app.
 */

const nativo = vi.hoisted(() => ({
  activo: true,
  status: vi.fn(),
  requestPermissions: vi.fn(),
  saveWorkout: vi.fn(),
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => nativo.activo,
    getPlatform: () => (nativo.activo ? "android" : "web"),
  },
  registerPlugin: () => ({
    status: nativo.status,
    requestPermissions: nativo.requestPermissions,
    saveWorkout: nativo.saveWorkout,
  }),
}));

import {
  HEALTH_CONNECT_SETTING_KEY,
  consultarSaludConnect,
  healthConnectSupported,
  loadHealthConnectSetting,
  pedirPermisoSalud,
  saveHealthConnectSetting,
  sincronizarEntrenoConSalud,
} from "./health-connect";
import type { WorkoutSession } from "./types";

function sesion(parcial: Partial<WorkoutSession> = {}): WorkoutSession {
  return {
    id: "sesion-42",
    clientId: "cliente-42",
    ownerUserId: "user-1",
    createdAt: "2026-12-11T09:00:00.000Z",
    modifiedAt: "2026-12-11T10:00:00.000Z",
    version: 1,
    routineId: "push-pull-4",
    routineName: "Empuje · Tirón",
    mode: "guided",
    startTime: "2026-12-11T09:00:00.000Z",
    endTime: "2026-12-11T09:45:00.000Z",
    exercises: [],
    completed: true,
    ...parcial,
  };
}

describe("sincronizarEntrenoConSalud (F13.2)", () => {
  beforeEach(() => {
    localStorage.clear();
    nativo.activo = true;
    nativo.status.mockReset();
    nativo.requestPermissions.mockReset();
    nativo.saveWorkout.mockReset();
    nativo.status.mockResolvedValue({ available: true, granted: true, sdkStatus: 3 });
    nativo.saveWorkout.mockResolvedValue({ ok: true, recordIds: ["r1", "r2"] });
  });

  it("en web no llama al plugin y dice que no está disponible", async () => {
    nativo.activo = false;
    saveHealthConnectSetting("user-1", true);

    expect(healthConnectSupported()).toBe(false);
    await expect(sincronizarEntrenoConSalud(sesion(), { userId: "user-1" })).resolves.toBe(
      "unavailable",
    );
    expect(nativo.saveWorkout).not.toHaveBeenCalled();
  });

  it("con el interruptor apagado no escribe nada (por defecto)", async () => {
    expect(loadHealthConnectSetting("user-1")).toBe(false);

    await expect(
      sincronizarEntrenoConSalud(sesion(), { userId: "user-1", pesoKg: 70 }),
    ).resolves.toBe("disabled");
    expect(nativo.saveWorkout).not.toHaveBeenCalled();
  });

  it("con el interruptor encendido escribe tipo, fechas y calorías", async () => {
    saveHealthConnectSetting("user-1", true);

    await expect(
      sincronizarEntrenoConSalud(sesion(), { userId: "user-1", pesoKg: 70 }),
    ).resolves.toBe("written");

    expect(nativo.saveWorkout).toHaveBeenCalledTimes(1);
    const carga = nativo.saveWorkout.mock.calls[0][0];
    expect(carga).toMatchObject({
      startTime: "2026-12-11T09:00:00.000Z",
      endTime: "2026-12-11T09:45:00.000Z",
      exerciseType: 70,
      title: "Empuje · Tirón",
      clientRecordId: "sesion-42",
    });
    // 5 MET · 3,5 · 70 kg / 200 · 45 min = 275,6 → 276
    expect(carga.caloriesKcal).toBe(276);
  });

  it("sin permiso devuelve permission_denied y no lanza", async () => {
    saveHealthConnectSetting("user-1", true);
    nativo.saveWorkout.mockResolvedValue({ ok: false, reason: "permission_denied" });

    await expect(
      sincronizarEntrenoConSalud(sesion(), { userId: "user-1", pesoKg: 70 }),
    ).resolves.toBe("permission_denied");
  });

  it("si el plugin falla devuelve error y no lanza", async () => {
    saveHealthConnectSetting("user-1", true);
    nativo.saveWorkout.mockRejectedValue(new Error("sin servicio"));

    await expect(
      sincronizarEntrenoConSalud(sesion(), { userId: "user-1", pesoKg: 70 }),
    ).resolves.toBe("error");
  });

  it("el ajuste es por usuario y no se mezcla", async () => {
    saveHealthConnectSetting("user-1", true);
    expect(loadHealthConnectSetting("user-1")).toBe(true);
    expect(loadHealthConnectSetting("user-2")).toBe(false);

    saveHealthConnectSetting("user-1", false);
    expect(loadHealthConnectSetting("user-1")).toBe(false);
  });

  it("un ajuste corrupto se lee como apagado", () => {
    localStorage.setItem(HEALTH_CONNECT_SETTING_KEY, "{no-json");
    expect(loadHealthConnectSetting("user-1")).toBe(false);
  });
});

describe("consultarSaludConnect y pedirPermisoSalud", () => {
  beforeEach(() => {
    nativo.activo = true;
    nativo.status.mockReset();
    nativo.requestPermissions.mockReset();
  });

  it("traduce el estado nativo", async () => {
    nativo.status.mockResolvedValue({ available: true, granted: false, sdkStatus: 3 });
    await expect(consultarSaludConnect()).resolves.toEqual({
      available: true,
      granted: false,
      sdkStatus: 3,
    });
  });

  it("si el plugin no responde, no hay Health Connect", async () => {
    nativo.status.mockRejectedValue(new Error("plugin ausente"));
    await expect(consultarSaludConnect()).resolves.toEqual({
      available: false,
      granted: false,
      sdkStatus: 0,
    });
  });

  it("el permiso solo cuenta si está concedido de verdad", async () => {
    nativo.requestPermissions.mockResolvedValue({ granted: true });
    await expect(pedirPermisoSalud()).resolves.toBe(true);

    nativo.requestPermissions.mockResolvedValue({ granted: false });
    await expect(pedirPermisoSalud()).resolves.toBe(false);

    nativo.requestPermissions.mockRejectedValue(new Error("cancelado"));
    await expect(pedirPermisoSalud()).resolves.toBe(false);
  });
});
