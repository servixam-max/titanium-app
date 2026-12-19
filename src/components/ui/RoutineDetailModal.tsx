"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { X, Play, Clock, Layers, CheckCircle2, Dumbbell, PersonStanding } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { Exercise, Routine, TrainingMode } from "@/lib/types";
import { getSupersetPartnerInRoutine } from "@/lib/supersets";
import { useAppStore } from "@/lib/store";
import ExerciseImage from "@/components/ui/ExerciseImage";
import ExerciseCard from "@/components/ui/ExerciseCard";
import WarmupModal from "@/components/ui/WarmupModal";

interface RoutineDetailModalProps {
  routine: Routine | null;
  isOpen: boolean;
  onClose: () => void;
  isCompletedToday?: boolean;
}

export default function RoutineDetailModal({
  routine,
  isOpen,
  onClose,
  isCompletedToday = false,
}: RoutineDetailModalProps) {
  const router = useRouter();
  const [mode, setMode] = useState<TrainingMode>("guided");
  const [showWarmupModal, setShowWarmupModal] = useState(false);
  const [selectedExerciseIdx, setSelectedExerciseIdx] = useState<number | undefined>(undefined);

  const {
    startWorkout,
    equipmentPreference,
    setEquipmentPreference,
  } = useAppStore();

  if (!routine) return null;

  const hasAlternatives = Boolean(
    routine.alternativeExercises && routine.alternativeExercises.length > 0
  );
  const exercises =
    hasAlternatives && equipmentPreference === "bodyweight"
      ? routine.alternativeExercises!
      : routine.exercises;

  const totalSets = exercises.reduce((sum, ex) => sum + ex.sets, 0);
  /** Compañero de superserie dentro de la lista mostrada (F2.3). */
  const supersetPartnerName = (exercise: Exercise): string | undefined =>
    getSupersetPartnerInRoutine(exercises, exercise)?.name;

  const handleStartWorkoutFlow = (exerciseIndex?: number) => {
    const targetIdx = exerciseIndex ?? 0;
    // Individual mode: user only wants to do this exercise, skip warmup entirely
    if (mode === "individual") {
      const workoutRoutine = {
        ...routine,
        exercises,
      };
      startWorkout(workoutRoutine, "individual", targetIdx);
      onClose();
      router.push("/workout/individual");
      return;
    }

    setSelectedExerciseIdx(targetIdx);
    setShowWarmupModal(true);
  };

  const handleWarmupConfirm = (wantWarmup: boolean) => {
    setShowWarmupModal(false);

    const workoutRoutine = {
      ...routine,
      exercises,
    };

    const targetIdx = selectedExerciseIdx ?? 0;
    startWorkout(workoutRoutine, "guided", targetIdx);
    onClose();

    if (wantWarmup) {
      router.push("/warmup?redirect=/workout/guided");
    } else {
      router.push("/workout/guided");
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[100] flex flex-col justify-end sm:justify-center items-center overflow-hidden">
          {/* Backdrop Blur with fade */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            onClick={onClose}
            className="absolute inset-0 bg-scrim/85 backdrop-blur-xl"
          />

          {/* Modal Bottom Sheet */}
          <motion.div
            initial={{ y: "100%", opacity: 0.8 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "100%", opacity: 0 }}
            transition={{ type: "spring", damping: 28, stiffness: 320 }}
            role="dialog"
            aria-modal="true"
            aria-label={`Detalle de la rutina ${routine.title}`}
            className="relative z-10 w-full sm:max-w-lg h-[90dvh] sm:h-[86dvh] bg-white dark:bg-[#0A0B10] border-t border-[var(--fx-hairline)] rounded-t-[32px] sm:rounded-3xl flex flex-col overflow-hidden shadow-[0_-20px_50px_rgba(0,0,0,0.3)] dark:shadow-[0_-20px_50px_rgba(0,0,0,0.9)]"
          >
            {/* Grabber bar for mobile feel */}
            <div className="w-12 h-1.5 bg-slate-300 dark:bg-white/20 rounded-full mx-auto mt-3 mb-1 sm:hidden flex-shrink-0" />

            {/* Header Hero Image */}
            <div className="fx-media relative h-44 sm:h-48 w-full bg-zinc-900 overflow-hidden flex-shrink-0">
              {routine.coverImage && (
                <ExerciseImage
                  src={routine.coverImage}
                  alt={routine.title}
                  size="sm" containerClassName="w-full h-full"
                  className="object-cover opacity-60 scale-105"
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/40 to-black/20" />

              {/* Top Close Button */}
              <button
                onClick={onClose}
                className="fx-media absolute top-3.5 right-4 w-10 h-10 rounded-full bg-scrim/60 backdrop-blur-md flex items-center justify-center text-zinc-300 hover:text-white hover:bg-scrim/80 transition-all z-20 cursor-pointer"
                aria-label="Cerrar"
              >
                <X className="w-5 h-5" />
              </button>

              {/* Routine Title overlay */}
              <div className="absolute bottom-3 left-4 right-4 z-10">
                <div className="flex items-center gap-2 mb-2 flex-wrap">
                  <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-primary text-black shadow-sm border-primary/40">
                    DÍA {routine.day < 10 ? `0${routine.day}` : routine.day}
                  </span>
                  <span className="text-[13px] text-white flex items-center gap-1 bg-scrim/60 backdrop-blur-md px-2.5 py-0.5 rounded-full border-hairline font-bold">
                    <Clock className="w-3.5 h-3.5 text-emerald-700 dark:text-[color:var(--volt)]" />
                    {routine.duration}
                  </span>
                  <span className="text-[13px] text-white flex items-center gap-1 bg-scrim/60 backdrop-blur-md px-2.5 py-0.5 rounded-full border-hairline font-bold">
                    <Layers className="w-3.5 h-3.5 text-primary" />
                    {totalSets} series
                  </span>
                </div>
                <h2 className="fx-num text-xl sm:text-2xl fx-on-media font-semibold tracking-tight truncate drop-shadow-md">
                  {routine.title}
                </h2>
              </div>
            </div>

            {/* Scrollable Content */}
            <div className="flex-1 overflow-y-auto px-4 py-3 flex flex-col gap-3.5">
              <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                {routine.subtitle}
              </p>

              {isCompletedToday && (
                <div className="p-3 bg-success-soft border-emerald-500/40 rounded-2xl flex items-center gap-2.5 text-emerald-700 dark:text-[color:var(--volt)] text-xs font-bold shadow-sm">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-[color:var(--volt)] flex-shrink-0" />
                  <span>¡Has completado esta rutina hoy! Puedes repetirla o entrenar de nuevo.</span>
                </div>
              )}

              {/* Equipment toggle if applicable */}
              {hasAlternatives && (
                <div className="p-1 bg-slate-100 dark:bg-[#131626] rounded-2xl flex gap-1 shadow-inner">
                  <button
                    type="button"
                    onClick={() => setEquipmentPreference("dumbbells")} className={`flex-1 py-2 rounded-xl text-xs font-mono font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${ equipmentPreference ==="dumbbells"
                        ? "bg-primary text-black shadow-sm"
                        : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <Dumbbell className="h-3.5 w-3.5" aria-hidden="true" /> Con Mancuernas
                  </button>
                  <button
                    type="button"
                    onClick={() => setEquipmentPreference("bodyweight")} className={`flex-1 py-2 rounded-xl text-xs font-mono font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${ equipmentPreference ==="bodyweight"
                        ? "bg-primary text-black shadow-sm"
                        : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    <PersonStanding className="h-3.5 w-3.5" aria-hidden="true" /> Peso Corporal
                  </button>
                </div>
              )}

              {/* Mode segmented control */}
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-slate-700 dark:text-zinc-300 font-bold">
                  {exercises.length} Ejercicios
                </span>
                <div className="relative flex bg-slate-100 dark:bg-[#131626] rounded-2xl p-1 text-[13px] font-bold">
                  <button
                    type="button"
                    onClick={() => setMode("guided")}
                    className={`relative z-10 px-3.5 py-1.5 rounded-xl transition-colors duration-200 cursor-pointer ${
                      mode === "guided" ? "text-white font-bold" : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {mode === "guided" && (
                      <motion.div
                        layoutId="detail-mode-pill"
                        className="absolute inset-0 bg-primary rounded-xl shadow-sm -z-10"
                        transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      />
                    )}
                    Modo Guiado
                  </button>
                  <button
                    type="button"
                    onClick={() => setMode("individual")}
                    className={`relative z-10 px-3.5 py-1.5 rounded-xl transition-colors duration-200 cursor-pointer ${
                      mode === "individual" ? "text-white font-bold" : "text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                    }`}
                  >
                    {mode === "individual" && (
                      <motion.div
                        layoutId="detail-mode-pill"
                        className="absolute inset-0 bg-primary rounded-xl shadow-sm -z-10"
                        transition={{ type: "spring", stiffness: 380, damping: 30 }}
                      />
                    )}
                    Individual
                  </button>
                </div>
              </div>

              {/* Exercises List with subtle stagger */}
              <div className="space-y-2 pb-6">
                {exercises.map((ex, idx) => (
                  <motion.div
                    key={ex.id || idx}
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.08 + idx * 0.04, duration: 0.3 }}
                  >
                    <ExerciseCard
                      exercise={ex}
                      index={idx}
                      mode={mode}
                      supersetPartnerName={supersetPartnerName(ex)}
                      onClick={() => {
                        handleStartWorkoutFlow(idx);
                      }}
                    />
                  </motion.div>
                ))}
              </div>
            </div>

            {/* Sticky Bottom Action Bar - completely above any navbar */}
            <div className="safe-bottom-pad flex flex-shrink-0 gap-2 border-t border-slate-200 bg-white/95 p-4 backdrop-blur-md shadow-lg dark:border-white/10 dark:bg-[#0d101a]/95 z-30">
              <button
                onClick={() => handleStartWorkoutFlow(0)}
                className="w-full h-14 bg-primary hover:brightness-105 text-black font-bold text-sm rounded-2xl flex items-center justify-center gap-2 shadow-md border-primary/40 transition-all cursor-pointer"
              >
                <Play className="w-5 h-5 fill-current" />
                <span>{mode === "guided" ? "INICIAR ENTRENAMIENTO GUIADO" : "INICIAR MODO INDIVIDUAL"}</span>
              </button>
            </div>
          </motion.div>

          {/* Warmup Question Modal */}
          <WarmupModal
            isOpen={showWarmupModal}
            onClose={() => setShowWarmupModal(false)}
            onStartWarmup={() => handleWarmupConfirm(true)}
            onSkipWarmup={() => handleWarmupConfirm(false)}
            routineTitle={routine.title}
          />
        </div>
      )}
    </AnimatePresence>
  );
}
