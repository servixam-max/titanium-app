"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Play, ArrowRight, X } from "lucide-react";
import { ActiveWorkoutState } from "@/lib/types";
import { useAppStore } from "@/lib/store";
import ExitConfirmModal from "@/components/workout/ExitConfirmModal";

interface ActiveWorkoutBannerProps {
  activeWorkout: ActiveWorkoutState;
}

export default function ActiveWorkoutBanner({ activeWorkout }: ActiveWorkoutBannerProps) {
  const router = useRouter();
  const cancelWorkout = useAppStore((s) => s.cancelWorkout);
  const [confirmOpen, setConfirmOpen] = useState(false);
  if (!activeWorkout.routine) return null;

  return (
    <>
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        className="flex items-stretch gap-2"
      >
        <button
          type="button"
          onClick={() => router.push(`/workout/${activeWorkout.mode}`)}
          className="fx-press flex h-[62px] min-w-0 flex-1 items-center gap-3 rounded-2xl bg-primary px-4 text-left text-[color:var(--volt-ink)] shadow-md border-primary/40 transition-colors cursor-pointer"
        >
          <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-scrim/15 text-[color:var(--volt-ink)]">
            <Play className="h-5 w-5 fill-current" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-xs font-bold">
              Continuar entrenamiento
            </span>
            <span className="block truncate text-[13px] font-medium opacity-80">
              {activeWorkout.routine.title} · Ejercicio {activeWorkout.currentExerciseIndex + 1}
            </span>
          </span>
          <ArrowRight className="h-5 w-5 flex-shrink-0" />
        </button>
        <button
          type="button"
          onClick={() => setConfirmOpen(true)}
          aria-label="Cancelar entrenamiento"
          title="Cancelar entrenamiento"
          className="fx-press flex h-[62px] w-12 flex-shrink-0 items-center justify-center rounded-2xl border border-error/20 bg-danger-soft text-danger cursor-pointer"
        >
          <X className="h-5 w-5" />
        </button>
      </motion.div>

      <ExitConfirmModal
        open={confirmOpen}
        showSave={false}
        title="¿Cancelar el entrenamiento?"
        description="Se descartará el progreso de esta sesión. Podrás empezar otro cuando quieras."
        cancelLabel="Cancelar entreno"
        onCancel={() => {
          cancelWorkout();
          setConfirmOpen(false);
        }}
        onContinue={() => setConfirmOpen(false)}
      />
    </>
  );
}
