"use client";

import { useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, Play, Clock, Dumbbell, Activity, Layers, AlertTriangle } from "lucide-react";
import { Exercise, WorkoutSession } from "@/lib/types";
import ExerciseImage from "@/components/ui/ExerciseImage";
import { haptics } from "@/lib/haptics";
import { getStagnation } from "@/lib/stagnation";

interface ExerciseDetailModalProps {
  exercise: Exercise | null;
  isOpen: boolean;
  onClose: () => void;
  onStartExercise: (exercise: Exercise) => void;
  /** Historial local del usuario para el aviso de estancamiento (F14.2). */
  sessions?: WorkoutSession[];
}

const MUSCLE_NAMES: Record<string, string> = {
  chest: "Pecho",
  back: "Espalda",
  legs: "Piernas",
  shoulders: "Hombros",
  biceps: "Bíceps",
  triceps: "Tríceps",
  core: "Abdomen / Core",
  full_body: "Full Body / Cardio",
};

export default function ExerciseDetailModal({
  exercise,
  isOpen,
  onClose,
  onStartExercise,
  sessions,
}: ExerciseDetailModalProps) {
  const stagnation = useMemo(
    () => (exercise ? getStagnation(sessions ?? [], exercise) : null),
    [sessions, exercise],
  );

  if (!exercise) return null;

  const muscle = MUSCLE_NAMES[exercise.category || ""] || exercise.category || "General";
  const isDumbbell = exercise.equipment === "dumbbells";

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[120] flex flex-col justify-end sm:justify-center items-center overflow-hidden">
          {/* Backdrop Blur */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-scrim/85 backdrop-blur-xl"
          />

          {/* Modal Card Sheet */}
          <motion.div
            initial={{ y: "100%", opacity: 0.5 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "100%", opacity: 0 }}
            transition={{ type: "spring", damping: 28, stiffness: 300 }}
            className="relative w-full max-w-lg bg-white fx-surface border-t border-[var(--fx-hairline)] rounded-t-[32px] sm:rounded-3xl shadow-xl overflow-hidden z-10 max-h-[90vh] flex flex-col"
          >
            {/* Top Close Button */}
            <button
              onClick={() => {
                haptics.selection();
                onClose();
              }}
              className="fx-media absolute top-4 right-4 z-20 w-9 h-9 rounded-full bg-scrim/60 backdrop-blur-md border-hairline text-white flex items-center justify-center transition-transform cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header Image */}
            <div className="fx-media relative w-full aspect-[4/3] bg-scrim/50 overflow-hidden flex-shrink-0">
              {exercise.image ? (
                <ExerciseImage
                  src={exercise.image}
                  alt={exercise.name}
                  containerClassName="w-full h-full"
                  className="object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center text-zinc-600">
                  <Dumbbell className="w-12 h-12" />
                </div>
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/40 pointer-events-none" />

              {/* Tags overlay */}
              <div className="absolute bottom-3 left-4 right-4 flex items-center justify-between pointer-events-none">
                <span className="px-3 py-1 rounded-xl bg-primary text-black font-bold text-xs border-primary/40 shadow-sm"> {muscle} </span> <span className={`px-2.5 py-1 rounded-xl text-xs font-mono font-bold ${ isDumbbell ?"bg-warning-soft text-amber-300 border-amber-500/40"
                      : "bg-info-soft text-emerald-700 dark:text-[color:var(--volt)] border-[color:var(--volt)]/40"
                  }`}
                >
                  {isDumbbell ? "Mancuernas" : "Peso Corporal"}
                </span>
              </div>
            </div>

            {/* Body Info */}
            <div className="p-5 flex flex-col gap-4 overflow-y-auto">
              <div>
                <h3 className="fx-num text-xl sm:text-2xl font-semibold text-slate-900 dark:text-white tracking-tight leading-tight">
                  {exercise.name}
                </h3>
                {exercise.difficulty && (
                  <span className="text-xs text-slate-600 dark:text-zinc-400 mt-1 block">
                    Nivel: <strong className="text-primary">{exercise.difficulty}</strong>
                  </span>
                )}
              </div>

              {/* Aviso de estancamiento (F14.2): tres sesiones con la misma marca */}
              {stagnation?.stagnant && stagnation.markLabel && stagnation.suggestion && (
                <div
                  role="status"
                  data-testid="exercise-stagnation"
                  className="flex items-start gap-2.5 rounded-2xl bg-warning-soft px-3.5 py-3"
                >
                  <AlertTriangle
                    className="mt-0.5 h-4 w-4 flex-shrink-0 text-warning"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex flex-col gap-1">
                    <span className="text-xs font-bold text-warning">
                      Estancamiento: {stagnation.streak} sesiones seguidas con la misma marca
                    </span>
                    <span className="text-xs text-slate-700 dark:text-zinc-200">
                      {stagnation.markLabel}.{" "}
                      <strong className="font-semibold text-slate-900 dark:text-white">
                        {stagnation.suggestion.title}:
                      </strong>{" "}
                      {stagnation.suggestion.detail}
                    </span>
                  </div>
                </div>
              )}

              {/* Key Specs Pills */}
              <div className="grid grid-cols-3 gap-2 py-1">
                <div className="p-3 rounded-2xl bg-slate-50 fx-surface flex flex-col items-center text-center shadow-sm">
                  <Layers className="w-4 h-4 text-primary mb-1" />
                  <span className="text-[12px] text-slate-600 dark:text-zinc-400 font-bold">Series</span>
                  <span className="text-base font-semibold text-slate-900 dark:text-white">{exercise.sets}</span>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 fx-surface flex flex-col items-center text-center shadow-sm">
                  <Activity className="w-4 h-4 text-amber-700 dark:text-amber-400 mb-1" />
                  <span className="text-[12px] text-slate-600 dark:text-zinc-400 font-bold">Reps</span>
                  <span className="text-sm font-semibold text-slate-900 dark:text-white truncate max-w-full">
                    {exercise.reps}
                  </span>
                </div>
                <div className="p-3 rounded-2xl bg-slate-50 fx-surface flex flex-col items-center text-center shadow-sm">
                  <Clock className="w-4 h-4 text-emerald-700 dark:text-[color:var(--volt)] mb-1" />
                  <span className="text-[12px] text-slate-600 dark:text-zinc-400 font-bold">Descanso</span>
                  <span className="text-base font-semibold text-emerald-700 dark:text-[color:var(--volt)]">
                    {exercise.restSeconds}s
                  </span>
                </div>
              </div>

              {/* Description */}
              {exercise.description && (
                <div className="p-3.5 rounded-2xl bg-slate-50 fx-surface shadow-sm">
                  <span className="text-[12px] font-semibold text-slate-700 dark:text-zinc-400 block mb-1">
                    Técnica y Ejecución
                  </span>
                  <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
                    {exercise.description}
                  </p>
                </div>
              )}

              {/* Tempo Tip */}
              {exercise.tempo && (
                <div className="flex items-center justify-between p-3 rounded-xl bg-slate-50 fx-surface text-xs shadow-sm">
                  <span className="text-slate-600 dark:text-zinc-400">Tempo de ejecución:</span>
                  <span className="text-primary font-bold">{exercise.tempo}</span>
                </div>
              )}
            </div>

            {/* Bottom Sticky Action Button */}
            <div className="p-4 border-t border-slate-200 dark:border-white/10 bg-white/95 dark:bg-[#0d101a]/95 backdrop-blur-md">
              <button
                onClick={() => {
                  haptics.impact();
                  onStartExercise(exercise);
                }}
                className="w-full h-14 bg-primary hover:brightness-105 text-black font-bold text-sm rounded-2xl flex items-center justify-center gap-2 shadow-md border-primary/40 transition-all cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Entrenar este ejercicio ahora</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
