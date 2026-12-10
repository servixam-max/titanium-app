/**
 * Puente entre la web y el widget nativo de Android (F13.1).
 *
 * La web calcula el snapshot (ver `home-widget.ts`) y lo empuja al plugin
 * `HomeWidget`, que lo guarda en SharedPreferences y repinta. En web no hay
 * plugin: todo esto es un no-op silencioso.
 */

import { Capacitor, registerPlugin } from "@capacitor/core";
import { buildHomeWidgetSnapshot } from "./home-widget";
import type { PlanSemanal } from "./weekly-plan";
import type { WorkoutSession } from "./types";

interface HomeWidgetPlugin {
  save(opciones: { snapshot: string }): Promise<void>;
}

export const HomeWidget = registerPlugin<HomeWidgetPlugin>("HomeWidget");

/** ¿Estamos dentro del APK (no en la PWA)? */
export function homeWidgetSupported(): boolean {
  try {
    return Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

/**
 * Calcula y envía el snapshot al widget nativo.
 *
 * Nunca lanza: devuelve false si no es nativo o si el plugin falla. El widget
 * no es crítico, así que un error aquí no debe romper la app.
 */
export async function syncHomeWidget(input: {
  plan: PlanSemanal | null | undefined;
  sessions: WorkoutSession[] | null | undefined;
  now?: Date;
}): Promise<boolean> {
  if (!homeWidgetSupported()) return false;

  try {
    const snapshot = buildHomeWidgetSnapshot({
      plan: input.plan,
      sessions: input.sessions,
      now: input.now,
    });
    await HomeWidget.save({ snapshot: JSON.stringify(snapshot) });
    return true;
  } catch {
    return false;
  }
}
