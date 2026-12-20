// Helpers de las capturas de referencia (F14.4).
//
// Las cuatro pantallas clave se fotografían a 390 × 844 (móvil de referencia)
// en claro y oscuro. Para que la comparativa de CI sea reproducible entre días
// y entre sistemas, la prueba fija el reloj a una fecha conocida, siembra una
// sesión con datos fijos y corta las consultas a GitHub (que abrirían el aviso
// de actualización encima de la pantalla).

const fs = require("node:fs");
const path = require("node:path");
const { expect } = require("@playwright/test");
const { seedSession } = require("../../e2e/helpers/session");
const { seedWorkout } = require("../../e2e/helpers/workout-session");
const { restoreBackup } = require("../../e2e/helpers/backup");

const RAIZ = path.resolve(__dirname, "..");
/** Carpeta de referencias: las genera esta misma prueba con ACTUALIZAR_REFERENCIAS=1. */
const REFERENCIAS = path.join(RAIZ, "referencias");
/** Capturas actuales y diferencias de una comparativa fallida (artefacto de CI). */
const SALIDA = path.resolve(RAIZ, "..", "test-results", "visual");

/** Domingo 20 de diciembre de 2026, 9:00 en Madrid: fecha estable para las capturas. */
const FECHA_FIJA = new Date("2026-12-20T09:00:00+01:00");

const E2E_USER_ID = "e2e-user-id";

function sesion({ id, routineId, routineName, mode, endTime, exercise }) {
  const startTime = new Date(new Date(endTime).getTime() - 45 * 60 * 1000).toISOString();
  return {
    id,
    clientId: "e2e",
    ownerUserId: E2E_USER_ID,
    createdAt: startTime,
    modifiedAt: endTime,
    version: 1,
    routineId,
    routineName,
    mode,
    startTime,
    endTime,
    completed: true,
    exercises: [
      {
        id: `${id}-log`,
        clientId: "e2e",
        ownerUserId: E2E_USER_ID,
        createdAt: startTime,
        modifiedAt: endTime,
        version: 1,
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        order: 0,
        sets: [1, 2, 3].map((n) => ({
          id: `${id}-set-${n}`,
          clientId: "e2e",
          ownerUserId: E2E_USER_ID,
          createdAt: startTime,
          modifiedAt: endTime,
          version: 1,
          setNumber: n,
          weight: exercise.weight,
          reps: 10,
          completed: true,
          timestamp: endTime,
        })),
      },
    ],
  };
}

/**
 * Copia de seguridad con datos fijos para Estadísticas y Peso. Las fechas son
 * absolutas (relativas al 20-dic-2026, la fecha congelada) para que las cifras,
 * la gráfica y la tendencia no cambien con el día en que se ejecute la prueba.
 */
function backupVisual() {
  const weights = [
    ["2026-11-24", 80.1],
    ["2026-11-27", 79.8],
    ["2026-11-30", 79.2],
    ["2026-12-03", 79.0],
    ["2026-12-06", 78.4],
    ["2026-12-09", 77.9],
    ["2026-12-12", 77.5],
    ["2026-12-15", 77.1],
    ["2026-12-18", 76.4],
    ["2026-12-20", 76.0],
  ].map(([date, weight], i) => ({
    id: `vis-wt-${i}`,
    clientId: "e2e",
    ownerUserId: E2E_USER_ID,
    createdAt: `${date}T07:00:00.000Z`,
    modifiedAt: `${date}T07:00:00.000Z`,
    version: 1,
    weight,
    date,
  }));

  return {
    app: "FORTIXAM",
    version: "8.5.90",
    exportedAt: "2026-12-20T08:00:00.000Z",
    user: { id: E2E_USER_ID, username: "E2E", email: "e2e@fortixam.local" },
    sessions: [
      sesion({ id: "vis-s1", routineId: 1, routineName: "Día 1: Empuje", mode: "guided", endTime: "2026-12-15T18:30:00.000Z", exercise: { id: "d1-1", name: "Press de Banca Plano", weight: 60 } }),
      sesion({ id: "vis-s2", routineId: 2, routineName: "Día 2", mode: "guided", endTime: "2026-12-16T18:30:00.000Z", exercise: { id: "d2-3", name: "Sentadilla Goblet", weight: 30 } }),
      sesion({ id: "vis-s3", routineId: 1, routineName: "Día 1: Empuje", mode: "individual", endTime: "2026-12-18T18:30:00.000Z", exercise: { id: "d1-1", name: "Press de Banca Plano", weight: 62.5 } }),
      sesion({ id: "vis-s4", routineId: 3, routineName: "Día 3", mode: "guided", endTime: "2026-12-19T18:30:00.000Z", exercise: { id: "d3-1", name: "Peso Muerto", weight: 80 } }),
      sesion({ id: "vis-s5", routineId: 2, routineName: "Día 2", mode: "individual", endTime: "2026-12-10T18:30:00.000Z", exercise: { id: "d2-3", name: "Sentadilla Goblet", weight: 28 } }),
    ],
    weights,
    lastExerciseWeights: {},
  };
}

/** Prepara la página: reloj fijo, sesión iniciada y sin consultas a GitHub. */
async function prepararPagina(page, tema) {
  await page.route(/https:\/\/(api\.github\.com|raw\.githubusercontent\.com)\/.*/, (route) => route.abort());
  await page.clock.setFixedTime(FECHA_FIJA);
  await seedSession(page, { theme: tema });
}

/** Abre una pantalla y espera a que esté asentada (texto, fuentes, imágenes y aurora). */
async function abrirPantalla(page, pantalla, tema) {
  await prepararPagina(page, tema);

  if (pantalla.datos) {
    await restoreBackup(page, backupVisual());
    await page.addInitScript(() => {
      localStorage.setItem("fortixam_weight_goals_v1", JSON.stringify({ "e2e-user-id": 75 }));
    });
  }
  if (pantalla.workout) await seedWorkout(page, { mode: pantalla.workout });

  await page.goto(pantalla.url, { waitUntil: "networkidle" });
  await expect(page.getByText(pantalla.espera, { exact: false }).first()).toBeVisible({ timeout: 15_000 });

  // Fuentes propias servidas con la app, imágenes visibles y el fotograma
  // congelado del fondo Aurora (con movimiento reducido se pinta una vez).
  await page.evaluate(() => document.fonts.ready);
  await page
    .waitForFunction(() => [...document.images].every((img) => img.complete), null, { timeout: 5_000 })
    .catch(() => {});
  await page.waitForTimeout(800);
}

/**
 * Compara la captura actual con la referencia. Con ACTUALIZAR_REFERENCIAS=1
 * la escritura de la referencia la hace la propia prueba (nunca a mano).
 */
async function capturar(page, testInfo, nombre) {
  const { compararImagenes, guardarDiferencia, formatearResultado } = await import("../../scripts/lib/visual-diff.mjs");
  const rutaRef = path.join(REFERENCIAS, `${nombre}.png`);
  fs.mkdirSync(REFERENCIAS, { recursive: true });

  if (process.env.ACTUALIZAR_REFERENCIAS === "1") {
    await page.screenshot({ path: rutaRef, animations: "disabled", caret: "hide" });
    await testInfo.attach(`referencia-${nombre}`, { path: rutaRef, contentType: "image/png" });
    console.log(`Referencia generada: ${path.relative(process.cwd(), rutaRef)}`);
    return;
  }

  if (!fs.existsSync(rutaRef)) {
    throw new Error(
      `Falta la referencia ${path.relative(process.cwd(), rutaRef)}. ` +
        "Genérala con el test: npm run test:visual:update",
    );
  }

  fs.mkdirSync(SALIDA, { recursive: true });
  const rutaActual = path.join(SALIDA, `${nombre}.actual.png`);
  await page.screenshot({ path: rutaActual, animations: "disabled", caret: "hide" });

  const resultado = await compararImagenes(rutaRef, rutaActual);
  if (!resultado.ok) {
    const rutaDiff = path.join(SALIDA, `${nombre}.diff.png`);
    await guardarDiferencia(resultado, rutaDiff).catch(() => {});
    await testInfo.attach(`actual-${nombre}`, { path: rutaActual, contentType: "image/png" });
    if (fs.existsSync(rutaDiff)) {
      await testInfo.attach(`diferencia-${nombre}`, { path: rutaDiff, contentType: "image/png" });
    }
  }

  expect(
    resultado.ok,
    `la pantalla «${nombre}» se ha separado de su referencia: ${formatearResultado(resultado)} ` +
      `(máximo ${(resultado.maxProporcion * 100).toFixed(1).replace(".", ",")} %). ` +
      "Si el cambio de diseño es intencionado, actualiza las referencias con el test: npm run test:visual:update",
  ).toBe(true);
}

module.exports = { REFERENCIAS, SALIDA, FECHA_FIJA, backupVisual, prepararPagina, abrirPantalla, capturar };
