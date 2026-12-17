const { test, expect } = require("@playwright/test");
const { seedSession, E2E_USER } = require("./helpers/session");

// F14.2: aviso de estancamiento en la ficha del ejercicio. Se siembran en la
// base local tres sesiones seguidas con la misma marca (40 kg × 10 × 3 series)
// del Press de Banca Plano y se abre su ficha desde Ejercicios.
function makeSession(id, daysAgo, series) {
  const date = new Date(Date.now() - daysAgo * 24 * 3600 * 1000).toISOString();
  const sets = Array.from({ length: series }, (_, i) => ({
    id: `${id}-set-${i + 1}`,
    clientId: "e2e",
    ownerUserId: E2E_USER.id,
    createdAt: date,
    modifiedAt: date,
    version: 1,
    deleted: false,
    setNumber: i + 1,
    weight: 40,
    reps: 10,
    completed: true,
    timestamp: date,
  }));
  return {
    id,
    clientId: "e2e",
    ownerUserId: E2E_USER.id,
    createdAt: date,
    modifiedAt: date,
    version: 1,
    deleted: false,
    routineId: 1,
    routineName: "Día 1: Empuje",
    mode: "guided",
    startTime: date,
    endTime: date,
    completed: true,
    exercises: [
      {
        id: `${id}-log`,
        clientId: "e2e",
        ownerUserId: E2E_USER.id,
        createdAt: date,
        modifiedAt: date,
        version: 1,
        deleted: false,
        exerciseId: "d1-1",
        exerciseName: "Press de Banca Plano",
        order: 0,
        sets,
      },
    ],
  };
}

async function seedSessions(page, list) {
  await page.evaluate(async (sessions) => {
    await new Promise((resolve, reject) => {
      const req = indexedDB.open("fortixam-db-v8");
      req.onerror = () => reject(req.error);
      req.onsuccess = () => {
        const db = req.result;
        const tx = db.transaction("sessions", "readwrite");
        const store = tx.objectStore("sessions");
        sessions.forEach((s) => store.put(s));
        tx.oncomplete = () => {
          db.close();
          resolve(true);
        };
        tx.onerror = () => reject(tx.error);
      };
    });
  }, list);
}

async function openPressDetail(page) {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.getByRole("tab", { name: "Ejercicios" }).click();
  await page.getByRole("heading", { name: "Press de Banca Plano" }).click();
  // La ficha termina de abrir cuando se ve la sección de técnica.
  await expect(page.getByText("Técnica y Ejecución")).toBeVisible();
}

test.describe("Aviso de estancamiento en la ficha del ejercicio", () => {
  test.beforeEach(async ({ page }) => {
    await seedSession(page);
  });

  test("tres sesiones idénticas muestran aviso, marca y sugerencia", async ({ page }) => {
    await openPressDetailForSeeding(page);
    await seedSessions(page, [
      makeSession("stag-1", 2, 3),
      makeSession("stag-2", 5, 3),
      makeSession("stag-3", 8, 3),
    ]);

    await openPressDetail(page);

    const aviso = page.getByTestId("exercise-stagnation");
    await expect(aviso).toBeVisible();
    await expect(aviso).toContainText("3 sesiones seguidas con la misma marca");
    await expect(aviso).toContainText("40 kg × 10 reps · 3 series");
    await expect(aviso).toContainText("Baja el peso y sube repeticiones");
  });

  test("añadir una serie en la última sesión quita el aviso", async ({ page }) => {
    await openPressDetailForSeeding(page);
    await seedSessions(page, [
      makeSession("stag-add", 2, 4),
      makeSession("stag-2", 5, 3),
      makeSession("stag-3", 8, 3),
    ]);

    await openPressDetail(page);

    await expect(page.getByTestId("exercise-stagnation")).toHaveCount(0);
  });

  test("con dos registros no avisa", async ({ page }) => {
    await openPressDetailForSeeding(page);
    await seedSessions(page, [makeSession("stag-1", 2, 3), makeSession("stag-2", 5, 3)]);

    await openPressDetail(page);

    await expect(page.getByTestId("exercise-stagnation")).toHaveCount(0);
  });
});

/** Abre la app una vez para que exista la base local donde se siembran las sesiones. */
async function openPressDetailForSeeding(page) {
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(300);
}
