import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen } from "@testing-library/react";
import WeeklyGoal from "./WeeklyGoal";
import { getPlanSemanal } from "@/lib/weekly-plans";

// El objetivo semanal (F13.5). Lo que decide el componente: qué enseña sin
// datos y sin historial, el total con su porcentaje, el reparto por grupo con
// sus dos barras, el aviso del tramo final y el silencio en descanso
// obligatorio. La ventana y los cálculos tienen sus pruebas en
// `src/lib/weekly-goal.test.ts`.

// Sábado 12 dic 2026: la semana va del 7 al 13 y es el tramo final.
const SABADO = new Date(2026, 11, 12, 12, 0);
// Domingo 13 dic 2026: descanso obligatorio en el plan de 4 días.
const DOMINGO = new Date(2026, 11, 13, 12, 0);

/** Sesión completada con una serie de press de banca a una fecha local. */
function sessionAt(month: number, day: number, weight = 100, reps = 10) {
  return {
    completed: true,
    endTime: new Date(2026, month, day, 18, 0).toISOString(),
    exercises: [
      {
        exerciseId: "press-banca",
        exerciseName: "Press de Banca Plano",
        sets: [{ completed: true, weight, reps }],
      },
    ],
  };
}

/** Cuatro semanas de referencia con 100×10 (1.900 kg por semana). */
const HISTORIAL = [
  sessionAt(10, 30),
  sessionAt(10, 23),
  sessionAt(10, 16),
  sessionAt(10, 9),
];

const PLAN4 = getPlanSemanal("push-pull-4")!;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(SABADO);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("WeeklyGoal (F13.5)", () => {
  it("sin datos lo dice en claro y no finge barras", () => {
    render(<WeeklyGoal sessions={[]} />);

    expect(
      screen.getByText("Aún no hay entrenamientos esta semana."),
    ).toBeInTheDocument();
    expect(screen.queryAllByRole("img")).toHaveLength(0);
  });

  it("sin historial enseña lo de esta semana y avisa de que falta la media", () => {
    render(<WeeklyGoal sessions={[sessionAt(11, 8, 50)]} />);

    expect(screen.getByText("950")).toBeInTheDocument();
    expect(
      screen.getByText("Aún no hay semanas anteriores con las que comparar."),
    ).toBeInTheDocument();
    // Sin media no hay barras de grupo ni leyenda que comparar.
    expect(screen.queryAllByRole("img")).toHaveLength(0);
    expect(screen.queryByText("Media")).not.toBeInTheDocument();
  });

  it("el total lleva su porcentaje sobre la media", () => {
    render(<WeeklyGoal sessions={[...HISTORIAL, sessionAt(11, 8, 50)]} />);

    expect(screen.getByText("950")).toBeInTheDocument();
    expect(screen.getByText("50 %")).toBeInTheDocument();
    expect(
      screen.getByText("Media de las 4 semanas anteriores: 1.900 kg"),
    ).toBeInTheDocument();
  });

  it("avisa el sábado si la semana va corta", () => {
    render(<WeeklyGoal sessions={[...HISTORIAL, sessionAt(11, 8, 50)]} />);

    expect(
      screen.getByText(
        "Semana corta: vas al 50 % de tu media y quedan 2 días.",
      ),
    ).toBeInTheDocument();
  });

  it("el aviso sale también en descanso opcional: el plan deja entrenar", () => {
    render(
      <WeeklyGoal
        sessions={[...HISTORIAL, sessionAt(11, 8, 50)]}
        plan={PLAN4}
      />,
    );

    // El sábado es descanso opcional en el plan de 4 días.
    expect(screen.getByTestId("weekly-goal-warning")).toBeInTheDocument();
    expect(screen.queryByTestId("weekly-goal-rest")).not.toBeInTheDocument();
  });

  it("el domingo de descanso obligatorio no regaña: lo explica", () => {
    vi.setSystemTime(DOMINGO);
    render(
      <WeeklyGoal
        sessions={[...HISTORIAL, sessionAt(11, 12, 50)]}
        plan={PLAN4}
      />,
    );

    expect(screen.queryByTestId("weekly-goal-warning")).not.toBeInTheDocument();
    expect(screen.getByTestId("weekly-goal-rest")).toBeInTheDocument();
    expect(
      screen.getByText("Hoy toca descanso: el plan no pide más."),
    ).toBeInTheDocument();
  });

  it("cada grupo lleva sus dos barras y una descripción accesible", () => {
    const { container } = render(
      <WeeklyGoal sessions={[...HISTORIAL, sessionAt(11, 8, 50)]} />,
    );

    const grupos = container.querySelectorAll("[data-group]");
    expect(grupos.length).toBe(3);
    const pecho = container.querySelector('[data-group="chest"]')!;
    expect(pecho.querySelectorAll("span[style]").length).toBe(2);

    const descripcion = screen.getByRole("img", { name: /Pecho/ });
    expect(descripcion.getAttribute("aria-label")).toContain("500 kg esta semana");
    expect(descripcion.getAttribute("aria-label")).toContain(
      "una media de 1.000 kg",
    );
  });

  it("la leyenda distingue la semana en curso de la media", () => {
    render(<WeeklyGoal sessions={[...HISTORIAL, sessionAt(11, 8, 50)]} />);

    expect(screen.getByText("Esta semana")).toBeInTheDocument();
    expect(screen.getByText("Media")).toBeInTheDocument();
  });

  it("no explota sin sesiones (undefined o null)", () => {
    const { container: sinProps } = render(<WeeklyGoal />);
    expect(sinProps.querySelector("section")).not.toBeNull();

    const { container: conNull } = render(<WeeklyGoal sessions={null} plan={null} />);
    expect(conNull.querySelector("section")).not.toBeNull();
  });
});
