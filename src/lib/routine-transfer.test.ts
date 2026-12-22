import { describe, it, expect } from "vitest";
import {
  ROUTINE_EXPORT_APP,
  ROUTINE_EXPORT_FORMAT,
  ROUTINE_EXPORT_KIND,
  RoutineParseError,
  buildRoutineExport,
  importRoutineFromJson,
  parseRoutineJson,
  routineExportText,
  routineFileName,
  routineFromImport,
} from "./routine-transfer";
import type { Routine } from "./types";

// Exportar e importar una rutina propia (F14.6). Aquí se decide, sin WebView,
// cómo se escribe el archivo, qué se acepta al importar (con mensajes claros
// para el usuario), el nombre determinista del fichero y la reconstrucción de
// la rutina para «Mis Rutinas». El camino nativo (compartir/descargar) se
// prueba en el e2e `routine-export-import.spec.js`.

const RUTINA_FUERZA: Routine = {
  id: "custom-1",
  day: 18,
  title: "Pectoral Máximo",
  subtitle: "2 ejercicios configurados a medida",
  type: "strength",
  duration: "24 min",
  difficulty: "Intermedio",
  equipment: "Personalizado",
  categoryTag: "personalizado",
  coverImage: "/images/exercises/press_banca/screen.webp",
  createdAt: "2026-12-01T10:00:00.000Z",
  exercises: [
    {
      id: "d1-1",
      name: "Press de Banca Plano",
      sets: 4,
      reps: "10",
      restSeconds: 90,
      equipment: "both",
      category: "chest",
      difficulty: "Intermedio",
      image: "/images/exercises/press_banca/screen.webp",
      description: "Baja la barra con control hasta el pecho.",
    },
    {
      id: "d1-2",
      name: "Aperturas con Mancuernas",
      sets: 3,
      reps: "12",
      restSeconds: 60,
      equipment: "dumbbells",
      category: "chest",
      difficulty: "Principiante",
      image: "/images/exercises/aperturas/screen.webp",
    },
  ],
};

const RUTINA_HIIT: Routine = {
  id: "custom-2",
  day: 18,
  title: "Tabata Quemagrasa",
  subtitle: "2 ejercicios configurados a medida",
  type: "hiit",
  duration: "8 min",
  difficulty: "Cardio HIIT",
  equipment: "Personalizado",
  categoryTag: "personalizado",
  createdAt: "2026-12-01T10:00:00.000Z",
  exercises: [
    {
      id: "h-1",
      name: "Burpees",
      sets: 4,
      reps: "20s",
      restSeconds: 10,
      equipment: "bodyweight",
      category: "hiit",
      difficulty: "Cardio HIIT",
      workSeconds: 20,
      image: "/images/exercises/burpees/screen.webp",
    },
    {
      id: "h-2",
      name: "Mountain Climbers",
      sets: 4,
      reps: "20s",
      restSeconds: 10,
      equipment: "bodyweight",
      category: "hiit",
      difficulty: "Cardio HIIT",
      workSeconds: 20,
    },
  ],
};

/** Archivo mínimo válido para reutilizar en las pruebas de error. */
function archivoBase(overrides: { rutina?: Record<string, unknown> } = {}): Record<string, unknown> {
  const { rutina, ...rest } = overrides;
  return {
    app: "FORTIXAM",
    tipo: "rutina",
    formato: 1,
    exportada: "2026-12-22T09:00:00.000Z",
    rutina: {
      nombre: "Rutina de prueba",
      tipo: "fuerza",
      duracion: "10 min",
      ejercicios: [
        {
          nombre: "Press de Banca",
          series: 3,
          repeticiones: 10,
          descanso: 60,
        },
      ],
      ...(rutina ?? {}),
    },
    ...rest,
  };
}

function esperarError(texto: string, code: string, mensaje: string) {
  try {
    parseRoutineJson(texto);
    throw new Error("no debería llegar aquí");
  } catch (err) {
    expect(err).toBeInstanceOf(RoutineParseError);
    const rutinaError = err as RoutineParseError;
    expect(rutinaError.code).toBe(code);
    expect(rutinaError.userMessage).toContain(mensaje);
  }
}

describe("buildRoutineExport — forma del archivo exportado", () => {
  it("exporta una rutina de fuerza con claves legibles en español", () => {
    const archivo = buildRoutineExport(RUTINA_FUERZA, "2026-12-22T09:00:00.000Z");

    expect(archivo.app).toBe(ROUTINE_EXPORT_APP);
    expect(archivo.tipo).toBe(ROUTINE_EXPORT_KIND);
    expect(archivo.formato).toBe(ROUTINE_EXPORT_FORMAT);
    expect(archivo.exportada).toBe("2026-12-22T09:00:00.000Z");
    expect(archivo.rutina.nombre).toBe("Pectoral Máximo");
    expect(archivo.rutina.tipo).toBe("fuerza");
    expect(archivo.rutina.duracion).toBe("24 min");
    expect(archivo.rutina.ejercicios).toHaveLength(2);

    const primero = archivo.rutina.ejercicios[0];
    expect(primero.nombre).toBe("Press de Banca Plano");
    expect(primero.series).toBe(4);
    expect(primero.repeticiones).toBe(10);
    expect(primero.descanso).toBe(90);
    expect(primero.musculo).toBe("chest");
    expect(primero.equipo).toBe("both");
    expect(primero.dificultad).toBe("Intermedio");
    expect(primero.imagen).toBe("/images/exercises/press_banca/screen.webp");
    expect(primero.descripcion).toContain("Baja la barra");

    // El texto es JSON con sangría y palabras que una persona reconoce.
    const texto = routineExportText(RUTINA_FUERZA, "2026-12-22T09:00:00.000Z");
    expect(() => JSON.parse(texto)).not.toThrow();
    expect(texto).toContain('"nombre"');
    expect(texto).toContain('"ejercicios"');
    expect(texto).toContain('"series"');
    expect(texto).toContain('"repeticiones"');
    expect(texto.split("\n").length).toBeGreaterThan(10);
  });

  it("exporta HIIT con segundos y sin repeticiones", () => {
    const archivo = buildRoutineExport(RUTINA_HIIT, "2026-12-22T09:00:00.000Z");

    expect(archivo.rutina.tipo).toBe("hiit");
    const primero = archivo.rutina.ejercicios[0];
    expect(primero.segundos).toBe(20);
    expect(primero.repeticiones).toBeUndefined();
    expect(primero.descanso).toBe(10);
    expect(archivo.rutina.ejercicios[1].segundos).toBe(20);
  });
});

describe("ida y vuelta — exportar, importar y reexportar", () => {
  it("conserva título, orden, series, reps, descanso, imagen y categoría", () => {
    const texto = routineExportText(RUTINA_FUERZA, "2026-12-22T09:00:00.000Z");
    const parsed = parseRoutineJson(texto);

    expect(parsed.title).toBe("Pectoral Máximo");
    expect(parsed.type).toBe("strength");
    expect(parsed.counts).toEqual({ exercises: 2, sets: 7 });
    expect(parsed.exportedAt).toBe("2026-12-22T09:00:00.000Z");

    const rutina = routineFromImport(parsed, {
      id: "custom-importada",
      now: "2026-12-22T09:05:00.000Z",
    });

    expect(rutina.title).toBe("Pectoral Máximo");
    expect(rutina.day).toBe(18);
    expect(rutina.categoryTag).toBe("personalizado");
    expect(rutina.equipment).toBe("Personalizado");
    expect(rutina.difficulty).toBe("Intermedio");
    expect(rutina.id).toBe("custom-importada");
    expect(rutina.createdAt).toBe("2026-12-22T09:05:00.000Z");
    expect(rutina.exercises.map((e) => e.name)).toEqual([
      "Press de Banca Plano",
      "Aperturas con Mancuernas",
    ]);
    expect(rutina.exercises[0]).toMatchObject({
      id: "d1-1",
      sets: 4,
      reps: "10",
      restSeconds: 90,
      category: "chest",
      equipment: "both",
      image: "/images/exercises/press_banca/screen.webp",
    });
    expect(rutina.exercises[1]).toMatchObject({
      id: "d1-2",
      sets: 3,
      reps: "12",
      restSeconds: 60,
    });

    // Al reexportar, todo queda igual salvo la fecha de exportación.
    const reexport = buildRoutineExport(rutina, "2026-12-23T09:00:00.000Z");
    const original = buildRoutineExport(RUTINA_FUERZA, "2026-12-23T09:00:00.000Z");
    expect(reexport).toEqual(original);
  });

  it("un id nuevo tiene forma custom-… cuando no se indica", () => {
    const rutina = routineFromImport(parseRoutineJson(routineExportText(RUTINA_FUERZA)));
    expect(rutina.id).toMatch(/^custom-\d+-[a-z0-9]+$/);
  });

  it("HIIT conserva los segundos y no inventa repeticiones", () => {
    const rutina = importRoutineFromJson(routineExportText(RUTINA_HIIT), {
      id: "custom-hiit",
      now: "2026-12-22T09:05:00.000Z",
    });

    expect(rutina.type).toBe("hiit");
    expect(rutina.difficulty).toBe("Cardio HIIT");
    expect(rutina.exercises[0]).toMatchObject({
      name: "Burpees",
      sets: 4,
      reps: "20s",
      workSeconds: 20,
      restSeconds: 10,
      category: "hiit",
    });
    expect(buildRoutineExport(rutina, "2026-12-23T09:00:00.000Z")).toEqual(
      buildRoutineExport(RUTINA_HIIT, "2026-12-23T09:00:00.000Z"),
    );
  });
});

describe("routineFileName — nombre determinista del archivo", () => {
  it("quita acentos, espacios y ñ y pone la fecha", () => {
    expect(routineFileName("Pectoral Máximo", "2026-12-22T09:00:00.000Z")).toBe(
      "fortixam-rutina-pectoral-maximo-2026-12-22.json",
    );
    expect(routineFileName("Pierna & Glúteo — Día 2", "2026-01-05T23:59:00.000Z")).toBe(
      "fortixam-rutina-pierna-gluteo-dia-2-2026-01-05.json",
    );
    expect(routineFileName("Rutina Export E2E", "2026-12-22T09:00:00.000Z")).toBe(
      "fortixam-rutina-rutina-export-e2e-2026-12-22.json",
    );
  });

  it("sin título usable usa 'rutina'", () => {
    expect(routineFileName("", "2026-12-22T09:00:00.000Z")).toBe(
      "fortixam-rutina-rutina-2026-12-22.json",
    );
    expect(routineFileName("¡¡!!", "2026-12-22T09:00:00.000Z")).toBe(
      "fortixam-rutina-rutina-2026-12-22.json",
    );
  });
});

describe("parseRoutineJson — validación y mensajes para el usuario", () => {
  it("con texto que no es JSON avisa de ello", () => {
    esperarError("esto no es json", "invalid-json", "no es un JSON válido");
  });

  it("rechaza el archivo de otra app", () => {
    esperarError(
      JSON.stringify({ app: "OTRA", tipo: "rutina", rutina: { nombre: "X", ejercicios: [] } }),
      "not-fortixam",
      "no es una rutina de FORTIXAM",
    );
  });

  it("rechaza una copia de seguridad de FORTIXAM sin tipo rutina", () => {
    esperarError(
      JSON.stringify({ app: "FORTIXAM", version: "8.5.93", sessions: [], weights: [] }),
      "not-fortixam",
      "no es una rutina de FORTIXAM",
    );
  });

  it("rechaza un array suelto", () => {
    esperarError(JSON.stringify([1, 2, 3]), "not-fortixam", "no es una rutina de FORTIXAM");
  });

  it("exige nombre de rutina", () => {
    esperarError(
      JSON.stringify(archivoBase({ rutina: { nombre: "   ", ejercicios: [] } })),
      "invalid-routine",
      "no tiene nombre",
    );
  });

  it("exige al menos un ejercicio", () => {
    esperarError(
      JSON.stringify(archivoBase({ rutina: { nombre: "Sin nada", ejercicios: [] } })),
      "no-exercises",
      "no tiene ejercicios",
    );
    esperarError(
      JSON.stringify(archivoBase({ rutina: { nombre: "Sin lista", ejercicios: null } })),
      "no-exercises",
      "no tiene ejercicios",
    );
  });

  it("explica qué ejercicio no tiene nombre", () => {
    esperarError(
      JSON.stringify(
        archivoBase({
          rutina: {
            ejercicios: [{ series: 3, repeticiones: 10 }, { nombre: "Sentadilla" }],
          },
        }),
      ),
      "invalid-exercise",
      "El ejercicio 1 no tiene nombre.",
    );
  });

  it("explica cuando las series no son válidas", () => {
    esperarError(
      JSON.stringify(
        archivoBase({
          rutina: { ejercicios: [{ nombre: "Press", series: 0, repeticiones: 10 }] },
        }),
      ),
      "invalid-exercise",
      "«Press» no dice cuántas series tiene (1-20).",
    );
    esperarError(
      JSON.stringify(
        archivoBase({
          rutina: { ejercicios: [{ nombre: "Press", series: 21, repeticiones: 10 }] },
        }),
      ),
      "invalid-exercise",
      "no dice cuántas series tiene",
    );
  });

  it("explica cuando falta reps o segundos", () => {
    esperarError(
      JSON.stringify(
        archivoBase({ rutina: { ejercicios: [{ nombre: "Plancha", series: 3 }] } }),
      ),
      "invalid-exercise",
      "«Plancha» no dice cuántas repeticiones o segundos hacer.",
    );
    esperarError(
      JSON.stringify(
        archivoBase({
          rutina: { ejercicios: [{ nombre: "Plancha", series: 3, repeticiones: 0 }] },
        }),
      ),
      "invalid-exercise",
      "no dice cuántas repeticiones o segundos hacer",
    );
  });

  it("explica cuando el descanso no es válido", () => {
    esperarError(
      JSON.stringify(
        archivoBase({
          rutina: { ejercicios: [{ nombre: "Press", series: 3, repeticiones: 10, descanso: 601 }] },
        }),
      ),
      "invalid-exercise",
      "«Press» no dice cuánto descansar",
    );
    esperarError(
      JSON.stringify(
        archivoBase({
          rutina: {
            ejercicios: [{ nombre: "Press", series: 3, repeticiones: 10, descanso: "mucho" }],
          },
        }),
      ),
      "invalid-exercise",
      "no dice cuánto descansar",
    );
  });

  it("rechaza una rutina con demasiados ejercicios", () => {
    const ejercicios = Array.from({ length: 51 }, (_, i) => ({
      nombre: `Ejercicio ${i + 1}`,
      series: 3,
      repeticiones: 10,
      descanso: 60,
    }));
    esperarError(
      JSON.stringify(archivoBase({ rutina: { ejercicios } })),
      "invalid-routine",
      "demasiados ejercicios",
    );
  });
});

describe("metadatos y duración al importar", () => {
  it("ignora metadatos raros sin romper la importación", () => {
    const parsed = parseRoutineJson(
      JSON.stringify(
        archivoBase({
          rutina: {
            ejercicios: [
              {
                nombre: "Press",
                series: 3,
                repeticiones: 10,
                descanso: 60,
                musculo: "pierna",
                equipo: "kettlebell",
                dificultad: "Extremo",
                imagen: "javascript:alert(1)",
                descripcion: "x".repeat(700),
              },
            ],
          },
        }),
      ),
    );

    const ejercicio = parsed.exercises[0];
    expect(ejercicio.category).toBeUndefined();
    expect(ejercicio.equipment).toBe("bodyweight");
    expect(ejercicio.difficulty).toBe("Intermedio");
    expect(ejercicio.image).toBeUndefined();
    expect(ejercicio.description).toHaveLength(500);
    expect(ejercicio.id).toBe("imported-ex-1");
  });

  it("acepta imagen https y descanso por defecto de 60", () => {
    const parsed = parseRoutineJson(
      JSON.stringify(
        archivoBase({
          rutina: {
            ejercicios: [
              {
                nombre: "Sentadilla",
                series: 2,
                repeticiones: 12,
                imagen: "https://cdn.fortixam.com/sentadilla.webp",
              },
            ],
          },
        }),
      ),
    );

    expect(parsed.exercises[0].image).toBe("https://cdn.fortixam.com/sentadilla.webp");
    expect(parsed.exercises[0].restSeconds).toBe(60);
  });

  it("recalcula una duración inventada", () => {
    // 3 series → 3*45 + 2*60 = 255 s ≈ 4 min.
    const parsed = parseRoutineJson(
      JSON.stringify(archivoBase({ rutina: { duracion: "mucho rato" } })),
    );
    expect(parsed.duration).toBe("4 min");
  });

  it("conserva una duración válida", () => {
    const parsed = parseRoutineJson(
      JSON.stringify(archivoBase({ rutina: { duracion: "24 min" } })),
    );
    expect(parsed.duration).toBe("24 min");
  });
});
