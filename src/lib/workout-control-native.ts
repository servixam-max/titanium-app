/**
 * Puente con el control nativo del entreno (F13.6).
 *
 * La web calcula el estado de la notificación (`workout-control.ts`) y se lo
 * empuja al plugin `WorkoutControl`, que mantiene un servicio en primer plano
 * con botones de acción y escucha las teclas de volumen. En la PWA no hay
 * plugin: todo es un no-op silencioso y nunca lanza.
 */

import { Capacitor, registerPlugin } from "@capacitor/core";
import type { AccionControl } from "./workout-control";

export interface PayloadNotificacionEntreno {
  title: string;
  text: string;
  resting: boolean;
  /** La app está en la pantalla de entreno: consumir los botones de volumen. */
  volumeEnabled?: boolean;
}

interface ResultadoPlugin {
  ok?: boolean;
  reason?: string;
}

interface ListenerHandle {
  remove: () => Promise<void> | void;
}

interface WorkoutControlPlugin {
  start(payload: PayloadNotificacionEntreno): Promise<ResultadoPlugin | void>;
  update(payload: PayloadNotificacionEntreno): Promise<ResultadoPlugin | void>;
  stop(): Promise<void>;
  pending(): Promise<{ actions?: string[] } | void>;
  addListener(
    eventName: "action" | "volume",
    callback: (data: unknown) => void,
  ): Promise<ListenerHandle>;
}

export const WorkoutControl = registerPlugin<WorkoutControlPlugin>("WorkoutControl");

const ACCIONES_VALIDAS: AccionControl[] = ["complete", "skipRest", "finish"];
const CLAVE_PERMISO_PEDIDO = "fortixam_workout_notif_asked";

/** ¿Estamos dentro del APK (no en la PWA)? */
export function workoutControlsSupported(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function esAccionValida(valor: unknown): valor is AccionControl {
  return (
    typeof valor === "string" &&
    (ACCIONES_VALIDAS as string[]).includes(valor)
  );
}

function respuestaOk(resultado: ResultadoPlugin | void): boolean {
  if (resultado && typeof resultado === "object" && resultado.ok === false) {
    return false;
  }
  return true;
}

/** Arranca (o crea) la notificación persistente. Nunca lanza. */
export async function iniciarNotificacionEntreno(
  payload: PayloadNotificacionEntreno,
): Promise<boolean> {
  if (!workoutControlsSupported()) return false;
  try {
    const resultado = await WorkoutControl.start(payload);
    return respuestaOk(resultado);
  } catch {
    return false;
  }
}

/** Actualiza el contenido de la notificación ya activa. Nunca lanza. */
export async function actualizarNotificacionEntreno(
  payload: PayloadNotificacionEntreno,
): Promise<boolean> {
  if (!workoutControlsSupported()) return false;
  try {
    const resultado = await WorkoutControl.update(payload);
    return respuestaOk(resultado);
  } catch {
    return false;
  }
}

/** Retira la notificación persistente y para el servicio. Nunca lanza. */
export async function detenerNotificacionEntreno(): Promise<void> {
  if (!workoutControlsSupported()) return;
  try {
    await WorkoutControl.stop();
  } catch {
    // Un fallo al parar no puede romper el entreno.
  }
}

/** Acciones que llegaron mientras la web no estaba escuchando. Nunca lanza. */
export async function accionesPendientesEntreno(): Promise<AccionControl[]> {
  if (!workoutControlsSupported()) return [];
  try {
    const resultado = await WorkoutControl.pending();
    const acciones = resultado?.actions;
    if (!Array.isArray(acciones)) return [];
    return acciones.filter(esAccionValida);
  } catch {
    return [];
  }
}

/**
 * Registra los listeners nativos de acciones y teclas de volumen. Devuelve una
 * función que los retira. Nunca lanza: en web devuelve una función vacía.
 */
export async function escucharControlEntreno(handlers: {
  onAction: (a: AccionControl) => void;
  onVolume: (k: "up" | "down") => void;
}): Promise<() => void> {
  if (!workoutControlsSupported()) return () => {};

  const limpiadores: Array<() => void> = [];

  try {
    const handleAccion = await WorkoutControl.addListener("action", (data) => {
      const accion =
        data && typeof data === "object" && "action" in data
          ? (data as { action?: unknown }).action
          : undefined;
      if (esAccionValida(accion)) {
        try {
          handlers.onAction(accion);
        } catch {
          // Un fallo del handler no debe romper el puente.
        }
      }
    });
    limpiadores.push(() => {
      try {
        void handleAccion.remove();
      } catch {
        // Sin limpiador válido no pasa nada.
      }
    });
  } catch {
    // Sin listener de acciones: el resto sigue funcionando.
  }

  try {
    const handleVolumen = await WorkoutControl.addListener("volume", (data) => {
      const key =
        data && typeof data === "object" && "key" in data
          ? (data as { key?: unknown }).key
          : undefined;
      if (key === "up" || key === "down") {
        try {
          handlers.onVolume(key);
        } catch {
          // Un fallo del handler no debe romper el puente.
        }
      }
    });
    limpiadores.push(() => {
      try {
        void handleVolumen.remove();
      } catch {
        // Sin limpiador válido no pasa nada.
      }
    });
  } catch {
    // Sin listener de volumen: los botones de la notificación siguen valiendo.
  }

  return () => {
    for (const limpiar of limpiadores) limpiar();
  };
}

/**
 * Asegura el permiso de notificaciones (Android 13+).
 *
 * Pregunta al sistema solo la primera vez en toda la vida de la app: la marca
 * en localStorage evita reabrir el diálogo en cada entreno. Si ya se pidió y
 * no está concedido, no se insiste.
 */
export async function asegurarPermisoNotificacionesEntreno(): Promise<
  "granted" | "denied"
> {
  try {
    const { LocalNotifications } = await import("@capacitor/local-notifications");
    const actual = await LocalNotifications.checkPermissions();
    if (actual.display === "granted") return "granted";

    try {
      if (
        typeof localStorage !== "undefined" &&
        localStorage.getItem(CLAVE_PERMISO_PEDIDO)
      ) {
        return "denied";
      }
      if (typeof localStorage !== "undefined") {
        localStorage.setItem(CLAVE_PERMISO_PEDIDO, "1");
      }
    } catch {
      // Si localStorage falla, se pregunta igualmente una vez.
    }

    const pedido = await LocalNotifications.requestPermissions();
    return pedido.display === "granted" ? "granted" : "denied";
  } catch {
    return "denied";
  }
}
