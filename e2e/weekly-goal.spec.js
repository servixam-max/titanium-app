const { test, expect } = require('@playwright/test');
const { seedSession } = require('./helpers/session');
const { auditarContraste } = require('./helpers/contraste-pixel');

// FORTIXAM — objetivo semanal (F13.5).
//
// Recorrido real de usuario: se restaura una copia con un entreno escaso esta
// semana y cuatro semanas anteriores completas (Ajustes → Restaurar, el mismo
// camino que existe en la app). Estadísticas debe enseñar el volumen de la
// semana en curso frente a la media de las cuatro anteriores, con el reparto
// por grupo y el aviso del tramo final.
//
// Las fechas se construyen relativas a HOY: la semana en curso empieza el lunes
// y las cuatro de referencia son las anteriores, así que el test corre
// cualquier día del calendario. El aviso solo aparece el sábado (tramo final) y
// calla el domingo (descanso obligatorio del plan sembrado), exactamente como
// en la app.

const E2E_USER_ID = 'e2e-user-id';

/** Lunes de la semana en curso a las 00:00 (hora local). */
function lunesDeEstaSemana() {
  const now = new Date();
  const iso = now.getDay() === 0 ? 7 : now.getDay();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - (iso - 1));
}

/** Fecha local a las 18:00 del día indicado, como ISO. */
function isoLocal(date) {
  return new Date(
    date.getFullYear(),
    date.getMonth(),
    date.getDate(),
    18,
    0,
    0,
    0,
  ).toISOString();
}

function makeSession({ id, endTime, weight, reps }) {
  const start = new Date(new Date(endTime).getTime() - 60 * 60 * 1000).toISOString();
  return {
    id,
    clientId: 'e2e',
    ownerUserId: E2E_USER_ID,
    createdAt: start,
    modifiedAt: endTime,
    version: 1,
    routineId: 1,
    routineName: 'Día 1: Empuje',
    mode: 'individual',
    startTime: start,
    endTime,
    completed: true,
    exercises: [
      {
        id: `${id}-log`,
        clientId: 'e2e',
        ownerUserId: E2E_USER_ID,
        createdAt: start,
        modifiedAt: endTime,
        version: 1,
        exerciseId: 'e2e-bench',
        exerciseName: 'Press de Banca Plano',
        order: 0,
        sets: [
          {
            id: `${id}-set`,
            clientId: 'e2e',
            ownerUserId: E2E_USER_ID,
            createdAt: start,
            modifiedAt: endTime,
            version: 1,
            setNumber: 1,
            weight,
            reps,
            completed: true,
            timestamp: endTime,
          },
        ],
      },
    ],
  };
}

/** Copia con la semana en curso escasa (10×10) y 4 semanas de 100×10. */
function backupSemanal() {
  const monday = lunesDeEstaSemana();
  const hoy = new Date();
  const sessions = [
    makeSession({
      id: 'wg-hoy',
      // Hoy a mediodía: cuenta en la semana en curso sea cual sea el día.
      endTime: new Date(
        hoy.getFullYear(),
        hoy.getMonth(),
        hoy.getDate(),
        12,
        0,
        0,
      ).toISOString(),
      weight: 10,
      reps: 10,
    }),
  ];

  for (let week = 1; week <= 4; week += 1) {
    const day = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() - 7 * week);
    sessions.push(
      makeSession({
        id: `wg-semana-${week}`,
        endTime: isoLocal(day),
        weight: 100,
        reps: 10,
      }),
    );
  }

  return {
    app: 'FORTIXAM',
    version: '8.5.72',
    exportedAt: monday.toISOString(),
    user: {
      id: E2E_USER_ID,
      username: 'E2E',
      email: 'e2e@fortixam.local',
    },
    sessions,
    weights: [],
    lastExerciseWeights: {},
  };
}

async function restaurarCopia(page, backup) {
  await page.goto('/');
  await page.waitForLoadState('networkidle');

  const boton = page.locator('button[aria-label*="Ajustes"]').first();
  await boton.waitFor({ timeout: 10_000 });
  await boton.click();
  await expect(page.getByText('Copias de Seguridad Locales')).toBeVisible({
    timeout: 8_000,
  });

  await page.locator('input[type="file"]').setInputFiles({
    name: 'fortixam-backup-semanal.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(backup)),
  });
  await expect(page.getByText(/¡Datos restaurados!/)).toBeVisible({
    timeout: 10_000,
  });
}

/** Plan semanal con descanso obligatorio el domingo y opcional el sábado. */
async function sembrarPlan(page) {
  await page.addInitScript(() => {
    localStorage.setItem('fortixam_plan_semanal', 'push-pull-4');
  });
}

test.describe('Objetivo semanal (F13.5)', () => {
  test('Estadísticas compara la semana con la media de las cuatro anteriores', async ({
    page,
  }) => {
    const dia = new Date().getDay(); // 0 = domingo, 6 = sábado

    await seedSession(page);
    await sembrarPlan(page);
    await restaurarCopia(page, backupSemanal());

    await page.goto('/stats');
    await page.waitForLoadState('networkidle');

    const card = page.getByTestId('weekly-goal');
    await expect(card).toBeVisible({ timeout: 10_000 });
    await expect(card).toHaveAttribute('data-state', 'ready');

    // 10×10 → 100 kg de pecho + 45 + 45 de sinergias = 190 kg esta semana.
    await expect(card.getByText('190', { exact: true })).toBeVisible();
    await expect(card.getByText('10 %', { exact: true })).toBeVisible();
    await expect(
      card.getByText('Media de las 4 semanas anteriores: 1.900 kg'),
    ).toBeVisible();

    // Pecho: 100 kg esta semana frente a los 1.000 kg de media, con dos barras.
    const pecho = card.locator('[data-group="chest"]');
    await expect(pecho).toBeVisible();
    await expect(pecho.getByText('Pecho')).toBeVisible();
    await expect(
      pecho.getByText(/100 kg · media 1\.000 kg/),
    ).toBeVisible();
    await expect(pecho.locator('span[style]')).toHaveCount(2);

    // Los tres grupos con actividad: pecho, hombros y brazos.
    await expect(card.locator('[data-group]')).toHaveCount(3);
    await expect(card.locator('[data-group="shoulders"]')).toBeVisible();
    await expect(card.locator('[data-group="arms"]')).toBeVisible();

    // El aviso solo el sábado; el domingo es descanso obligatorio y calla.
    if (dia === 6) {
      await expect(card.getByTestId('weekly-goal-warning')).toBeVisible();
      await expect(card.getByText(/Semana corta/)).toBeVisible();
    } else {
      await expect(card.getByTestId('weekly-goal-warning')).toHaveCount(0);
    }
    if (dia === 0) {
      await expect(card.getByTestId('weekly-goal-rest')).toBeVisible();
    }

    // A 375 px la tarjeta no debe abrir scroll horizontal.
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(300);
    const desborda = await card.evaluate((el) => el.scrollWidth > el.clientWidth + 2);
    expect(desborda).toBe(false);
  });

  test('sin semanas anteriores lo dice y no finge una media', async ({ page }) => {
    const backup = backupSemanal();
    backup.sessions = backup.sessions.filter((s) => s.id === 'wg-hoy');
    backup.sessions[0].endTime = new Date().toISOString();

    await seedSession(page);
    await restaurarCopia(page, backup);

    await page.goto('/stats');
    await page.waitForLoadState('networkidle');

    const card = page.getByTestId('weekly-goal');
    await expect(card).toBeVisible({ timeout: 10_000 });
    await expect(card).toHaveAttribute('data-state', 'no-history');
    await expect(
      card.getByText('Aún no hay semanas anteriores con las que comparar.'),
    ).toBeVisible();
    await expect(card.locator('[data-group]')).toHaveCount(0);
  });

  test('sin entrenos esta semana lo dice en claro', async ({ page }) => {
    await seedSession(page);
    await page.goto('/stats');
    await page.waitForLoadState('networkidle');

    const card = page.getByTestId('weekly-goal');
    await expect(card).toBeVisible({ timeout: 10_000 });
    await expect(card).toHaveAttribute('data-state', 'no-data');
    await expect(
      card.getByText('Aún no hay entrenamientos esta semana.'),
    ).toBeVisible();
  });

  for (const tema of ['light', 'dark']) {
    test(`el objetivo semanal pasa la auditoría de contraste (${tema})`, async ({
      page,
    }) => {
      await page.route(
        /https:\/\/(api\.github\.com|raw\.githubusercontent\.com)\/.*/,
        (route) => route.abort(),
      );

      await seedSession(page, { theme: tema });
      await sembrarPlan(page);
      await restaurarCopia(page, backupSemanal());

      await page.goto('/stats');
      await page.waitForLoadState('networkidle');
      await expect(page.locator('html')).toHaveClass(new RegExp(tema));

      const card = page.getByTestId('weekly-goal');
      await expect(card).toHaveAttribute('data-state', 'ready', {
        timeout: 10_000,
      });

      const { infracciones, medidos, degradados } = await auditarContraste(
        page,
        '[data-testid="weekly-goal"]',
      );
      expect(
        infracciones,
        `contraste insuficiente en el objetivo semanal (${tema}):\n  ${infracciones.join('\n  ')}`,
      ).toEqual([]);
      expect(medidos).toBe(degradados);
    });
  }
});
