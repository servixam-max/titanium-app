import { beforeEach, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * F13.6 — el control del entreno se apoya en el plugin nativo WorkoutControl.
 *
 * Estas pruebas fijan el contrato del puente: en web no se toca el plugin; en
 * el APK se mandan los payloads; ningún fallo del plugin se propaga; y las
 * guardas de fuente impiden que el manifiesto, la actividad, el servicio o el
 * plugin pierdan las piezas que hacen funcionar la notificación.
 */

const nativo = vi.hoisted(() => ({
  activo: true,
  start: vi.fn(),
  update: vi.fn(),
  stop: vi.fn(),
  pending: vi.fn(),
  addListener: vi.fn(),
  checkPermissions: vi.fn(),
  requestPermissions: vi.fn(),
}));

vi.mock("@capacitor/core", () => ({
  Capacitor: {
    isNativePlatform: () => nativo.activo,
    getPlatform: () => (nativo.activo ? "android" : "web"),
  },
  registerPlugin: () => ({
    start: nativo.start,
    update: nativo.update,
    stop: nativo.stop,
    pending: nativo.pending,
    addListener: nativo.addListener,
  }),
}));

vi.mock("@capacitor/local-notifications", () => ({
  LocalNotifications: {
    checkPermissions: nativo.checkPermissions,
    requestPermissions: nativo.requestPermissions,
  },
}));

import {
  accionesPendientesEntreno,
  actualizarNotificacionEntreno,
  asegurarPermisoNotificacionesEntreno,
  detenerNotificacionEntreno,
  escucharControlEntreno,
  iniciarNotificacionEntreno,
  workoutControlsSupported,
} from "./workout-control-native";

const PAYLOAD = {
  title: "Press banca",
  text: "Serie 1/3 · 0 % completado",
  resting: false,
  volumeEnabled: true,
};

describe("puente nativo WorkoutControl (F13.6)", () => {
  beforeEach(() => {
    nativo.activo = true;
    nativo.start.mockReset().mockResolvedValue({ ok: true });
    nativo.update.mockReset().mockResolvedValue({ ok: true });
    nativo.stop.mockReset().mockResolvedValue(undefined);
    nativo.pending.mockReset().mockResolvedValue({ actions: [] });
    nativo.addListener.mockReset().mockResolvedValue({ remove: vi.fn() });
    nativo.checkPermissions.mockReset().mockResolvedValue({ display: "granted" });
    nativo.requestPermissions.mockReset().mockResolvedValue({ display: "granted" });
    localStorage.clear();
  });

  it("en web no llama al plugin y devuelve valores neutros", async () => {
    nativo.activo = false;

    expect(workoutControlsSupported()).toBe(false);
    await expect(iniciarNotificacionEntreno(PAYLOAD)).resolves.toBe(false);
    await expect(actualizarNotificacionEntreno(PAYLOAD)).resolves.toBe(false);
    await expect(detenerNotificacionEntreno()).resolves.toBeUndefined();
    await expect(accionesPendientesEntreno()).resolves.toEqual([]);
    const quitar = await escucharControlEntreno({
      onAction: vi.fn(),
      onVolume: vi.fn(),
    });
    expect(typeof quitar).toBe("function");
    quitar();

    expect(nativo.start).not.toHaveBeenCalled();
    expect(nativo.update).not.toHaveBeenCalled();
    expect(nativo.stop).not.toHaveBeenCalled();
    expect(nativo.pending).not.toHaveBeenCalled();
    expect(nativo.addListener).not.toHaveBeenCalled();
  });

  it("en nativo start/update/stop mandan el payload al plugin", async () => {
    expect(workoutControlsSupported()).toBe(true);

    await expect(iniciarNotificacionEntreno(PAYLOAD)).resolves.toBe(true);
    expect(nativo.start).toHaveBeenCalledWith(PAYLOAD);

    await expect(actualizarNotificacionEntreno(PAYLOAD)).resolves.toBe(true);
    expect(nativo.update).toHaveBeenCalledWith(PAYLOAD);

    await expect(detenerNotificacionEntreno()).resolves.toBeUndefined();
    expect(nativo.stop).toHaveBeenCalledTimes(1);
  });

  it("si el plugin responde ok:false no se considera iniciado", async () => {
    nativo.start.mockResolvedValue({ ok: false, reason: "permission_denied" });
    await expect(iniciarNotificacionEntreno(PAYLOAD)).resolves.toBe(false);

    nativo.update.mockResolvedValue({ ok: false });
    await expect(actualizarNotificacionEntreno(PAYLOAD)).resolves.toBe(false);
  });

  it("un fallo del plugin nunca lanza", async () => {
    nativo.start.mockRejectedValue(new Error("sin servicio"));
    nativo.update.mockRejectedValue(new Error("sin servicio"));
    nativo.stop.mockRejectedValue(new Error("sin servicio"));
    nativo.pending.mockRejectedValue(new Error("sin plugin"));

    await expect(iniciarNotificacionEntreno(PAYLOAD)).resolves.toBe(false);
    await expect(actualizarNotificacionEntreno(PAYLOAD)).resolves.toBe(false);
    await expect(detenerNotificacionEntreno()).resolves.toBeUndefined();
    await expect(accionesPendientesEntreno()).resolves.toEqual([]);
  });

  it("pending filtra acciones válidas", async () => {
    nativo.pending.mockResolvedValue({
      actions: ["complete", "basura", "skipRest", 42, "finish"],
    });
    await expect(accionesPendientesEntreno()).resolves.toEqual([
      "complete",
      "skipRest",
      "finish",
    ]);
  });

  it("escucharControlEntreno registra action y volume, valida datos y limpia", async () => {
    const removeAccion = vi.fn();
    const removeVolumen = vi.fn();
    nativo.addListener.mockImplementation(async (evento: string) => ({
      remove: evento === "action" ? removeAccion : removeVolumen,
    }));

    const onAction = vi.fn();
    const onVolume = vi.fn();
    const quitar = await escucharControlEntreno({ onAction, onVolume });

    const llamadas = nativo.addListener.mock.calls;
    const accionCb = llamadas.find((c) => c[0] === "action")?.[1];
    const volumenCb = llamadas.find((c) => c[0] === "volume")?.[1];
    expect(accionCb).toBeTypeOf("function");
    expect(volumenCb).toBeTypeOf("function");

    accionCb({ action: "complete" });
    accionCb({ action: "inventada" });
    accionCb(null);
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenCalledWith("complete");

    volumenCb({ key: "up" });
    volumenCb({ key: "down" });
    volumenCb({ key: "otra" });
    expect(onVolume).toHaveBeenCalledTimes(2);
    expect(onVolume).toHaveBeenNthCalledWith(1, "up");
    expect(onVolume).toHaveBeenNthCalledWith(2, "down");

    quitar();
    expect(removeAccion).toHaveBeenCalledTimes(1);
    expect(removeVolumen).toHaveBeenCalledTimes(1);
  });

  it("asegurarPermiso pide permiso solo la primera vez", async () => {
    nativo.checkPermissions.mockResolvedValue({ display: "granted" });
    await expect(asegurarPermisoNotificacionesEntreno()).resolves.toBe("granted");
    expect(nativo.requestPermissions).not.toHaveBeenCalled();

    nativo.checkPermissions.mockResolvedValue({ display: "prompt" });
    nativo.requestPermissions.mockResolvedValue({ display: "granted" });
    await expect(asegurarPermisoNotificacionesEntreno()).resolves.toBe("granted");
    expect(nativo.requestPermissions).toHaveBeenCalledTimes(1);

    // Ya se pidió antes: no se vuelve a abrir el diálogo.
    nativo.checkPermissions.mockResolvedValue({ display: "prompt" });
    await expect(asegurarPermisoNotificacionesEntreno()).resolves.toBe("denied");
    expect(nativo.requestPermissions).toHaveBeenCalledTimes(1);

    nativo.checkPermissions.mockRejectedValue(new Error("sin plugin"));
    await expect(asegurarPermisoNotificacionesEntreno()).resolves.toBe("denied");
  });
});

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function leer(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

describe("guardas de fuente del control nativo (F13.6)", () => {
  const manifiesto = leer("android/app/src/main/AndroidManifest.xml");

  it("el manifiesto declara el servicio en primer plano de tipo specialUse", () => {
    expect(manifiesto).toContain('android:name=".WorkoutNotificationService"');
    expect(manifiesto).toMatch(
      /<service[\s\S]*?WorkoutNotificationService[\s\S]*?foregroundServiceType="specialUse"/,
    );
    expect(manifiesto).toContain("android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE");
    expect(manifiesto).toContain('android:name="android.permission.FOREGROUND_SERVICE"');
    expect(manifiesto).toContain(
      'android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE"',
    );
    expect(manifiesto).toContain('android:name="android.permission.POST_NOTIFICATIONS"');
  });

  it("MainActivity registra el plugin y consume las teclas de volumen", () => {
    const main = leer(
      "android/app/src/main/java/com/servixam/titanium/MainActivity.java",
    );
    expect(main).toContain("registerPlugin(WorkoutControlPlugin.class)");
    expect(main).toContain("consumirTeclaVolumen");
    expect(main).toContain("dispatchKeyEvent");
  });

  it("el plugin emite los eventos action y volume", () => {
    const plugin = leer(
      "android/app/src/main/java/com/servixam/titanium/WorkoutControlPlugin.java",
    );
    expect(plugin).toContain('notifyListeners("action"');
    expect(plugin).toContain('notifyListeners("volume"');
    expect(plugin).toContain("despacharAccion");
    expect(plugin).toContain("servicioDetenido");
  });

  it("el servicio usa PendingIntent.getService y ACTION_CONTROL para las acciones", () => {
    const servicio = leer(
      "android/app/src/main/java/com/servixam/titanium/WorkoutNotificationService.java",
    );
    expect(servicio).toContain("PendingIntent.getService");
    expect(servicio).toContain("ACTION_CONTROL");
    expect(servicio).toContain('"Completar serie"');
    expect(servicio).toContain('"Saltar descanso"');
    expect(servicio).toContain('"Terminar"');
    expect(servicio).toContain("Completar serie");
  });

  it("existe el icono vectorial ic_workout.xml", () => {
    const icono = leer("android/app/src/main/res/drawable/ic_workout.xml");
    expect(icono).toContain("<vector");
    expect(icono).toContain('android:viewportWidth="24"');
    expect(icono).toContain("#FFFFFFFF");
  });
});
