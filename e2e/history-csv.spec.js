const { test, expect } = require('@playwright/test');
const { seedSession } = require('./helpers/session');
const { restoreBackup } = require('./helpers/backup');

// FORTIXAM — el historial en CSV (F13.3).
//
// Recorrido real: se restaura una copia con dos entrenos (pecho con dos series
// y piernas con una), se entra al Historial y se pulsa «Exportar a CSV». El
// navegador descarga el archivo y aquí se comprueba, byte a byte, lo que hace
// que Excel/Numbers lo abran bien:
//   - BOM UTF-8 al principio (sin él, Excel rompe los acentos),
//   - separador `;` y coma decimal española,
//   - una fila por serie, con las mismas filas que el filtro deja ver.
// También se filtra por Pecho y se verifica que el CSV solo lleva ese grupo.

function isoDaysAgo(days) {
  const date = new Date();
  date.setDate(date.getDate() - days);
  date.setHours(18, 0, 0, 0);
  return date.toISOString();
}

function makeSession({ id, routineId, routineName, mode, daysAgo, exercise, sets }) {
  const endTime = isoDaysAgo(daysAgo);
  const startTime = new Date(new Date(endTime).getTime() - 45 * 60 * 1000).toISOString();
  return {
    id,
    clientId: 'e2e',
    ownerUserId: 'e2e-user-id',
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
        clientId: 'e2e',
        ownerUserId: 'e2e-user-id',
        createdAt: startTime,
        modifiedAt: endTime,
        version: 1,
        exerciseId: exercise.id,
        exerciseName: exercise.name,
        order: 0,
        sets: sets.map((s, index) => ({
          id: `${id}-set-${index + 1}`,
          clientId: 'e2e',
          ownerUserId: 'e2e-user-id',
          createdAt: startTime,
          modifiedAt: endTime,
          version: 1,
          setNumber: index + 1,
          timestamp: endTime,
          completed: true,
          ...s,
        })),
      },
    ],
  };
}

const BACKUP = {
  app: 'FORTIXAM',
  version: '8.5.70',
  exportedAt: new Date().toISOString(),
  user: { id: 'e2e-user-id', username: 'E2E', email: 'e2e@fortixam.local' },
  sessions: [
    makeSession({
      id: 'csv-pecho',
      routineId: 1,
      routineName: 'Día 1: Empuje',
      mode: 'individual',
      daysAgo: 2,
      exercise: { id: 'd1-1', name: 'Press de Banca Plano' },
      sets: [
        { weight: 60, reps: 10, rpe: 8 },
        { weight: 62.5, reps: 8 },
      ],
    }),
    makeSession({
      id: 'csv-pierna',
      routineId: 2,
      routineName: 'Día 2',
      mode: 'guided',
      daysAgo: 3,
      exercise: { id: 'd2-3', name: 'Sentadilla Goblet' },
      sets: [{ weight: 30, reps: 12 }],
    }),
  ],
  weights: [],
  lastExerciseWeights: {},
};

async function descargarCsv(page) {
  const [descarga] = await Promise.all([
    page.waitForEvent('download', { timeout: 15_000 }),
    page.getByTestId('export-history-csv').click(),
  ]);
  const stream = await descarga.createReadStream();
  const chunks = [];
  for await (const chunk of stream) chunks.push(chunk);
  return { descarga, buffer: Buffer.concat(chunks) };
}

function filasDeDatos(csv) {
  const sinBom = csv.replace(/^\uFEFF/, '');
  const lineas = sinBom.split('\r\n').filter((linea) => linea.trim() !== '');
  return { cabecera: lineas[0], datos: lineas.slice(1) };
}

test.describe('Historial · exportar a CSV (F13.3)', () => {
  test.beforeEach(async ({ page }) => {
    await seedSession(page);
    await restoreBackup(page, BACKUP);
    await page.goto('/history');
    await page.waitForLoadState('networkidle');
    await expect(page.getByTestId('history-session')).toHaveCount(2, { timeout: 10_000 });
  });

  test('el CSV lleva BOM, separador español y una fila por serie', async ({ page }) => {
    const boton = page.getByTestId('export-history-csv');
    await expect(boton).toBeVisible();
    await expect(boton).toHaveAttribute('data-rows', '3');
    await expect(boton.getByText('3 series · con los filtros de arriba')).toBeVisible();

    const { descarga, buffer } = await descargarCsv(page);

    // Nombre determinista y contenido con BOM real (EF BB BF).
    expect(descarga.suggestedFilename()).toMatch(
      /^fortixam-historial-e2e-\d{4}-\d{2}-\d{2}\.csv$/,
    );
    expect(buffer[0]).toBe(0xef);
    expect(buffer[1]).toBe(0xbb);
    expect(buffer[2]).toBe(0xbf);

    const csv = buffer.toString('utf8');
    const { cabecera, datos } = filasDeDatos(csv);
    expect(cabecera).toBe(
      'Fecha;Hora;Rutina;Modo;Ejercicio;Serie;Peso (kg);Reps;RPE;Volumen (kg);Completada',
    );
    expect(datos).toHaveLength(3);

    // El pecho va primero (es la sesión más reciente) y con las cifras reales.
    expect(datos[0]).toContain('Press de Banca Plano');
    expect(datos[0]).toContain(';60;10;8;600;Sí');
    expect(datos[1]).toContain(';62,5;8;;500;Sí');
    // La rutina se llama igual que en la tarjeta del historial (el catálogo
    // titula «Día 1: Empuje» y la tarjeta lo prefija con «Día 1 •»).
    expect(datos[0].split(';')[2]).toBe('Día 1 • Día 1: Empuje');
    expect(datos[0]).toContain(';Individual;');
    // La fecha y hora, en formato español (la sesión empezó a las 17:15).
    expect(datos[0]).toMatch(/^\d{2}\/\d{2}\/\d{4};17:15;/);
    expect(datos[2]).toContain('Sentadilla Goblet');
    expect(datos[2]).toContain(';30;12;;360;Sí');

    await expect(page.getByTestId('export-history-csv-status')).toContainText(
      'CSV descargado: ábrelo con Excel o Numbers.',
    );
  });

  test('el CSV respeta el filtro de grupo activo', async ({ page }) => {
    await page.getByRole('button', { name: 'Filtrar por Pecho' }).click();
    await expect(page.getByTestId('history-session')).toHaveCount(1);
    await expect(page.getByTestId('export-history-csv')).toHaveAttribute('data-rows', '2');

    const { buffer } = await descargarCsv(page);
    const { datos } = filasDeDatos(buffer.toString('utf8'));

    expect(datos).toHaveLength(2);
    expect(datos.every((fila) => fila.includes('Press de Banca Plano'))).toBe(true);
    expect(datos.some((fila) => fila.includes('Sentadilla Goblet'))).toBe(false);

    // «Todos» vuelve a incluir la sesión de piernas.
    await page
      .getByRole('group', { name: 'Filtrar por grupo muscular' })
      .getByRole('button', { name: 'Todos' })
      .click();
    await expect(page.getByTestId('export-history-csv')).toHaveAttribute('data-rows', '3');
  });
});
