import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, act, waitFor } from "@testing-library/react";
import { useAppStore } from "@/lib/store";
import type { ActiveWorkoutState } from "@/lib/types";
import WorkoutControlsSync from "./WorkoutControlsSync";

// F14.5 — la notificación del entreno muestra la cuenta atrás del descanso.
// Aquí se prueba el puente completo con el plugin nativo simulado: se crea una
// sola vez, se actualiza cada segundo, al acabar el descanso aparece el texto
// de la serie (nunca 0:00) y al cambiar de serie el contador se reinicia sin
// volver a llamar a `start`.

const mocks = vi.hoisted(() => ({
  iniciar: vi.fn(),
  actualizar: vi.fn(),
  detener: vi.fn(),
  asegurarPermiso: vi.fn(),
  escuchar: vi.fn(),
  pendientes: vi.fn(),
  supported: vi.fn(),
}));

vi.mock("@/lib/workout-control-native", () => ({
  iniciarNotificacionEntreno: mocks.iniciar,
  actualizarNotificacionEntreno: mocks.actualizar,
  detenerNotificacionEntreno: mocks.detener,
  asegurarPermisoNotificacionesEntreno: mocks.asegurarPermiso,
  escucharControlEntreno: mocks.escuchar,
  accionesPendientesEntreno: mocks.pendientes,
  workoutControlsSupported: mocks.supported,
}));

vi.mock("@/hooks/useStoreHydrated", () => ({
  useStoreHydrated: () => true,
}));

vi.mock("next/navigation", () => ({
  usePathname: () => "/workout/guided",
  useRouter: () => ({ push: vi.fn() }),
}));

const SIN_ENTRENO: ActiveWorkoutState = {
  routine: null,
  mode: "guided",
  currentExerciseIndex: 0,
  currentSet: 1,
  currentRound: 1,
  equipmentPref: "dumbbells",
  isResting: false,
  restTimeRemaining: 0,
  isPreparing: false,
  prepTimeRemaining: 0,
  isWorking: false,
  workTimeRemaining: 0,
  session: null,
  exerciseWeights: {},
  exerciseReps: {},
  justFinished: false,
};

const ROUTINE = {
  id: "r1",
  day: 1,
  title: "Push",
  subtitle: "",
  type: "strength",
  duration: "40 min",
  difficulty: "Principiante",
  equipment: "dumbbells",
  exercises: [
    {
      id: "ex1",
      name: "Press banca",
      sets: 3,
      reps: "8-12",
      restSeconds: 75,
      equipment: "dumbbells",
    },
  ],
} as unknown as ActiveWorkoutState["routine"];

function entreno(
  overrides: Partial<ActiveWorkoutState> = {},
): ActiveWorkoutState {
  return {
    ...SIN_ENTRENO,
    routine: ROUTINE,
    currentExerciseIndex: 0,
    currentSet: 2,
    session: {
      id: "s1",
      routineId: "r1",
      routineName: "Push",
      mode: "guided",
      startTime: "2026-12-21T08:00:00.000Z",
      exercises: [],
      completed: false,
    } as unknown as ActiveWorkoutState["session"],
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.supported.mockReturnValue(true);
  mocks.iniciar.mockResolvedValue(true);
  mocks.actualizar.mockResolvedValue(true);
  mocks.detener.mockResolvedValue(undefined);
  mocks.asegurarPermiso.mockResolvedValue("granted");
  mocks.escuchar.mockResolvedValue(() => {});
  mocks.pendientes.mockResolvedValue([]);
  useAppStore.setState({ activeWorkout: SIN_ENTRENO });
});

describe("WorkoutControlsSync — cuenta atrás del descanso (F14.5)", () => {
  it("crea la notificación una vez y la actualiza cada segundo sin recrearla", async () => {
    useAppStore.setState({
      activeWorkout: entreno({ isResting: true, restTimeRemaining: 75 }),
    });
    const { unmount } = render(<WorkoutControlsSync />);

    await waitFor(() => expect(mocks.iniciar).toHaveBeenCalledTimes(1));
    expect(mocks.iniciar.mock.calls[0][0]).toMatchObject({
      title: "Press banca",
      text: "Descanso · 1:15 · siguiente: serie 2/3",
      resting: true,
    });

    act(() => {
      useAppStore.setState({
        activeWorkout: entreno({ isResting: true, restTimeRemaining: 74 }),
      });
    });
    await waitFor(() =>
      expect(mocks.actualizar).toHaveBeenLastCalledWith(
        expect.objectContaining({
          text: "Descanso · 1:14 · siguiente: serie 2/3",
          resting: true,
        }),
      ),
    );
    expect(mocks.iniciar).toHaveBeenCalledTimes(1);

    // Al acabar el descanso desaparece el contador y queda el texto de la serie.
    act(() => {
      useAppStore.setState({
        activeWorkout: entreno({ isResting: false, restTimeRemaining: 0 }),
      });
    });
    await waitFor(() =>
      expect(mocks.actualizar).toHaveBeenLastCalledWith(
        expect.objectContaining({
          text: "Serie 2/3 · 33 % completado",
          resting: false,
        }),
      ),
    );
    const textos = mocks.actualizar.mock.calls.map((c) => c[0].text as string);
    expect(textos.some((t) => t.includes("0:00"))).toBe(false);

    // La serie siguiente vuelve a descansar: el contador se reinicia con update.
    act(() => {
      useAppStore.setState({
        activeWorkout: entreno({
          currentSet: 3,
          isResting: true,
          restTimeRemaining: 75,
        }),
      });
    });
    await waitFor(() =>
      expect(mocks.actualizar).toHaveBeenLastCalledWith(
        expect.objectContaining({
          text: "Descanso · 1:15 · siguiente: serie 3/3",
          resting: true,
        }),
      ),
    );
    expect(mocks.iniciar).toHaveBeenCalledTimes(1);

    unmount();
    await waitFor(() => expect(mocks.detener).toHaveBeenCalled());
  });

  it("sin sesión activa no crea notificación", async () => {
    render(<WorkoutControlsSync />);
    await act(async () => {
      await Promise.resolve();
    });

    expect(mocks.iniciar).not.toHaveBeenCalled();
    expect(mocks.actualizar).not.toHaveBeenCalled();
  });

  it("al terminar el entreno retira la notificación", async () => {
    useAppStore.setState({
      activeWorkout: entreno({ isResting: true, restTimeRemaining: 30 }),
    });
    render(<WorkoutControlsSync />);
    await waitFor(() => expect(mocks.iniciar).toHaveBeenCalledTimes(1));

    act(() => {
      useAppStore.setState({
        activeWorkout: entreno({ justFinished: true, isResting: false }),
      });
    });
    await waitFor(() => expect(mocks.detener).toHaveBeenCalled());
  });
});
