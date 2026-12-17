import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import ExerciseDetailModal from "./ExerciseDetailModal";
import type { Exercise, SetLog, WorkoutSession } from "@/lib/types";

const EXERCISE: Exercise = {
  id: "d1-1",
  name: "Press de Banca Plano",
  sets: 3,
  reps: "10-12",
  restSeconds: 90,
  equipment: "dumbbells",
  category: "chest",
  difficulty: "Intermedio",
  description: "Empuje horizontal con mancuernas.",
};

function makeSession(daysAgo: number, series: number): WorkoutSession {
  const date = new Date(Date.UTC(2026, 11, 15, 18, 0) - daysAgo * 86_400_000).toISOString();
  const sets: SetLog[] = Array.from({ length: series }, (_, i) => ({
    id: `s-${daysAgo}-${i}`,
    setNumber: i + 1,
    weight: 40,
    reps: 10,
    completed: true,
    timestamp: date,
  })) as SetLog[];
  return {
    id: `session-${daysAgo}`,
    routineId: 1,
    mode: "guided",
    startTime: date,
    endTime: date,
    completed: true,
    exercises: [
      {
        id: `log-${daysAgo}`,
        exerciseId: EXERCISE.id,
        exerciseName: EXERCISE.name,
        order: 0,
        sets,
      },
    ],
  } as WorkoutSession;
}

function renderModal(sessions?: WorkoutSession[]) {
  return render(
    <ExerciseDetailModal
      exercise={EXERCISE}
      isOpen
      onClose={vi.fn()}
      onStartExercise={vi.fn()}
      sessions={sessions}
    />,
  );
}

describe("ExerciseDetailModal — aviso de estancamiento (F14.2)", () => {
  it("con tres sesiones idénticas muestra el aviso y una sugerencia concreta", () => {
    renderModal([makeSession(2, 3), makeSession(5, 3), makeSession(8, 3)]);

    const aviso = screen.getByTestId("exercise-stagnation");
    expect(aviso).toBeInTheDocument();
    expect(aviso).toHaveTextContent("Estancamiento: 3 sesiones seguidas con la misma marca");
    expect(aviso).toHaveTextContent("40 kg × 10 reps · 3 series");
    expect(aviso).toHaveTextContent("Baja el peso y sube repeticiones:");
  });

  it("añadir una serie a la última sesión retira el aviso", () => {
    renderModal([makeSession(2, 4), makeSession(5, 3), makeSession(8, 3)]);

    expect(screen.queryByTestId("exercise-stagnation")).not.toBeInTheDocument();
  });

  it("con menos de tres registros no avisa", () => {
    renderModal([makeSession(2, 3), makeSession(5, 3)]);

    expect(screen.queryByTestId("exercise-stagnation")).not.toBeInTheDocument();
  });

  it("sin historial no avisa ni rompe la ficha", () => {
    renderModal([]);

    expect(screen.getByText("Press de Banca Plano")).toBeInTheDocument();
    expect(screen.queryByTestId("exercise-stagnation")).not.toBeInTheDocument();
  });
});
