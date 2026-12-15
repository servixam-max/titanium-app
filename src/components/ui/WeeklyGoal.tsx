"use client";

import { useMemo } from "react";
import { Target, AlertTriangle, MoonStar } from "lucide-react";
import {
  buildWeeklyGoal,
  describeWeeklyTotal,
  type WeeklyGoal as WeeklyGoalData,
} from "@/lib/weekly-goal";
import type { MuscleSessionLike } from "@/lib/muscle-engine";
import type { PlanSemanal } from "@/lib/weekly-plan";
import { formatThousands } from "@/lib/share-summary";
import { cn } from "@/lib/utils";

// FORTIXAM — objetivo semanal (F13.5).
//
// Una tarjeta en Estadísticas que responde a «¿esta semana voy como suelo?»:
// el volumen efectivo de la semana en curso frente a la media de las cuatro
// anteriores, grupo a grupo, y un aviso cuando la semana va corta en el tramo
// final. El descanso obligatorio del plan nunca se interrumpe.
//
// Todo lo que se decide sin React (la ventana lunes-domingo, la media, el
// reparto por grupo, el aviso y el descanso) vive en `src/lib/weekly-goal.ts`.

interface WeeklyGoalProps {
  /** Sesiones del usuario (se filtran las completadas dentro). */
  sessions?: MuscleSessionLike[] | null;
  /** Plan semanal activo, para saber si hoy toca descanso. */
  plan?: PlanSemanal | null;
  className?: string;
}

/** Chip con el porcentaje sobre la media: "85 %" o ">999 %". */
function RatioChip({ goal }: { goal: WeeklyGoalData }) {
  if (!goal.ratioLabel) return null;
  const reached = goal.ratioPct !== null && goal.ratioPct >= 100;
  return (
    <span
      className={cn(
        "inline-flex flex-shrink-0 items-center rounded-full px-2.5 py-1 text-[13px] font-bold",
        reached
          ? "bg-success-soft text-emerald-700 dark:text-[color:var(--volt)]"
          : "bg-slate-500/10 text-slate-600 dark:text-zinc-300",
      )}
    >
      {goal.ratioLabel}
    </span>
  );
}

export default function WeeklyGoal({
  sessions,
  plan,
  className,
}: WeeklyGoalProps) {
  const data: WeeklyGoalData = useMemo(
    () => buildWeeklyGoal(sessions ?? [], { plan: plan ?? null }),
    [sessions, plan],
  );

  const fillPct =
    data.ratioPct === null ? 0 : Math.min(100, Math.max(0, data.ratioPct));

  return (
    <section
      className={cn("fx-card rounded-2xl p-4 shadow-sm dark:shadow-lg", className)}
      data-testid="weekly-goal"
      data-state={
        !data.hasActivity ? "no-data" : data.hasHistory ? "ready" : "no-history"
      }
    >
      <div className="flex items-center justify-between gap-2 mb-3">
        <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <Target className="w-4 h-4 text-primary" aria-hidden="true" />
          Objetivo Semanal
        </h3>
        <span className="text-[12px] text-slate-500 dark:text-zinc-400">
          {data.weekRangeLabel}
        </span>
      </div>

      {!data.hasActivity ? (
        <div className="flex flex-col gap-1.5 py-1">
          <span className="text-[13px] text-slate-600 dark:text-zinc-300">
            Aún no hay entrenamientos esta semana.
          </span>
          <span className="text-[12px] text-slate-500 dark:text-zinc-400">
            Cuando entrenes, aquí verás si la semana va como tu media de las
            últimas cuatro.
          </span>
        </div>
      ) : (
        <>
          {/* Total de la semana frente a la media de referencia */}
          <div
            className="mb-1 flex items-center gap-2"
            title={describeWeeklyTotal(data)}
          >
            <span className="fx-num text-2xl text-slate-900 dark:text-white">
              {formatThousands(data.currentKg)}
            </span>
            <span className="text-[13px] text-slate-500 dark:text-zinc-400">
              kg esta semana
            </span>
            <span className="ml-auto">
              <RatioChip goal={data} />
            </span>
          </div>

          {data.hasHistory && (
            <div
              className="mb-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-white/10"
              role="img"
              aria-label={`${formatThousands(data.currentKg)} kg esta semana de una media de ${formatThousands(data.averageKg)} kg`}
            >
              <span
                className="block h-full rounded-full bg-primary"
                style={{ width: `${fillPct}%` }}
              />
            </div>
          )}

          <span className="block text-[12px] text-slate-500 dark:text-zinc-400">
            {data.averageCaption ??
              "Aún no hay semanas anteriores con las que comparar."}
          </span>
          {!data.hasHistory && (
            <span className="mt-1 block text-[12px] text-slate-500 dark:text-zinc-400">
              La media se calcula con las cuatro semanas anteriores; esta ya
              cuenta.
            </span>
          )}

          {data.warning && (
            <div
              className="mt-3 flex items-start gap-2 rounded-xl bg-warning-soft px-3 py-2"
              data-testid="weekly-goal-warning"
            >
              <AlertTriangle
                className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-warning"
                aria-hidden="true"
              />
              <span className="text-[12px] font-semibold text-warning">
                {data.warning}
              </span>
            </div>
          )}

          {data.restNote && (
            <div
              className="mt-3 flex items-start gap-2 rounded-xl bg-slate-500/10 px-3 py-2"
              data-testid="weekly-goal-rest"
            >
              <MoonStar
                className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-slate-600 dark:text-zinc-300"
                aria-hidden="true"
              />
              <span className="text-[12px] font-semibold text-slate-600 dark:text-zinc-300">
                {data.restNote}
              </span>
            </div>
          )}

          {/* Grupo a grupo: esta semana frente a la media semanal */}
          {data.hasHistory && data.groups.length > 0 && (
            <div className="mt-4 flex flex-col gap-3.5">
              {data.groups.map((group) => (
                <div key={group.key} data-group={group.key}>
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-[13px] font-semibold text-slate-700 dark:text-zinc-300">
                      {group.name}
                    </span>
                    <span className="fx-num flex-shrink-0 text-[12px] text-slate-500 dark:text-zinc-400">
                      {formatThousands(group.currentKg)} kg · media{" "}
                      {formatThousands(group.averageKg)} kg
                    </span>
                  </div>
                  <div
                    className="mt-1.5 flex flex-col gap-1"
                    role="img"
                    aria-label={`${group.name}: ${formatThousands(group.currentKg)} kg esta semana frente a una media de ${formatThousands(group.averageKg)} kg`}
                  >
                    <span
                      className="h-1.5 rounded-full"
                      style={{
                        width: `${group.currentBarPct}%`,
                        backgroundColor: group.color,
                      }}
                    />
                    <span
                      className="h-1.5 rounded-full bg-slate-300 dark:bg-white/20"
                      style={{ width: `${group.averageBarPct}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}

          {data.hasHistory && data.groups.length > 0 && (
            <div className="mt-4 flex items-center gap-3">
              <span className="flex items-center gap-1.5 text-[12px] text-slate-500 dark:text-zinc-400">
                <span
                  className="h-2 w-3.5 rounded-full bg-primary"
                  aria-hidden="true"
                />
                Esta semana
              </span>
              <span className="flex items-center gap-1.5 text-[12px] text-slate-500 dark:text-zinc-400">
                <span
                  className="h-2 w-3.5 rounded-full bg-slate-300 dark:bg-white/20"
                  aria-hidden="true"
                />
                Media
              </span>
            </div>
          )}
        </>
      )}
    </section>
  );
}
