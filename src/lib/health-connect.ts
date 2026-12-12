/**
 * Puente con Health Connect (F13.2).
 *
 * La escritura va detrás de un interruptor en Ajustes, apagado por defecto. La
 * web decide *qué* se escribe (ver `calorias.ts`); el plugin nativo `HealthConnect`
 * pide el permiso, comprueba que siga concedido y escribe la sesión. En la PWA
 * todo es un no-op silencioso.
 *
 * Regla de oro: esto nunca puede romper un entreno. Cualquier fallo devuelve un
 * estado y se queda ahí; no se propaga ninguna excepción a la app.
 */

import { Capacitor, registerPlugin } from "@capacitor/core";
import { resumenSaludDeSesion } from "./calorias";
import type { WorkoutSession } from "./types";

export const HEALTH_CONNECT_SETTING_KEY = "fortixam_health_connect_v1";
const ANON_USER = "__anon__";

interface HealthConnectPlugin {
  status(): Promise<{ available?: boolean; granted?: boolean; sdkStatus?: number }>;
  requestPermissions(): Promise<{ granted?: boolean }>;
  saveWorkout(opciones: {
    startTime: string;
    endTime: string;
    caloriesKcal: number;
    exerciseType: number;
    title: string;
    clientRecordId: string;
  }): Promise<{ ok?: boolean; reason?: string; recordIds?: string[] }>;
}

export const HealthConnect = registerPlugin<HealthConnectPlugin>("HealthConnect");

export type ResultadoSalud =
  | "written"
  | "disabled"
  | "unavailable"
  | "permission_denied"
  | "error";

export interface EstadoSalud {
  available: boolean;
  granted: boolean;
  sdkStatus: number;
}

/** ¿Estamos dentro del APK (no en la PWA)? */
export function healthConnectSupported(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function claveUsuario(userId?: string | null): string {
  return userId || ANON_USER;
}

function getStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function leerMapa(): Record<string, boolean> {
  const storage = getStorage();
  if (!storage) return {};

  try {
    const raw = storage.getItem(HEALTH_CONNECT_SETTING_KEY);
    if (!raw) return {};

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};

    const mapa: Record<string, boolean> = {};
    for (const [clave, valor] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof valor === "boolean") mapa[clave] = valor;
    }
    return mapa;
  } catch {
    return {};
  }
}

/** El interruptor guardado para ese usuario. Apagado si no hay nada. */
export function loadHealthConnectSetting(userId?: string | null): boolean {
  return leerMapa()[claveUsuario(userId)] === true;
}

/** Guarda el interruptor. Devuelve el valor efectivo (nunca lanza). */
export function saveHealthConnectSetting(
  userId: string | null | undefined,
  enabled: boolean,
): boolean {
  const storage = getStorage();
  if (!storage) return false;

  try {
    const mapa = leerMapa();
    mapa[claveUsuario(userId)] = enabled === true;
    storage.setItem(HEALTH_CONNECT_SETTING_KEY, JSON.stringify(mapa));
    return mapa[claveUsuario(userId)];
  } catch {
    return false;
  }
}

/** Disponibilidad y permiso reales, preguntados al nativo. */
export async function consultarSaludConnect(): Promise<EstadoSalud> {
  if (!healthConnectSupported()) {
    return { available: false, granted: false, sdkStatus: 0 };
  }

  try {
    const estado = await HealthConnect.status();
    return {
      available: estado?.available === true,
      granted: estado?.granted === true,
      sdkStatus: typeof estado?.sdkStatus === "number" ? estado.sdkStatus : 0,
    };
  } catch {
    return { available: false, granted: false, sdkStatus: 0 };
  }
}

/** Abre la pantalla de permisos de Health Connect. `true` solo si concede todo. */
export async function pedirPermisoSalud(): Promise<boolean> {
  if (!healthConnectSupported()) return false;

  try {
    const resultado = await HealthConnect.requestPermissions();
    return resultado?.granted === true;
  } catch {
    return false;
  }
}

async function pesoReciente(userId?: string | null): Promise<number | undefined> {
  try {
    // Importación diferida: el módulo de base de datos no hace falta en la
    // PWA ni en las pruebas que pasan un peso explícito.
    const { getWeights } = await import("./db");
    const pesos = await getWeights(userId || undefined);
    const ultimo = pesos[0]?.weight;
    return typeof ultimo === "number" && ultimo > 0 ? ultimo : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Escribe en Health Connect la sesión recién terminada, si el interruptor está
 * encendido. Es idempotente por `clientRecordId` (el id de la sesión): reintentar
 * no duplica el entreno.
 */
export async function sincronizarEntrenoConSalud(
  session: WorkoutSession,
  opciones: { userId?: string | null; pesoKg?: number | null } = {},
): Promise<ResultadoSalud> {
  if (!healthConnectSupported()) return "unavailable";
  if (!loadHealthConnectSetting(opciones.userId)) return "disabled";

  const peso = opciones.pesoKg ?? (await pesoReciente(opciones.userId));
  const resumen = resumenSaludDeSesion(session, peso);

  try {
    const resultado = await HealthConnect.saveWorkout({
      startTime: resumen.inicio,
      endTime: resumen.fin,
      caloriesKcal: resumen.calorias,
      exerciseType: resumen.tipoEjercicio,
      title: resumen.titulo,
      clientRecordId: session.id,
    });

    if (resultado?.ok === true) return "written";
    if (resultado?.reason === "permission_denied") return "permission_denied";
    if (resultado?.reason === "unavailable") return "unavailable";
    return "error";
  } catch {
    return "error";
  }
}
