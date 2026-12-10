import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * F13.1 — el widget de inicio se alimenta por el puente nativo.
 *
 * Estas pruebas fijan el contrato: en web no se llama al plugin (y no se
 * rompe nada); en el APK se empuja un JSON con la semana entera; y un fallo
 * del plugin nunca se propaga a la app.
 */

const nativo = vi.hoisted(() => ({ activo: true, save: vi.fn() }));

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => nativo.activo,
    getPlatform: () => (nativo.activo ? "android" : "web"),
  },
  registerPlugin: () => ({ save: nativo.save }),
}));

import { syncHomeWidget, homeWidgetSupported } from "./home-widget-native";
import { getPlanSemanal } from "./weekly-plans";

const AHORA = new Date(2026, 11, 11, 10, 0, 0, 0);
const plan = getPlanSemanal("push-pull-4")!;

describe("syncHomeWidget (F13.1)", () => {
  beforeEach(() => {
    nativo.activo = true;
    nativo.save.mockReset();
    nativo.save.mockResolvedValue(undefined);
  });

  it("en web devuelve false y no toca el plugin", async () => {
    nativo.activo = false;

    expect(homeWidgetSupported()).toBe(false);
    await expect(syncHomeWidget({ plan, sessions: [], now: AHORA })).resolves.toBe(false);
    expect(nativo.save).not.toHaveBeenCalled();
  });

  it("en nativo envía un JSON con la versión y la semana completa", async () => {
    expect(homeWidgetSupported()).toBe(true);

    await expect(syncHomeWidget({ plan, sessions: [], now: AHORA })).resolves.toBe(true);
    expect(nativo.save).toHaveBeenCalledTimes(1);

    const { snapshot } = nativo.save.mock.calls[0][0];
    const datos = JSON.parse(snapshot);
    expect(datos.version).toBe(1);
    expect(Object.keys(datos.semana)).toHaveLength(7);
    expect(datos.planId).toBe("push-pull-4");
  });

  it("si el plugin falla devuelve false y no lanza", async () => {
    nativo.save.mockRejectedValue(new Error("sin contexto"));

    await expect(syncHomeWidget({ plan, sessions: [], now: AHORA })).resolves.toBe(false);
  });
});
