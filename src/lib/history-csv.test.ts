import { describe, it, expect } from "vitest";
import {
  HISTORY_CSV_BOM,
  HISTORY_CSV_COLUMNS,
  buildHistoryCsv,
  countHistoryCsvRows,
  formatCsvDateTime,
  formatDecimalEs,
  historyCsvFileName,
  type HistoryCsvSessionLike,
} from "./history-csv";

// F13.3 — el historial en CSV para abrirlo en Excel o Numbers.
// Lo que se fija aquí es el contrato del archivo: una fila por serie, `;` como
// separador, coma decimal española, BOM UTF-8 para los acentos y filas que
// cuadran con lo que muestra el Historial.

function set(partial: Record<string, unknown> = {}) {
  return {
    setNumber: 1,
    weight: 40,
    reps: 10,
    completed: true,
    ...partial,
  };
}

function session(partial: Partial<HistoryCsvSessionLike> = {}): HistoryCsvSessionLike {
  return {
    routineId: 1,
    routineName: "Empuje",
    mode: "guided",
    startTime: new Date(2026, 9, 4, 18, 30).toISOString(),
    exercises: [
      {
        exerciseId: "bench-press",
        exerciseName: "Press de Banca",
        sets: [set(), set({ setNumber: 2, weight: 42.5, reps: 8 })],
      },
    ],
    ...partial,
  };
}

function lines(csv: string): string[] {
  // CRLF final incluido: el último elemento tras split es vacío.
  return csv.replace(/^\uFEFF/, "").split("\r\n");
}

describe("buildHistoryCsv — formato del archivo", () => {
  it("empieza con BOM UTF-8 y una cabecera con separador de punto y coma", () => {
    const csv = buildHistoryCsv([session()]);
    expect(csv.startsWith(HISTORY_CSV_BOM)).toBe(true);
    const [header] = lines(csv);
    expect(header).toBe(HISTORY_CSV_COLUMNS.join(";"));
    expect(header).toContain("Peso (kg)");
    expect(csv).toContain("\r\n");
  });

  it("escribe una fila por serie, en el orden de la pantalla", () => {
    const csv = buildHistoryCsv([
      session(),
      session({
        routineId: 2,
        routineName: "Tirón",
        startTime: new Date(2026, 9, 3, 19, 5).toISOString(),
        exercises: [
          {
            exerciseId: "row",
            exerciseName: "Remo con Barra",
            sets: [set({ weight: 50, reps: 12 })],
          },
        ],
      }),
    ]);
    const rows = lines(csv).filter(Boolean);
    // cabecera + 2 series del primer entreno + 1 del segundo
    expect(rows).toHaveLength(1 + 2 + 1);
    expect(rows[1]).toContain("Press de Banca");
    expect(rows[2]).toContain("42,5");
    expect(rows[3]).toContain("Remo con Barra");
  });

  it("formatea la fecha y la hora en español, sin depender del ICU", () => {
    const { date, time } = formatCsvDateTime(
      new Date(2026, 9, 4, 18, 5).toISOString(),
    );
    expect(date).toBe("04/10/2026");
    expect(time).toBe("18:05");
    const csv = buildHistoryCsv([session()]);
    const first = lines(csv)[1];
    expect(first.startsWith("04/10/2026;18:30;")).toBe(true);
  });

  it("usa coma decimal y calcula el volumen peso × reps", () => {
    const csv = buildHistoryCsv([session()]);
    const row = lines(csv)[2].split(";");
    // Fecha;Hora;Rutina;Modo;Ejercicio;Serie;Peso;Reps;RPE;Volumen;Completada
    expect(row[6]).toBe("42,5");
    expect(row[7]).toBe("8");
    expect(row[9]).toBe("340");
  });

  it("deja vacíos peso, reps, RPE y volumen cuando la serie no los tiene", () => {
    const csv = buildHistoryCsv([
      session({
        exercises: [
          {
            exerciseId: "plank",
            exerciseName: "Plancha",
            sets: [set({ weight: null, reps: null, rpe: null })],
          },
        ],
      }),
    ]);
    const row = lines(csv)[1].split(";");
    expect(row[6]).toBe("");
    expect(row[7]).toBe("");
    expect(row[8]).toBe("");
    expect(row[9]).toBe("");
    expect(row[10]).toBe("Sí");
  });

  it("usa las reps prescritas del catálogo cuando la serie no las guardó", () => {
    const csv = buildHistoryCsv(
      [
        session({
          exercises: [
            {
              exerciseId: "bench-press",
              exerciseName: "Press de Banca",
              sets: [set({ reps: null, weight: 60 })],
            },
          ],
        }),
      ],
      { baseReps: () => 10 },
    );
    const row = lines(csv)[1].split(";");
    expect(row[7]).toBe("10");
    expect(row[9]).toBe("600");
  });

  it("marca las series no completadas como «No»", () => {
    const csv = buildHistoryCsv([
      session({ exercises: [{ exerciseId: "x", exerciseName: "X", sets: [set({ completed: false })] }] }),
    ]);
    expect(lines(csv)[1].endsWith(";No")).toBe(true);
  });

  it("el nombre de la rutina de la pantalla manda sobre el guardado", () => {
    const csv = buildHistoryCsv([session()], {
      routineLabel: () => "Día 1 • Empuje",
    });
    expect(lines(csv)[1]).toContain("Día 1 • Empuje");
  });

  it("sin nombre de pantalla cae al guardado y, si falta, a «Día N»", () => {
    const conNombre = buildHistoryCsv([session({ routineName: "Pierna" })]);
    expect(lines(conNombre)[1].split(";")[2]).toBe("Pierna");

    const sinNombre = buildHistoryCsv([
      session({ routineName: null, routineId: 7 }),
    ]);
    expect(lines(sinNombre)[1].split(";")[2]).toBe("Día 7");
  });

  it("traduce el modo a lo que se ve en la app", () => {
    const guided = buildHistoryCsv([session({ mode: "guided" })]);
    expect(lines(guided)[1].split(";")[3]).toBe("Guiado");
    const individual = buildHistoryCsv([session({ mode: "individual" })]);
    expect(lines(individual)[1].split(";")[3]).toBe("Individual");
  });

  it("escapa punto y coma, comillas y saltos de línea (RFC 4180)", () => {
    const csv = buildHistoryCsv([
      session({
        exercises: [
          {
            exerciseId: "raro",
            exerciseName: 'Press "inclinado"; con salto\nde línea',
            sets: [set()],
          },
        ],
      }),
    ]);
    const row = lines(csv)[1];
    expect(row).toContain('"Press ""inclinado""; con salto');
    expect(row).toContain('línea"');
    // El salto de línea va dentro de un campo entrecomillado: sigue siendo una
    // sola fila lógica para cualquier lector de CSV.
    expect(lines(csv).filter((line) => line.trim() !== "")).toHaveLength(2);
  });

  it("neutraliza fórmulas para que la hoja no las ejecute", () => {
    const csv = buildHistoryCsv([
      session({
        exercises: [
          { exerciseId: "f", exerciseName: "=HYPERLINK(1)", sets: [set()] },
        ],
      }),
    ]);
    expect(lines(csv)[1]).toContain("'=HYPERLINK(1)");
  });

  it("no inventa fecha cuando el sello no es válido", () => {
    const csv = buildHistoryCsv([session({ startTime: "no-es-fecha" })]);
    const row = lines(csv)[1].split(";");
    expect(row[0]).toBe("");
    expect(row[1]).toBe("");
  });

  it("resiste sesiones y ejercicios nulos sin romper el archivo", () => {
    const csv = buildHistoryCsv([
      null,
      session({ exercises: [null, { exerciseName: "Sentadilla", sets: [null, set()] }] }),
    ]);
    const rows = lines(csv).filter(Boolean);
    expect(rows).toHaveLength(2);
    expect(rows[1]).toContain("Sentadilla");
  });

  it("sin sesiones produce solo la cabecera", () => {
    const csv = buildHistoryCsv([]);
    expect(lines(csv).filter(Boolean)).toEqual([HISTORY_CSV_COLUMNS.join(";")]);
  });
});

describe("countHistoryCsvRows — el número del botón", () => {
  it("cuenta una fila por serie de todas las sesiones", () => {
    expect(countHistoryCsvRows([session(), session({ exercises: [] })])).toBe(2);
    expect(countHistoryCsvRows([])).toBe(0);
    expect(countHistoryCsvRows(null)).toBe(0);
  });
});

describe("historyCsvFileName — nombre determinista", () => {
  it("usa el usuario limpio y la fecha del día", () => {
    expect(historyCsvFileName("Xam", "2026-12-13T09:00:00.000Z")).toBe(
      "fortixam-historial-xam-2026-12-13.csv",
    );
  });

  it("sin usuario usa «usuario» y no deja caracteres raros", () => {
    expect(historyCsvFileName(undefined, "2026-12-13T09:00:00.000Z")).toBe(
      "fortixam-historial-usuario-2026-12-13.csv",
    );
    expect(historyCsvFileName("Rocío Ñ", "2026-12-13T09:00:00.000Z")).toMatch(
      /^fortixam-historial-roc_o__-2026-12-13\.csv$/,
    );
  });
});

describe("formatDecimalEs — cifras a la española", () => {
  it("cambia el punto por coma y recorta decimales", () => {
    expect(formatDecimalEs(42.5)).toBe("42,5");
    expect(formatDecimalEs(340)).toBe("340");
    expect(formatDecimalEs(2.345)).toBe("2,35");
    expect(formatDecimalEs(Number.NaN)).toBe("");
  });
});
