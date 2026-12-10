/**
 * Snapshot del widget de inicio (F13.1).
 *
 * El widget de Android no puede leer IndexedDB: quien conoce el plan y las
 * sesiones es la web. Esta función pura resume la semana entera en un JSON que
 * el nativo guarda y pinta. Incluir los siete días es lo que permite que a
 * medianoche el widget cambie de día solo, sin abrir la app.
 *
 * La misma `sesionDeHoy()` que usa la home decide qué toca cada día, así que el
 * widget no puede contradecir a la app.
 */

import { routines } from "@/lib/data";
import { sesionDeHoy } from "@/lib/weekly-plan";
import type { PlanSemanal } from "@/lib/weekly-plan";
import { calculateStreak, sameDay } from "@/lib/metrics";
import type { WorkoutSession } from "@/lib/types";

/** Evento que avisa al widget de que ha cambiado el plan semanal. */
export const EVENTO_PLAN_WIDGET = "fortixam:plan-semanal";

/** Un día de la semana tal y como lo pinta el widget. */
export interface HomeWidgetDia {
  /** Días de rutina 1-18; [] = descanso. */
  dias: number[];
  /** Título de la rutina, o «Descanso» / «Descanso opcional» / «Elige tu plan». */
  titulo: string;
  /** «41 MIN · 6 ejercicios»; en descanso «Hoy toca descansar · <plan>». */
  detalle: string;
  /** La etiqueta de `sesionDeHoy()`. */
  etiqueta: string;
  descanso: boolean;
  /** Descanso opcional (se puede entrenar igualmente). */
  opcional: boolean;
  /** Nº de ejercicios de la rutina principal (0 en descanso). */
  ejercicios: number;
}

export interface HomeWidgetSnapshot {
  version: 1;
  planId: string | null;
  planName: string | null;
  /** Claves "1".."7" (1=lunes … 7=domingo). Siempre las siete. */
  semana: Record<string, HomeWidgetDia>;
  racha: number;
  /** Fecha LOCAL (YYYY-MM-DD) del último snapshot con entreno completado. */
  completadoFecha: string | null;
  completadoDias: number[];
  /** ISO para depurar. */
  actualizado: string;
}

/**
 * Fecha local YYYY-MM-DD.
 *
 * A propósito NO se usa `toISOString().slice(0, 10)`: en España a las 00:30 ese
 * método devuelve el día anterior porque trabaja en UTC.
 */
function fechaLocal(fecha: Date): string {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, "0");
  const dia = String(fecha.getDate()).padStart(2, "0");
  return `${anio}-${mes}-${dia}`;
}

/**
 * Fecha del día ISO `dia` (1=lunes … 7=domingo) de la semana en curso, a las
 * 12:00 para que un cambio de hora no mueva el día.
 */
function fechaDelDiaSemana(now: Date, dia: number): Date {
  const base = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12, 0, 0, 0);
  const offsetDesdeLunes = (base.getDay() + 6) % 7;
  base.setDate(base.getDate() - offsetDesdeLunes + (dia - 1));
  return base;
}

/** ID de rutina numérico de una sesión, si lo tiene. */
function diaDeRutina(sesion: WorkoutSession): number | null {
  const valor = Number(sesion.routineId);
  return Number.isFinite(valor) ? valor : null;
}

function diaEnDescanso(plan: PlanSemanal, sesion: ReturnType<typeof sesionDeHoy>): HomeWidgetDia {
  const prefijo = sesion.descansoOpcional
    ? "Puedes entrenar si quieres"
    : "Hoy toca descansar";
  return {
    dias: [],
    titulo: sesion.etiqueta,
    detalle: `${prefijo} · ${plan.name}`,
    etiqueta: sesion.etiqueta,
    descanso: true,
    opcional: sesion.descansoOpcional,
    ejercicios: 0,
  };
}

function diaDeEntreno(sesion: ReturnType<typeof sesionDeHoy>): HomeWidgetDia {
  const rutina = routines.find((r) => r.day === sesion.dias[0]);

  if (!rutina) {
    // No debería pasar (los planes solo usan días 1-18), pero si el catálogo
    // cambiara el widget tampoco debe mentir: enseña la etiqueta del plan.
    return {
      dias: sesion.dias,
      titulo: sesion.etiqueta,
      detalle: sesion.etiqueta,
      etiqueta: sesion.etiqueta,
      descanso: false,
      opcional: false,
      ejercicios: 0,
    };
  }

  const sufijo = sesion.dias.length > 1 ? " · Sesión doble" : "";
  return {
    dias: sesion.dias,
    titulo: rutina.title,
    detalle: `${rutina.duration} · ${rutina.exercises.length} ejercicios${sufijo}`,
    etiqueta: sesion.etiqueta,
    descanso: false,
    opcional: false,
    ejercicios: rutina.exercises.length,
  };
}

/** Construye el snapshot que se empuja al widget nativo. */
export function buildHomeWidgetSnapshot(input: {
  plan: PlanSemanal | null | undefined;
  sessions: WorkoutSession[] | null | undefined;
  now?: Date;
}): HomeWidgetSnapshot {
  const now = input.now ?? new Date();
  const sesiones = input.sessions ?? [];
  const plan = input.plan ?? null;

  const semana: Record<string, HomeWidgetDia> = {};

  if (!plan) {
    for (let dia = 1; dia <= 7; dia += 1) {
      semana[String(dia)] = {
        dias: [],
        titulo: "Elige tu plan",
        detalle: "Abre FORTIXAM y elige tu plan semanal",
        etiqueta: "Sin plan",
        descanso: true,
        opcional: false,
        ejercicios: 0,
      };
    }
  } else {
    for (let dia = 1; dia <= 7; dia += 1) {
      const fechaDia = fechaDelDiaSemana(now, dia);
      const sesion = sesionDeHoy(plan, fechaDia);
      semana[String(dia)] = sesion.esDescanso
        ? diaEnDescanso(plan, sesion)
        : diaDeEntreno(sesion);
    }
  }

  // Entrenos completados hoy (día local, no UTC): pueden ser de cualquier día
  // de rutina, lo que importa es cuándo se terminaron.
  const completadoDias = Array.from(
    new Set(
      sesiones
        .filter((s) => s.completed && s.endTime && sameDay(new Date(s.endTime), now))
        .map(diaDeRutina)
        .filter((dia): dia is number => dia !== null),
    ),
  ).sort((a, b) => a - b);

  return {
    version: 1,
    planId: plan ? plan.id : null,
    planName: plan ? plan.name : null,
    semana,
    racha: calculateStreak(sesiones, now),
    completadoFecha: completadoDias.length > 0 ? fechaLocal(now) : null,
    completadoDias,
    actualizado: now.toISOString(),
  };
}

/**
 * Ruta interna a la que lleva un deep link del widget.
 *
 * Solo se acepta `fortixam://workout/hoy` (con o sin barra final); cualquier
 * otra URL —incluidas las inválidas— devuelve null para no navegar a ciegas.
 */
export function rutaDesdeDeepLink(url: string): string | null {
  if (typeof url !== "string") return null;
  const limpia = url.trim();
  if (!limpia) return null;

  try {
    const parsed = new URL(limpia);
    if (parsed.protocol !== "fortixam:") return null;
    if (parsed.host.toLowerCase() !== "workout") return null;

    const ruta = parsed.pathname.replace(/\/+$/, "").toLowerCase();
    if (ruta !== "/hoy") return null;

    return "/workout/hoy";
  } catch {
    return null;
  }
}
