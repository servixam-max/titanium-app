"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { Capacitor } from "@capacitor/core";
import { App } from "@capacitor/app";
import { rutaDelAviso } from "@/lib/notification-route";
import { rutaDesdeDeepLink } from "@/lib/home-widget";

/**
 * Tocar una notificación —o el widget de inicio— abre la pantalla que le toca.
 *
 * El aviso del recordatorio ya llevaba `extra.route`, pero nadie escuchaba
 * `localNotificationActionPerformed`: al tocarlo la app se abría donde se
 * hubiera quedado. El widget de inicio (F13.1) lanza el deep link
 * `fortixam://workout/hoy`, que Capacitor convierte en `appUrlOpen`; se acepta
 * solo esa URL y se navega a la sesión de hoy.
 *
 * Vive en el layout para que funcione en cualquier pantalla (y al arrancar en
 * frío: Capacitor guarda el evento hasta que hay alguien escuchando).
 */
export default function NotificationOpenHandler() {
  const router = useRouter();

  useEffect(() => {
    // En la PWA no hay notificaciones locales ni deep links nativos: el
    // navegador ya abre la app.
    if (!Capacitor.isNativePlatform()) return;

    let cancelled = false;
    let removeListeners: (() => void) | undefined;
    const limpiadores: Array<() => void> = [];

    (async () => {
      try {
        const { LocalNotifications } = await import("@capacitor/local-notifications");
        const handle = await LocalNotifications.addListener(
          "localNotificationActionPerformed",
          (action) => {
            const ruta = rutaDelAviso(action?.notification?.extra);
            router.push(ruta);
          },
        );
        limpiadores.push(() => void handle.remove());
      } catch {
        // Sin el plugin, tocar el aviso abre la app como siempre: no se rompe
        // nada, solo se pierde el atajo a la sesión de hoy.
      }

      try {
        // El widget nativo abre `fortixam://workout/hoy` (ver HomeWidgetProvider).
        const handle = await App.addListener("appUrlOpen", (data) => {
          const ruta = rutaDesdeDeepLink(data?.url ?? "");
          if (ruta) router.push(ruta);
        });
        limpiadores.push(() => void handle.remove());
      } catch {
        // Sin el plugin App, el widget abre la app en Inicio: no se rompe nada.
      }

      if (cancelled) {
        limpiadores.forEach((fn) => fn());
      } else {
        removeListeners = () => limpiadores.forEach((fn) => fn());
      }
    })();

    return () => {
      cancelled = true;
      removeListeners?.();
    };
  }, [router]);

  return null;
}
