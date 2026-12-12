/**
 * Estimación de calorías de una sesión terminada (F13.2).
 *
 * Health Connect necesita un número de calorías para acompañar a la sesión de
 * ejercicio, y FORTIXAM no mide pulsaciones ni VO2max. Se usa la fórmula MET
 * estándar (kcal = MET · 3,5 · kg / 200 · minutos), con un MET conservador por
 * tipo de entreno y el último peso del usuario. Es una estimación: la app lo
 * dice así en Ajustes y no pretende ser un dato clínico.
 *
 * Todo lo de aquí es puro: sin Android, sin React, sin red. Así se puede fijar
 * con pruebas qué se escribe en Health Connect antes de tocar el móvil.
 */

import type { WorkoutSession } from "./types";

/** Peso razonable cuando el usuario nunca ha registrado uno. */
export const PESO_POR_DEFECTO_KG = 75;
/** Más de cinco horas seguidas no es un entreno: evita cifras absurdas. */
export const DURACION_MAXIMA_MINUTOS = 300;

export type Esfuerzo = "fuerza" | "hiit" | "cardio";

/** Metabolismo equivalente (MET) conservador por tipo de sesión. */
const MET_POR_ESFUERZO: Record<Esfuerzo, number> = {
  fuerza: 5,
  hiit: 8,
  cardio: 7,
};

/**
 * Tipos de ejercicio de Health Connect (`ExerciseSessionRecord`).
 * La fuerza es el caso normal de FORTIXAM; HIIT y cardio se afinan por nombre.
 */
export const TIPO_EJERCICIO_SALUD = {
  fuerza: 70, // EXERCISE_TYPE_STRENGTH_TRAINING
  hiit: 36, // EXERCISE_TYPE_HIGH_INTENSITY_INTERVAL_TRAINING
  carrera: 56, // EXERCISE_TYPE_RUNNING
  bici: 8, // EXERCISE_TYPE_BIKING
  remo: 54, // EXERCISE_TYPE_ROWING_MACHINE
  otro: 0, // EXERCISE_TYPE_OTHER_WORKOUT
} as const;

export interface ResumenSalud {
  titulo: string;
  /** ISO 8601 en UTC, tal y como lo espera el plugin nativo. */
  inicio: string;
  fin: string;
  duracionSegundos: number;
  calorias: number;
  tipoEjercicio: number;
  esfuerzo: Esfuerzo;
}

function normalizar(texto: string): string {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");
}

/** ¿La rutina es de fuerza, HIIT o cardio? Manda el nombre que ve el usuario. */
export function clasificarEsfuerzo(rutina?: string | null): Esfuerzo {
  const nombre = normalizar(rutina || "");

  if (/(hiit|tabata|quemagrasa|circuito|metabolic|crossfit)/.test(nombre)) return "hiit";
  if (/(cardio|correr|running|carrera|bici|ciclo|remo|eliptica|escalador|saltar)/.test(nombre)) {
    return "cardio";
  }
  return "fuerza";
}

/** Tipo concreto para que Health Connect no lo etiquete todo como «otro». */
export function tipoEjercicioPara(rutina?: string | null): number {
  const nombre = normalizar(rutina || "");

  if (/(hiit|tabata|quemagrasa|circuito|metabolic|crossfit)/.test(nombre)) {
    return TIPO_EJERCICIO_SALUD.hiit;
  }
  if (/(correr|running|carrera)/.test(nombre)) return TIPO_EJERCICIO_SALUD.carrera;
  if (/(bici|ciclo)/.test(nombre)) return TIPO_EJERCICIO_SALUD.bici;
  if (/remo/.test(nombre)) return TIPO_EJERCICIO_SALUD.remo;
  if (/(cardio|eliptica|escalador|saltar)/.test(nombre)) return TIPO_EJERCICIO_SALUD.otro;
  return TIPO_EJERCICIO_SALUD.fuerza;
}

function acotar(valor: number, minimo: number, maximo: number): number {
  if (!Number.isFinite(valor)) return minimo;
  return Math.min(maximo, Math.max(minimo, valor));
}

/**
 * Calorías estimadas de una sesión. Devuelve un entero: Health Connect no
 * necesita decimales y un «312 kcal» se lee mejor que «311,7».
 */
export function estimarCalorias(input: {
  pesoKg?: number | null;
  duracionSegundos: number;
  rutina?: string | null;
}): number {
  const peso = acotar(input.pesoKg ?? PESO_POR_DEFECTO_KG, 30, 250);
  const minutos = acotar(input.duracionSegundos / 60, 0, DURACION_MAXIMA_MINUTOS);
  const met = MET_POR_ESFUERZO[clasificarEsfuerzo(input.rutina)];

  return Math.round((met * 3.5 * peso * minutos) / 200);
}

/** Duración real de la sesión: el campo guardado manda; si no, las fechas. */
export function duracionDeSesion(session: WorkoutSession): number {
  if (typeof session.durationSeconds === "number" && session.durationSeconds > 0) {
    return Math.round(session.durationSeconds);
  }

  const inicio = new Date(session.startTime).getTime();
  const fin = session.endTime ? new Date(session.endTime).getTime() : inicio;
  if (!Number.isFinite(inicio) || !Number.isFinite(fin) || fin <= inicio) return 0;

  return Math.round((fin - inicio) / 1000);
}

/**
 * Convierte una sesión en lo que el nativo escribirá en Health Connect.
 *
 * `fin` siempre queda después de `inicio` (aunque el reloj del móvil haya
 * cambiado de hora a mitad de entreno) y la duración mínima es un segundo:
 * Health Connect rechaza intervalos vacíos o invertidos.
 */
export function resumenSaludDeSesion(
  session: WorkoutSession,
  pesoKg?: number | null,
): ResumenSalud {
  const rutina = session.routineName || "Entrenamiento FORTIXAM";
  const duracion = Math.max(1, duracionDeSesion(session));
  const inicioMs = new Date(session.startTime).getTime();
  const inicioValido = Number.isFinite(inicioMs) ? inicioMs : Date.now();
  const finMs = Math.max(inicioValido + duracion * 1000, inicioValido + 1000);

  return {
    titulo: rutina,
    inicio: new Date(inicioValido).toISOString(),
    fin: new Date(finMs).toISOString(),
    duracionSegundos: duracion,
    calorias: estimarCalorias({ pesoKg, duracionSegundos: duracion, rutina }),
    tipoEjercicio: tipoEjercicioPara(rutina),
    esfuerzo: clasificarEsfuerzo(rutina),
  };
}
