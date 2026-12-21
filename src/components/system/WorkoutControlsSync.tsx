"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAppStore } from "@/lib/store";
import { useStoreHydrated } from "@/hooks/useStoreHydrated";
import {
  accionDeTeclaVolumen,
  esPantallaDeEntreno,
  estadoNotificacionEntreno,
  ejecutarAccionControl,
  type AccionControl,
} from "@/lib/workout-control";
import {
  accionesPendientesEntreno,
  actualizarNotificacionEntreno,
  asegurarPermisoNotificacionesEntreno,
  detenerNotificacionEntreno,
  escucharControlEntreno,
  iniciarNotificacionEntreno,
  workoutControlsSupported,
  type PayloadNotificacionEntreno,
} from "@/lib/workout-control-native";

/**
 * Mantiene viva la notificación del entreno y atiende sus acciones (F13.6).
 *
 * Mientras hay un entreno activo empuja título/texto al servicio en primer
 * plano de Android, que muestra «Completar serie», «Saltar descanso» y
 * «Terminar». También escucha las teclas de volumen cuando la app está en la
 * pantalla de entreno. En la PWA no hace absolutamente nada.
 *
 * Durante el descanso (F14.5) se suscribe solo a los segundos restantes para
 * que la notificación muestre la cuenta atrás actualizada cada segundo; el
 * resto del tiempo ese valor es 0 y no provoca repintados. Las actualizaciones
 * van por `update` sobre la notificación ya creada, nunca por `start`: al
 * cambiar de serie el contador se reinicia sin recrear la notificación.
 */
export default function WorkoutControlsSync() {
  const routine = useAppStore((s) => s.activeWorkout.routine);
  const currentExerciseIndex = useAppStore(
    (s) => s.activeWorkout.currentExerciseIndex,
  );
  const currentSet = useAppStore((s) => s.activeWorkout.currentSet);
  const currentRound = useAppStore((s) => s.activeWorkout.currentRound);
  const isResting = useAppStore((s) => s.activeWorkout.isResting);
  const restTimeRemaining = useAppStore(
    (s) => s.activeWorkout.isResting ? s.activeWorkout.restTimeRemaining : 0,
  );
  const isWorking = useAppStore((s) => s.activeWorkout.isWorking);
  const session = useAppStore((s) => s.activeWorkout.session);
  const justFinished = useAppStore((s) => s.activeWorkout.justFinished);
  const exerciseReps = useAppStore((s) => s.activeWorkout.exerciseReps);

  const hydrated = useStoreHydrated();
  const pathname = usePathname();
  const router = useRouter();

  // --- Efecto 1: listeners de acciones y teclas de volumen ---
  useEffect(() => {
    if (!workoutControlsSupported()) return;

    let cancelado = false;
    let limpiar: (() => void) | undefined;

    const ejecutar = (accion: AccionControl) => {
      ejecutarAccionControl(accion, useAppStore.getState());
      if (accion === "finish") router.push("/workout/complete");
    };

    (async () => {
      const quitar = await escucharControlEntreno({
        onAction: (accion) => ejecutar(accion),
        onVolume: (key) => {
          const actual = useAppStore.getState();
          const accion = accionDeTeclaVolumen(
            key,
            actual.activeWorkout.isResting,
          );
          if (accion) ejecutarAccionControl(accion, actual);
        },
      });

      if (cancelado) {
        quitar();
        return;
      }
      limpiar = quitar;

      // Acciones pulsadas mientras la web no estaba escuchando (app en segundo
      // plano o recién reabierta).
      const pendientes = await accionesPendientesEntreno();
      for (const accion of pendientes) ejecutar(accion);
    })();

    return () => {
      cancelado = true;
      limpiar?.();
    };
  }, [router]);

  // --- Efecto 2: navegación al resumen si el entreno acaba en remoto ---
  const sesionCompletada = session?.completed === true;
  useEffect(() => {
    if (!workoutControlsSupported()) return;
    if (
      justFinished &&
      sesionCompletada &&
      pathname !== "/workout/complete"
    ) {
      router.push("/workout/complete");
    }
  }, [justFinished, sesionCompletada, pathname, router]);

  // --- Efecto 3: sincronización de la notificación ---
  const estado = estadoNotificacionEntreno({
    routine,
    currentExerciseIndex,
    currentSet,
    currentRound,
    isResting,
    restTimeRemaining,
    isWorking,
    session,
    justFinished,
    exerciseReps,
  });
  const volumeEnabled = esPantallaDeEntreno(pathname);
  const payload: PayloadNotificacionEntreno | null = estado
    ? {
        title: estado.title,
        text: estado.text,
        resting: estado.resting,
        volumeEnabled,
      }
    : null;
  const payloadKey = payload ? JSON.stringify(payload) : null;

  const colaRef = useRef<Promise<void>>(Promise.resolve());
  const ultimoEnviadoRef = useRef<string | null>(null);
  const iniciadaRef = useRef(false);
  const activaRef = useRef(false);
  const permisoRef = useRef<"granted" | "denied" | null>(null);

  useEffect(() => {
    if (!workoutControlsSupported() || !hydrated) return;

    const encolar = (tarea: () => Promise<void>) => {
      colaRef.current = colaRef.current.then(tarea).catch(() => {});
    };

    if (!payloadKey) {
      // Solo se detiene una vez si había notificación activa.
      if (activaRef.current || iniciadaRef.current) {
        activaRef.current = false;
        iniciadaRef.current = false;
        ultimoEnviadoRef.current = null;
        encolar(async () => {
          await detenerNotificacionEntreno();
        });
      }
      return;
    }

    if (payloadKey === ultimoEnviadoRef.current) return;

    const payloadActual = JSON.parse(
      payloadKey,
    ) as PayloadNotificacionEntreno;

    encolar(async () => {
      // Si el permiso ya se denegó, no se insiste en bucle.
      if (permisoRef.current === "denied") return;

      if (!iniciadaRef.current) {
        if (permisoRef.current === null) {
          permisoRef.current = await asegurarPermisoNotificacionesEntreno();
          if (permisoRef.current !== "granted") return;
        }

        const ok = await iniciarNotificacionEntreno(payloadActual);
        if (!ok) return; // Se reintentará en el siguiente cambio real.
        iniciadaRef.current = true;
        activaRef.current = true;
        ultimoEnviadoRef.current = payloadKey;
      } else {
        const ok = await actualizarNotificacionEntreno(payloadActual);
        if (!ok) return;
        ultimoEnviadoRef.current = payloadKey;
      }
    });
  }, [hydrated, payloadKey]);

  // Al desmontar se retira la notificación (una vez terminada la cola).
  useEffect(() => {
    if (!workoutControlsSupported()) return;
    return () => {
      activaRef.current = false;
      iniciadaRef.current = false;
      ultimoEnviadoRef.current = null;
      colaRef.current = colaRef.current
        .then(() => detenerNotificacionEntreno())
        .catch(() => {});
    };
  }, []);

  return null;
}
