const { test, expect } = require('@playwright/test');
const { seedSession } = require('./helpers/session');

// FORTIXAM — exportar e importar una rutina propia (F14.6).
//
// Recorrido real: se crea una rutina en el constructor, se guarda, se exporta
// a un JSON (descarga real del navegador), se borra, se vuelve a importar el
// mismo archivo y se comprueba que queda igual que antes. También se cubre
// HIIT (segundos en vez de repeticiones) y que un JSON roto o de otra app no
// rompe la pantalla ni crea rutinas fantasma.

const CREADOR = 'input[placeholder*="Tabata Quemagrasa"]';

async function abrirConstructor(page) {
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  await page.waitForTimeout(600);

  const tabCrear = page.locator('[role="tab"]:has-text("Crear")').first();
  await expect(tabCrear).toBeVisible({ timeout: 8000 });
  await tabCrear.click({ force: true });

  await expect(page.locator(CREADOR).first()).toBeVisible({ timeout: 8000 });
}

async function anadirEjercicios(page, cantidad) {
  for (let i = 0; i < cantidad; i++) {
    const boton = page.getByRole('button', { name: 'Añadir', exact: true }).first();
    await expect(boton).toBeVisible({ timeout: 8000 });
    await boton.click({ force: true });
  }
}

async function abrirMisRutinas(page) {
  await page.getByRole('button', { name: /Mis Rutinas \(/ }).click();
  await expect(page.getByText('Tus Rutinas Guardadas', { exact: false })).toBeVisible({
    timeout: 8000,
  });
}

async function descargarExportacion(page, nombreRutina) {
  const [descarga] = await Promise.all([
    page.waitForEvent('download', { timeout: 15_000 }),
    page
      .getByRole('button', { name: `Exportar rutina ${nombreRutina}`, exact: true })
      .click(),
  ]);
  const stream = await descarga.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return { descarga, buffer: Buffer.concat(chunks) };
}

/** JSON con la fecha de exportación fuera, para comparar ida y vuelta. */
function sinExportada(json) {
  const { exportada, ...resto } = json;
  return resto;
}

async function importarArchivo(page, nombre, contenido) {
  await page.getByTestId('routine-import-input').setInputFiles({
    name: nombre,
    mimeType: 'application/json',
    buffer: Buffer.from(contenido),
  });
}

async function alturaDe(page, locator) {
  return locator.evaluate((el) => el.getBoundingClientRect().height);
}

test.describe('Rutinas · exportar e importar (F14.6)', () => {
  test.beforeEach(async ({ page }) => {
    await seedSession(page);
  });

  test('ida y vuelta de una rutina de fuerza: exportar, borrar y reimportar', async ({ page }) => {
    await abrirConstructor(page);

    await page.locator(CREADOR).first().fill('Rutina Export E2E');
    await anadirEjercicios(page, 2);

    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByText('¡Rutina guardada en Mis Rutinas!')).toBeVisible({
      timeout: 8000,
    });

    // Los botones nuevos se pueden tocar (44 px de alto como mínimo).
    const botonImportar = page.getByRole('button', { name: 'Importar rutina', exact: true });
    const botonMisRutinas = page.getByRole('button', { name: /Mis Rutinas \(/ });
    expect(await alturaDe(page, botonImportar)).toBeGreaterThanOrEqual(44);
    expect(await alturaDe(page, botonMisRutinas)).toBeGreaterThanOrEqual(44);

    await abrirMisRutinas(page);

    const botonExportar = page.getByRole('button', {
      name: 'Exportar rutina Rutina Export E2E',
      exact: true,
    });
    await expect(botonExportar).toBeVisible({ timeout: 8000 });
    expect(await alturaDe(page, botonExportar)).toBeGreaterThanOrEqual(44);

    const { descarga, buffer } = await descargarExportacion(page, 'Rutina Export E2E');

    expect(descarga.suggestedFilename()).toMatch(
      /^fortixam-rutina-rutina-export-e2e-\d{4}-\d{2}-\d{2}\.json$/,
    );

    const primero = JSON.parse(buffer.toString('utf8'));
    expect(primero.app).toBe('FORTIXAM');
    expect(primero.tipo).toBe('rutina');
    expect(primero.rutina.nombre).toBe('Rutina Export E2E');
    expect(primero.rutina.ejercicios).toHaveLength(2);
    for (const ejercicio of primero.rutina.ejercicios) {
      expect(typeof ejercicio.nombre).toBe('string');
      expect(typeof ejercicio.series).toBe('number');
      expect(typeof ejercicio.repeticiones).toBe('number');
      expect(typeof ejercicio.descanso).toBe('number');
    }

    // Borrar: se acepta el confirm y la lista queda vacía.
    page.once('dialog', (dialog) => dialog.accept());
    await page
      .getByRole('button', { name: 'Eliminar rutina Rutina Export E2E', exact: true })
      .click();
    await expect(
      page.getByText('Aún no tienes rutinas guardadas. Puedes importar una desde un archivo JSON.'),
    ).toBeVisible({ timeout: 8000 });
    await expect(page.getByRole('button', { name: /Mis Rutinas \(0\)/ })).toBeVisible();

    // Importar el mismo archivo descargado (buffer) y ver que reaparece.
    await importarArchivo(page, 'fortixam-rutina-rutina-export-e2e.json', buffer);
    await expect(page.getByTestId('routine-feedback')).toContainText(
      'Rutina «Rutina Export E2E» importada: ya está en Mis Rutinas.',
      { timeout: 10000 },
    );
    await expect(
      page.getByRole('button', { name: 'Exportar rutina Rutina Export E2E', exact: true }),
    ).toBeVisible({ timeout: 8000 });

    // Reexportar debe dar el mismo contenido (sin contar la fecha de exportación).
    const segunda = await descargarExportacion(page, 'Rutina Export E2E');
    const reexportado = JSON.parse(segunda.buffer.toString('utf8'));
    expect(sinExportada(reexportado)).toEqual(sinExportada(primero));

    // «Cargar» devuelve la rutina al constructor con su nombre y sus ejercicios.
    await page.getByRole('button', { name: 'Cargar', exact: true }).click();
    await expect(page.locator(CREADOR).first()).toHaveValue('Rutina Export E2E');
    await expect(page.getByText('2 Ejercicios', { exact: true })).toBeVisible({
      timeout: 8000,
    });
  });

  test('una rutina HIIT se exporta con segundos y sin repeticiones', async ({ page }) => {
    await abrirConstructor(page);

    await page.getByRole('button', { name: 'Tabata 20/10 (Cardio)', exact: true }).click();
    await expect(page.locator(CREADOR).first()).toHaveValue(
      'Circuito Tabata Express (20s/10s)',
    );

    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    await expect(page.getByText('¡Rutina guardada en Mis Rutinas!')).toBeVisible({
      timeout: 8000,
    });

    await abrirMisRutinas(page);
    const { buffer } = await descargarExportacion(page, 'Circuito Tabata Express (20s/10s)');

    const archivo = JSON.parse(buffer.toString('utf8'));
    expect(archivo.rutina.tipo).toBe('hiit');
    const primero = archivo.rutina.ejercicios[0];
    expect(primero.segundos).toBe(20);
    expect(primero.descanso).toBe(10);
    expect(primero.repeticiones).toBeUndefined();
  });

  test('un archivo roto o de otra app no rompe la importación', async ({ page }) => {
    await abrirConstructor(page);

    const casos = [
      {
        nombre: 'roto.json',
        contenido: '{ esto no es json',
        aviso: 'no es un JSON válido',
      },
      {
        nombre: 'otra-app.json',
        contenido: JSON.stringify({ app: 'OTRA', tipo: 'rutina', rutina: { nombre: 'X', ejercicios: [] } }),
        aviso: 'no es una rutina de FORTIXAM',
      },
      {
        nombre: 'copia-fortixam.json',
        contenido: JSON.stringify({ app: 'FORTIXAM', version: '8.5.93', sessions: [], weights: [] }),
        aviso: 'no es una rutina de FORTIXAM',
      },
      {
        nombre: 'vacia.json',
        contenido: JSON.stringify({
          app: 'FORTIXAM',
          tipo: 'rutina',
          rutina: { nombre: 'Vacía', ejercicios: [] },
        }),
        aviso: 'no tiene ejercicios',
      },
    ];

    for (const caso of casos) {
      await importarArchivo(page, caso.nombre, caso.contenido);
      await expect(page.getByTestId('routine-feedback')).toContainText(caso.aviso, {
        timeout: 10000,
      });
      // La pantalla sigue viva y no se ha colado ninguna rutina.
      await expect(page.locator(CREADOR).first()).toBeVisible();
      await expect(page.getByRole('button', { name: /Mis Rutinas \(0\)/ })).toBeVisible();
    }

    await abrirMisRutinas(page);
    await expect(page.getByTestId('routine-export')).toHaveCount(0);
    await expect(
      page.getByText('Aún no tienes rutinas guardadas. Puedes importar una desde un archivo JSON.'),
    ).toBeVisible();
  });
});
