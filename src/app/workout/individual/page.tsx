"use client";

import { useEffect, useState, useMemo } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { useAppStore } from "@/lib/store";
import {
  announceExerciseComplete,
  announceNextExercise,
  announceRest,
  announceWorkoutComplete,
  announceSetsRemaining,
  announcePrepareNext,
  setAudioMode,
  setVoiceRate,
  unlockAudio,
} from "@/lib/audio";
import { haptics } from "@/lib/haptics";
import { detectSupersetGroups } from "@/lib/workout";
import { countSetsDonePerRound, decideSupersetAdvance, SupersetAdvance } from "@/lib/supersets";
import { getExerciseNote } from "@/lib/workout-notes";
import { getAllRecords, ExerciseRecord } from "@/lib/records";
import { useLastPerformance } from "@/hooks/useLastPerformance";
import { useStoreHydrated, hasPersistedWorkout } from "@/hooks/useStoreHydrated";
import {
  WorkoutShell,
  ExerciseStage,
  ExerciseDotProgress,
  SetLogger,
  RestBar,
  ExitConfirmModal,
} from "@/components/workout";
import { useRenderProbe } from "@/hooks/useRenderProbe";

export default function IndividualWorkout() {
  const router = useRouter();
  useRenderProbe("individual-page");
  // F4.4 — suscripción por campo, nunca al store entero: con `useAppStore()` a
  // secas esta pantalla se repintaba en CADA tic del descanso (1/s), porque el
  // reloj vive dentro de activeWorkout y cualquier cambio del store cambiaba el
  // objeto de estado. Aquí no se selecciona ningún campo del reloj
  // (restTimeRemaining / isResting): el tic solo repinta la tarjeta del descanso
  // (RestBar), no la pantalla completa.
  const routine = useAppStore((s) => s.activeWorkout.routine);
  const currentExerciseIndex = useAppStore((s) => s.activeWorkout.currentExerciseIndex);
  const currentSet = useAppStore((s) => s.activeWorkout.currentSet);
  const currentRoundValue = useAppStore((s) => s.activeWorkout.currentRound);
  const justFinished = useAppStore((s) => s.activeWorkout.justFinished);
  const sessionCompleted = useAppStore((s) => s.activeWorkout.session?.completed);
  const sessionExercises = useAppStore((s) => s.activeWorkout.session?.exercises);
  const exerciseWeights = useAppStore((s) => s.activeWorkout.exerciseWeights);
  const exerciseReps = useAppStore((s) => s.activeWorkout.exerciseReps);
  const completeSet = useAppStore((s) => s.completeSet);
  const finishWorkout = useAppStore((s) => s.finishWorkout);
  const cancelWorkout = useAppStore((s) => s.cancelWorkout);
  const goToExercise = useAppStore((s) => s.goToExercise);
  const setExerciseReps = useAppStore((s) => s.setExerciseReps);
  const setExerciseWeight = useAppStore((s) => s.setExerciseWeight);
  const setExerciseNote = useAppStore((s) => s.setExerciseNote);
  const audioEnabled = useAppStore((s) => s.audioEnabled);
  const audioMode = useAppStore((s) => s.audioMode);
  const voiceRate = useAppStore((s) => s.voiceRate);
  const toggleAudio = useAppStore((s) => s.toggleAudio);
  const currentUser = useAppStore((s) => s.currentUser);

  const [flashKey, setFlashKey] = useState(0);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [isFinishing, setIsFinishing] = useState(false);
  const hydrated = useStoreHydrated();
  const [recordsMap, setRecordsMap] = useState<Map<string, ExerciseRecord>>(new Map());

  useEffect(() => {
    getAllRecords(currentUser?.id).then(setRecordsMap).catch(console.error);
  }, [currentUser?.id]);

  const currentRound = currentRoundValue ?? 1;
  const totalRounds = routine?.rounds ?? 1;
  const currentExercise = routine?.exercises[currentExerciseIndex];
  const currentNote = getExerciseNote(sessionExercises, currentExercise?.id);
  const { last: lastPerformance, suggestion } = useLastPerformance(currentExercise);
  const supersetGroups = useMemo(() => (routine ? detectSupersetGroups(routine) : []), [routine]);

  // Read exercise query param once if provided
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const exParam = params.get("exercise");
      if (exParam !== null) {
        const idx = Number(exParam);
        if (!isNaN(idx) && routine && idx >= 0 && idx < routine.exercises.length) {
          goToExercise(idx);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Redirect if workout just finished or no routine.
  // Se espera a la rehidratación: sin esto, abrir o recargar la URL del
  // entreno expulsaba a la home antes de que el estado persistido cargara.
  useEffect(() => {
    if (!hydrated) return;
    if (justFinished && sessionCompleted) {
      router.push("/workout/complete");
      return;
    }
    if (!routine) {
      // Si el entreno está en el almacenamiento pero aún no en el store
      // (carrera de hidratación), no se expulsa al usuario: se espera.
      if (hasPersistedWorkout()) return;
      router.push("/");
      return;
    }
  }, [hydrated, routine, justFinished, sessionCompleted, router]);

  // Sync audio engine
  useEffect(() => {
    setAudioMode(audioMode);
    setVoiceRate(voiceRate);
  }, [audioMode, voiceRate]);

  const totalExercises = routine?.exercises.length ?? 0;
  const totalSetsInRoutine = useMemo(
    () =>
      (routine?.exercises.reduce((sum, ex) => sum + (ex.sets || 3), 0) || 1) *
      totalRounds,
    [routine, totalRounds],
  );

  const completedSetsCount = useMemo(() => {
    if (!routine) return 0;
    const setsPerRound = routine.exercises.reduce(
      (sum, ex) => sum + (ex.sets || 3),
      0,
    );
    const completedRounds = Math.max(0, currentRound - 1);
    let count = completedRounds * setsPerRound;
    for (let i = 0; i < currentExerciseIndex; i++) {
      count += routine.exercises[i]?.sets || 3;
    }
    count += Math.max(0, currentSet - 1);
    return count;
  }, [currentExerciseIndex, currentSet, currentRound, routine]);

  if (!routine || !currentExercise) return null;

  const workoutPercent = Math.min(
    100,
    Math.round((completedSetsCount / Math.max(1, totalSetsInRoutine)) * 100),
  );

  const isLastSet = currentSet >= currentExercise.sets;
  const isLastExercise = currentExerciseIndex >= totalExercises - 1;
  const isLastRound = currentRound >= totalRounds;
  const isWorkoutFinishing = isLastSet && isLastExercise && isLastRound;

  const triggerFeedback = () => {
    setFlashKey((k) => k + 1);
    haptics.tick();
  };

  const handleComplete = async (rpe?: number) => {
    if (isFinishing) return;
    setIsFinishing(true);
    const targetMatch = currentExercise.reps.match(/\d+/g);
    const targetReps = targetMatch
      ? parseInt(targetMatch[targetMatch.length - 1], 10)
      : 10;
    const reps = exerciseReps[currentExercise.id] || targetReps;
    setExerciseReps(currentExercise.id, reps);

    triggerFeedback();

    const remainingSets = currentExercise.sets - currentSet;

    if (
      audioEnabled &&
      audioMode !== "silent" &&
      typeof window !== "undefined" &&
      "speechSynthesis" in window
    ) {
      unlockAudio();
    }

    if (audioEnabled) {
      if (isLastSet) {
        announceExerciseComplete();
      } else if (remainingSets <= 2) {
        announceSetsRemaining(remainingSets);
      } else {
        announceExerciseComplete();
      }
    }

    // Superserie (F2.3): anticipa la decisión del store (serie simulada) para
    // que el aviso de voz diga la verdad (directo sin descanso o vuelta completa).
    const setsDoneSimulated = countSetsDonePerRound(
      sessionExercises,
      routine.exercises,
      currentRound,
    ).map((done, idx) => (idx === currentExerciseIndex ? done + 1 : done));
    const supersetAdvance: SupersetAdvance | null = decideSupersetAdvance({
      exercises: routine.exercises,
      setsDone: setsDoneSimulated,
      exerciseIndex: currentExerciseIndex,
    });

    if (isWorkoutFinishing) {
      completeSet(currentExerciseIndex, currentSet, undefined, reps, undefined, rpe);
      if (audioEnabled) announceWorkoutComplete();
      haptics.complete();
      await finishWorkout();
      router.push("/workout/complete");
      return;
    }
    setIsFinishing(false);

    completeSet(currentExerciseIndex, currentSet, undefined, reps, undefined, rpe);

    const announcedPartner =
      supersetAdvance && supersetAdvance.restSeconds === 0
        ? routine.exercises[supersetAdvance.exerciseIndex]
        : undefined;

    if (announcedPartner && audioEnabled) {
      // Superserie: no hay descanso intermedio, se pasa directo al compañero.
      setTimeout(() => announceNextExercise(announcedPartner.name), 800);
    } else if (!isLastSet && audioEnabled) {
      setTimeout(() => announceRest(currentExercise.restSeconds), 800);
    } else if (isLastSet) {
      const nextEx = routine.exercises[currentExerciseIndex + 1];
      if (nextEx && audioEnabled) {
        setTimeout(
          () => announcePrepareNext(nextEx.name, nextEx.restSeconds),
          1000,
        );
      }
    }
  };

  const handleRepeatLastSet = () => {
    const targetSet = Math.max(1, currentSet - 1);
    useAppStore.getState().setWorkoutSet(targetSet);
    haptics.tick();
  };

  const handleExit = async (save: boolean) => {
    if (save) {
      await finishWorkout();
      setShowExitConfirm(false);
      router.push("/workout/complete");
    } else {
      cancelWorkout();
      setShowExitConfirm(false);
      router.push("/");
    }
  };

  const navigateExercise = (delta: number) => {
    const newIndex = Math.max(0, Math.min(totalExercises - 1, currentExerciseIndex + delta));
    goToExercise(newIndex);
  };

  return (
    <>
      {flashKey > 0 && (
        <div
          key={flashKey}
          className="fixed inset-0 z-[70] bg-primary/30 pointer-events-none animate-flash"
          onAnimationEnd={() => setFlashKey(0)}
        />
      )}
      <WorkoutShell
        title={currentExercise.name}
        progress={workoutPercent}
        showBack
        onBack={() => setShowExitConfirm(true)}
        audioEnabled={audioEnabled}
        onToggleAudio={toggleAudio}
        footer={
          <SetLogger
            exercise={currentExercise}
            isLastSet={isLastSet}
            isLastExercise={isLastExercise}
            weight={exerciseWeights[currentExercise.id] || 0}
            reps={exerciseReps[currentExercise.id] || 0}
            note={currentNote}
            showRepeat={currentSet > 1}
            existingRecord={recordsMap.get(currentExercise.id)}
            lastPerformance={lastPerformance}
            suggestion={suggestion}
            onWeightChange={(w) => setExerciseWeight(currentExercise.id, w)}
            onRepsChange={(r) => setExerciseReps(currentExercise.id, r)}
            onNoteChange={(text) => setExerciseNote(currentExercise.id, text)}
            onComplete={handleComplete}
            onRepeatLastSet={handleRepeatLastSet}
          />
        }
      >
        <RestBar />
        <div className="flex-shrink-0">
          <div className="flex items-center justify-between mb-1.5 px-1">
            <span className="text-primary font-bold text-[13px] flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-primary animate-pulse" />
              {workoutPercent}% COMPLETADO
            </span>
            <span className="text-zinc-400 font-bold text-[13px]">
              SERIE {completedSetsCount}/{totalSetsInRoutine}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <button
              onClick={() => navigateExercise(-1)}
              disabled={currentExerciseIndex === 0}
              className="fx-press flex h-11 w-11 items-center justify-center rounded-xl text-zinc-400 transition-colors disabled:opacity-30 cursor-pointer"
              aria-label="Ejercicio anterior"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <ExerciseDotProgress
              exercises={routine.exercises}
              currentExerciseIndex={currentExerciseIndex}
              onSelect={(idx) => goToExercise(idx)}
            />
            <button
              onClick={() => navigateExercise(1)}
              disabled={currentExerciseIndex >= totalExercises - 1}
              className="fx-press flex h-11 w-11 items-center justify-center rounded-xl text-zinc-400 transition-colors disabled:opacity-30 cursor-pointer"
              aria-label="Ejercicio siguiente"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
          </div>
        </div>

        <ExerciseStage
          exercise={currentExercise}
          currentSet={currentSet}
          exerciseIndex={currentExerciseIndex}
          groups={supersetGroups}
          routine={routine}
          className="flex-1 min-h-0"
        />
      </WorkoutShell>

      <ExitConfirmModal
        open={showExitConfirm}
        onSave={() => handleExit(true)}
        onCancel={() => handleExit(false)}
        onContinue={() => setShowExitConfirm(false)}
      />
    </>
  );
}
