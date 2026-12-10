"use client";

import { useCallback, useEffect, useState } from "react";
import { useAppStore } from "@/lib/store";
import { useStoreHydrated } from "@/hooks/useStoreHydrated";
import { PLAN_SEMANAL_STORAGE_KEY, leerPlanSemanalId } from "@/lib/notification-route";
import { getPlanSemanal } from "@/lib/weekly-plans";
import type { PlanSemanal } from "@/lib/weekly-plan";
import { EVENTO_PLAN_WIDGET } from "@/lib/home-widget";
import { syncHomeWidget } from "@/lib/home-widget-native";

/**
 * Mantiene el widget de inicio sincronizado con el plan y las sesiones (F13.1).
 *
 * El widget vive en Android y no puede leer IndexedDB, así que cada vez que
 * cambia el plan o se termina un entreno se recalcula el snapshot de la semana
 * y se empuja al nativo. No pinta nada: es solo un puente.
 */
export default function HomeWidgetSync() {
  const sessions = useAppStore((s) => s.sessions);
  const hydrated = useStoreHydrated();
  const [plan, setPlan] = useState<PlanSemanal | null>(null);
  const [planLeido, setPlanLeido] = useState(false);

  const leerPlan = useCallback(() => {
    const id = leerPlanSemanalId();
    setPlan(id ? getPlanSemanal(id) ?? null : null);
    setPlanLeido(true);
  }, []);

  // El plan no está en el store: se guarda en localStorage. Se lee al montar y
  // se relee cuando la home avisa (elección de plan) o cuando otra pestaña lo
  // cambia (evento `storage`).
  useEffect(() => {
    leerPlan();

    const alCambiarPlan = () => leerPlan();
    const alCambiarAlmacen = (evento: StorageEvent) => {
      if (!evento.key || evento.key === PLAN_SEMANAL_STORAGE_KEY) leerPlan();
    };

    window.addEventListener(EVENTO_PLAN_WIDGET, alCambiarPlan);
    window.addEventListener("storage", alCambiarAlmacen);
    return () => {
      window.removeEventListener(EVENTO_PLAN_WIDGET, alCambiarPlan);
      window.removeEventListener("storage", alCambiarAlmacen);
    };
  }, [leerPlan]);

  // Se espera a que el store esté hidratado para no empujar un snapshot vacío
  // que dejaría el widget con la racha a cero al abrir la app.
  useEffect(() => {
    if (!hydrated || !planLeido) return;
    void syncHomeWidget({ plan, sessions });
  }, [hydrated, planLeido, plan, sessions]);

  return null;
}
