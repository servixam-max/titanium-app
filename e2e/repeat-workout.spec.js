const { test, expect } = require("@playwright/test");

// F14.1: «Repetir» en la ficha de una sesión pasada. Se siembran dos sesiones
// en la base local: una de fábrica y otra de una rutina propia ya borrada.
function makeSession(overrides = {}) {
  const now = new Date().toISOString();
  return {
    id: "repeat-" + Math.random().toString(36).slice(2, 8),
    clientId: "e2e",
    ownerUserId: "xam-seed-id",
    createdAt: now,
    modifiedAt: now,
    version: 1,
    deleted: false,
    routineId: 1,
    routineName: "Día 1: Empuje",
    mode: "guided",
    startTime: new Date(Date.now() - 26 * 3600 * 1000).toISOString(),
    endTime: new Date(Date.now() - 25.5 * 3600 * 1000).toISOString(),
    completed: true,
    exercises: [
      {
        id: "repeat-log-1",
        clientId: "e2e",
        ownerUserId: "xam-seed-id",
        createdAt: now,
        modifiedAt: now,
        version: 1,
        deleted: false,
        exerciseId: "d1-1",
        exerciseName: "Press de Banca Plano",
        order: 0,
        sets: [
          {
            id: "repeat-set-1",
            clientId: "e2e",
            ownerUserId: "xam-seed-id",
            createdAt: now,
            modifiedAt: now,
            version: 1,
            deleted: false,
            setNumber: 1,
            reps: 10,
            weight: 42,
            completed: true,
            timestamp: now,
          },
        ],
      },
    ],
    ...overrides,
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

test.describe("Repetir un entreno del historial", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      try {
        const raw = localStorage.getItem("titanium-storage");
        const j = raw ? JSON.parse(raw) : { state: {}, version: 0 };
        j.state = j.state || {};
        j.state.onboardingComplete = true;
        localStorage.setItem("titanium-storage", JSON.stringify(j));
      } catch {}
    });
    await page.goto("/history");
    await page.waitForLoadState("networkidle");
    const offline = page.getByRole("button", { name: /Modo Offline/i });
    if (await offline.count()) {
      await offline.first().click();
      await page.waitForTimeout(900);
    }
    await seedSessions(page, [
      makeSession(),
      makeSession({ routineId: 18, routineName: "Rutina borrada", mode: "individual" }),
    ]);
    await page.reload();
    await page.waitForLoadState("networkidle");
  });

  test("abre la misma rutina con los pesos de aquel día y sin repetir el nombre", async ({
    page,
  }) => {
    const card = page.locator('[data-testid="history-session"]').filter({ hasText: "Día 1: Empuje" });
    await expect(card).toHaveCount(1);
    await expect(card).not.toContainText("Día 1 • Día 1");
    await card.locator("div.cursor-pointer").click();
    await card.getByRole("button", { name: /Repetir entrenamiento/ }).click();

    await expect(page).toHaveURL(/\/workout\/guided$/);
    await expect(page.getByText("Press de Banca Plano").first()).toBeVisible();
    await expect(page.locator('input[aria-label="Peso (kg)"]:visible').first()).toHaveValue("42");
  });

  test("una rutina borrada avisa en claro y no sale del historial", async ({ page }) => {
    const card = page.locator('[data-testid="history-session"]').filter({ hasText: "Rutina borrada" });
    await card.locator("div.cursor-pointer").click();
    await card.getByRole("button", { name: /Repetir entrenamiento/ }).click();

    await expect(card.getByRole("alert")).toContainText("ya no está disponible");
    await expect(page).toHaveURL(/\/history$/);
  });
});
