// FORTIXAM — objetivo semanal (F13.5): ¿la semana va como debía?
//
// La app ya enseñaba el volumen de cada sesión y la comparativa del mes, pero
// no respondía a la pregunta que importa el sábado: «¿esta semana he entrenado
// lo que suelo?». Esta tarjeta compara el volumen efectivo de la semana en
// curso con la media de las cuatro semanas anteriores, con el mismo reparto
// por grupo muscular que la comparativa mensual.
//
// Reglas de la casa:
// - El volumen efectivo lo define una sola vez el motor biomecánico
//   (`accumulateMuscleStats`: primarios al 100 %, sinergistas al 45 % y carga
//   de referencia si no se anotó el peso) y se agrupa con `aggregateMajorGroups`.
//   Así las cifras no pueden discrepar de la comparativa mensual ni del mapa 3D.
// - La semana es de lunes a domingo en hora LOCAL (un entreno a las 23:30 del
//   domingo pertenece a esa semana, no a la siguiente por el desfase con UTC).
// - Un descanso obligatorio del plan no se interrumpe con un aviso: la app no
//   regaña el día que toca descansar. Un descanso *opcional* sí admite el
//   aviso, porque el plan deja entrenar y el recordatorio puede servir.
// - Sin historial (ninguna de las cuatro semanas anteriores con entreno) no
//   hay media ni aviso: no se inventa un objetivo.
//
// El aviso entra en el tramo final de la semana (los dos últimos días), cuando
// aún se puede corregir el rumbo y la semana ya debería ir cerca de su media.

import {
  accumulateMuscleStats,
  aggregateMajorGroups,
  MAJOR_GROUPS,
  type MajorGroupKey,
  type MuscleSessionLike,
} from "./muscle-engine";
import { formatThousands } from "./share-summary";
import { MESES_CORTOS } from "./consistency";
import { diaSemanaIso, sesionDeHoy, type PlanSemanal } from "./weekly-plan";

/** Semanas anteriores que forman la referencia. */
export const WEEKLY_HISTORY_WEEKS = 4;

/** Por debajo de esta fracción de la media, la semana va corta. */
export const WEEKLY_SHORT_RATIO = 0.6;

/** Días que quedan de semana (hoy incluido) en los que se avisa. */
export const WEEKLY_WARNING_DAYS_LEFT = 2;

/** Por encima de este porcentaje el número deja de informar: se acota. */
export const WEEKLY_MAX_PCT_LABEL = 999;

export interface WeeklyGoalGroup {
  key: MajorGroupKey;
  name: string;
  color: string;
  /** Volumen efectivo del grupo en la semana en curso. */
  currentKg: number;
  /** Volumen medio del grupo por semana en las últimas semanas de referencia. */
  averageKg: number;
  /** Longitud relativa 0-100 de cada barra (máximo común de la tarjeta). */
  currentBarPct: number;
  averageBarPct: number;
}

export interface WeeklyGoal {
  /** "7–13 dic" (o "29 dic – 4 ene" si la semana cruza de mes). */
  weekRangeLabel: string;
  currentKg: number;
  /** Media semanal de las anteriores (solo semanas con entreno). */
  averageKg: number;
  /** Porcentaje sobre la media, redondeado; null sin historial. */
  ratioPct: number | null;
  /** "85 %" o ">999 %"; cadena vacía sin historial. */
  ratioLabel: string;
  /** Semanas anteriores (1-4) que tienen algún entreno. */
  weeksWithHistory: number;
  hasHistory: boolean;
  /** Hay actividad esta semana o en el historial de referencia. */
  hasActivity: boolean;
  groups: WeeklyGoalGroup[];
  /** Texto bajo el total: "Media de las 4 semanas anteriores: 1.900 kg". */
  averageCaption: string | null;
  /** Días de semana que quedan, hoy incluido (1 = domingo). */
  daysLeft: number;
  /** Hoy es descanso según el plan (incluido el opcional). */
  isRestDay: boolean;
  /** Hoy es descanso obligatorio (no se puede entrenar según el plan). */
  isMandatoryRestDay: boolean;
  /** Aviso de semana corta, o null si no toca. */
  warning: string | null;
  /** Nota neutra en descanso obligatorio: el aviso calla a propósito. */
  restNote: string | null;
}

/** Sesión completada y con fecha válida dentro de [start, end]. */
function inWindow(
  session: MuscleSessionLike,
  start: Date,
  end: Date,
): boolean {
  if (!session || !session.completed) return false;
  if (typeof session.endTime !== "string") return false;
  const when = new Date(session.endTime);
  if (Number.isNaN(when.getTime())) return false;
  return when >= start && when <= end;
}

/** Mismo día local desplazado: conserva la hora y cruza meses sin líos. */
function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Etiqueta corta de la semana: "7–13 dic" o "29 dic – 4 ene". */
function weekRangeLabel(start: Date, end: Date): string {
  const startMonth = MESES_CORTOS[start.getMonth()];
  const endMonth = MESES_CORTOS[end.getMonth()];
  if (start.getMonth() === end.getMonth()) {
    return `${start.getDate()}–${end.getDate()} ${startMonth}`;
  }
  return `${start.getDate()} ${startMonth} – ${end.getDate()} ${endMonth}`;
}

/** Longitud de barra 0-100; los valores pequeños tienen un mínimo visible. */
function barPct(value: number, max: number): number {
  if (!(value > 0) || !(max > 0)) return 0;
  return Math.max(4, Math.round((value / max) * 100));
}

function ratioLabel(pct: number | null): string {
  if (pct === null) return "";
  if (pct > WEEKLY_MAX_PCT_LABEL) return `>${WEEKLY_MAX_PCT_LABEL} %`;
  return `${pct} %`;
}

/**
 * Construye el objetivo semanal. `options.today` y `options.plan` permiten
 * fijar la fecha y el plan en las pruebas; en la app son los reales.
 */
export function buildWeeklyGoal(
  sessions: MuscleSessionLike[] | null | undefined,
  options: { today?: Date; plan?: PlanSemanal | null } = {},
): WeeklyGoal {
  const rawToday = options.today ?? new Date();
  const today = new Date(
    rawToday.getFullYear(),
    rawToday.getMonth(),
    rawToday.getDate(),
  );
  const isoDay = diaSemanaIso(today);
  const daysLeft = 8 - isoDay;

  // Semana en curso: del lunes a las 00:00 al final de hoy. Los días que aún
  // no han llegado no cuentan (un reloj adelantado no infla la semana).
  const weekStart = addDays(today, -(isoDay - 1));
  const weekEnd = addDays(weekStart, 6);
  const todayEnd = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
    23,
    59,
    59,
    999,
  );

  const all = sessions ?? [];
  const currentGroups = aggregateMajorGroups(
    accumulateMuscleStats(all.filter((s) => inWindow(s, weekStart, todayEnd))),
  );
  const currentByKey = new Map(currentGroups.map((g) => [g.key, g.volume]));
  const currentTotalKg = currentGroups.reduce((sum, g) => sum + g.volume, 0);

  // Cuatro semanas anteriores completas (lunes a domingo). Solo cuentan las
  // que tienen algún entreno: una semana de vacaciones no baja la referencia
  // hasta convertir una semana normal en un 400 %.
  const previousByKey = new Map<MajorGroupKey, number>();
  let previousTotalKg = 0;
  let weeksWithHistory = 0;

  for (let week = 1; week <= WEEKLY_HISTORY_WEEKS; week += 1) {
    const start = addDays(weekStart, -7 * week);
    const end = new Date(addDays(weekStart, -7 * (week - 1)).getTime() - 1);
    const groups = aggregateMajorGroups(
      accumulateMuscleStats(all.filter((s) => inWindow(s, start, end))),
    );
    const weekTotal = groups.reduce((sum, g) => sum + g.volume, 0);
    if (weekTotal > 0) weeksWithHistory += 1;
    previousTotalKg += weekTotal;
    for (const group of groups) {
      previousByKey.set(
        group.key,
        (previousByKey.get(group.key) ?? 0) + group.volume,
      );
    }
  }

  const averageKg = weeksWithHistory > 0 ? previousTotalKg / weeksWithHistory : 0;
  const ratioPct =
    averageKg > 0 ? Math.round((currentTotalKg / averageKg) * 100) : null;

  const groups: WeeklyGoalGroup[] = MAJOR_GROUPS.map((group) => {
    const currentKg = currentByKey.get(group.key) ?? 0;
    const averageGroupKg =
      weeksWithHistory > 0 ? (previousByKey.get(group.key) ?? 0) / weeksWithHistory : 0;
    return {
      ...group,
      currentKg,
      averageKg: averageGroupKg,
      currentBarPct: 0,
      averageBarPct: 0,
    };
  }).filter((group) => group.currentKg > 0 || group.averageKg > 0);

  let maxGroupKg = 0;
  for (const group of groups) {
    maxGroupKg = Math.max(maxGroupKg, group.currentKg, group.averageKg);
  }
  for (const group of groups) {
    group.currentBarPct = barPct(group.currentKg, maxGroupKg);
    group.averageBarPct = barPct(group.averageKg, maxGroupKg);
  }

  // El grupo con más peso en una semana normal manda: es el objetivo que de
  // verdad se está quedando atrás si la semana va corta. Los empates se
  // resuelven por lo hecho esta semana y, si no, por el orden canónico.
  const canonicalOrder = new Map(MAJOR_GROUPS.map((g, index) => [g.key, index]));
  groups.sort(
    (a, b) =>
      b.averageKg - a.averageKg ||
      b.currentKg - a.currentKg ||
      (canonicalOrder.get(a.key) ?? 0) - (canonicalOrder.get(b.key) ?? 0),
  );

  // Descanso del plan: el obligatorio calla el aviso; el opcional no, porque
  // el plan permite entrenar y el aviso aún puede servir.
  const sesion = options.plan ? sesionDeHoy(options.plan, today) : null;
  const isRestDay = sesion ? sesion.esDescanso : false;
  const isMandatoryRestDay = sesion ? sesion.esDescanso && !sesion.descansoOpcional : false;

  const short =
    averageKg > 0 && currentTotalKg < averageKg * WEEKLY_SHORT_RATIO;
  const finalStretch = daysLeft <= WEEKLY_WARNING_DAYS_LEFT;
  const warning =
    short && finalStretch && !isMandatoryRestDay
      ? `Semana corta: vas al ${ratioPct ?? 0} % de tu media y ` +
        (daysLeft === 1 ? "solo queda el día de hoy." : `quedan ${daysLeft} días.`)
      : null;
  const restNote =
    short && finalStretch && isMandatoryRestDay
      ? "Hoy toca descanso: el plan no pide más."
      : null;

  const averageCaption =
    weeksWithHistory > 0
      ? weeksWithHistory === WEEKLY_HISTORY_WEEKS
        ? `Media de las 4 semanas anteriores: ${formatThousands(averageKg)} kg`
        : `Media de tus ${weeksWithHistory} ${weeksWithHistory === 1 ? "semana" : "semanas"} con entreno: ${formatThousands(averageKg)} kg`
      : null;

  return {
    weekRangeLabel: weekRangeLabel(weekStart, weekEnd),
    currentKg: currentGroups.reduce((sum, g) => sum + g.volume, 0),
    averageKg,
    ratioPct,
    ratioLabel: ratioLabel(ratioPct),
    weeksWithHistory,
    hasHistory: weeksWithHistory > 0,
    hasActivity: groups.length > 0,
    groups,
    averageCaption,
    daysLeft,
    isRestDay,
    isMandatoryRestDay,
    warning,
    restNote,
  };
}

/** Texto del total con su porcentaje: "1.900 kg · 85 % de tu media". */
export function describeWeeklyTotal(goal: WeeklyGoal): string {
  if (!goal.hasActivity) return "Sin entrenamientos esta semana";
  const chips = [`${formatThousands(goal.currentKg)} kg`];
  if (goal.ratioLabel) chips.push(`${goal.ratioLabel} de tu media`);
  return chips.join(" · ");
}
