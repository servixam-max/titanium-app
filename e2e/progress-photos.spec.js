const { test, expect } = require('@playwright/test');
const sharp = require('sharp');
const { seedSession } = require('./helpers/session');
const { restaurarPesoConDatos } = require('./helpers/peso-datos');
const { auditarContraste } = require('./helpers/contraste-pixel');

// FORTIXAM — fotos de progreso con comparador (F13.4).
//
// Recorrido real: se eligen dos fotos con el mismo input de archivo que usa el
// móvil, se guardan con su fecha y su peso, y se comprueba contra IndexedDB lo
// que ha quedado en el dispositivo. Nada de fotos de mentira pintadas por el
// test: los bytes salen de un JPEG generado aquí, se comprimen en el
// navegador y se leen de la base real.
//
// La cámara no se toca: `input[capture]` abre la app de cámara del sistema
// solo al pulsar el botón. Para demostrar que la app no pide cámara al
// arrancar, se instrumenta `getUserMedia` y se exige que siga a cero.

test.use({ serviceWorkers: 'block' });

function isoDaysAgo(days) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - days);
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** JPEG con ruido determinista: no se comprime \"solo\" como un color plano. */
async function noiseJpeg(width, height) {
  const raw = Buffer.alloc(width * height * 3);
  let semilla = 0x9e3779b9;
  for (let i = 0; i < raw.length; i += 1) {
    semilla = (Math.imul(semilla, 1664525) + 1013904223) >>> 0;
    raw[i] = semilla >>> 24;
  }
  return sharp(raw, { raw: { width, height, channels: 3 } })
    .jpeg({ quality: 90 })
    .toBuffer();
}

async function leerFotosDeIndexedDb(page) {
  return page.evaluate(async () => {
    const db = await new Promise((resolve, reject) => {
      const request = indexedDB.open('fortixam-progress-photos');
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    if (!db.objectStoreNames.contains('photos')) {
      db.close();
      return [];
    }
    const filas = await new Promise((resolve, reject) => {
      const tx = db.transaction('photos', 'readonly');
      const request = tx.objectStore('photos').getAll();
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.close();
    return filas.map((foto) => ({
      date: foto.date,
      width: foto.width,
      height: foto.height,
      bytes: foto.bytes,
      size: foto.dataUrl.length,
      weightKg: foto.weightKg,
    }));
  });
}

async function contarPeticionesDeCamara(page) {
  return page.evaluate(() => window.__camRequests || 0);
}

async function abrirPesoConDatos(page) {
  await seedSession(page);
  await restaurarPesoConDatos(page);
  await page.goto('/weight');
  await page.waitForLoadState('networkidle');
  await expect(page.getByTestId('weight-trend')).toBeVisible({ timeout: 10_000 });
}

async function agregarFoto(page, { buffer, fecha, peso }) {
  await page.getByTestId('photo-input-gallery').setInputFiles({
    name: `progreso-${fecha}.jpg`,
    mimeType: 'image/jpeg',
    buffer,
  });

  const pendiente = page.getByTestId('photo-pending');
  await expect(pendiente).toBeVisible({ timeout: 10_000 });
  // El formulario de la foto no puede sacar scroll horizontal en 375 px.
  const desborda = await page.evaluate(
    () => document.documentElement.scrollWidth - window.innerWidth,
  );
  expect(desborda).toBeLessThanOrEqual(1);
  await pendiente.getByLabel('Fecha de la foto').fill(fecha);

  if (peso !== undefined) {
    const campoPeso = pendiente.getByLabel('Peso de ese día');
    await expect(campoPeso).toHaveValue(peso);
  }

  await pendiente.getByRole('button', { name: 'Guardar foto' }).click();
  await expect(page.getByTestId('photo-pending')).toHaveCount(0);
}

test.describe('Fotos de progreso (F13.4)', () => {
  test('guarda dos fechas, las compara con su diferencia de peso y borra una', async ({
    page,
  }) => {
    // Instrumentación antes de cualquier navegación: la app no debe abrir la
    // cámara ni pedir permiso hasta que el usuario toque \"Hacer foto\".
    await page.addInitScript(() => {
      window.__camRequests = 0;
      if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
        const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
        navigator.mediaDevices.getUserMedia = (...args) => {
          window.__camRequests += 1;
          return original(...args);
        };
      }
    });

    await abrirPesoConDatos(page);

    const seccion = page.getByTestId('progress-photos');
    await expect(seccion).toBeVisible();
    await expect(seccion.getByText('Fotos de progreso')).toBeVisible();
    await expect(seccion.getByText('Aún no hay fotos')).toBeVisible();
    await expect(page.getByTestId('photo-input-camera')).toHaveAttribute(
      'capture',
      'environment',
    );
    await expect(page.getByTestId('photo-compare')).toHaveCount(0);
    expect(await contarPeticionesDeCamara(page)).toBe(0);

    // Foto antigua: vertical, 1500×2000. Debe quedar en 960×1280.
    const bufferAntigua = await noiseJpeg(1500, 2000);
    await agregarFoto(page, {
      buffer: bufferAntigua,
      fecha: isoDaysAgo(27),
      peso: '80.1',
    });
    await expect(seccion.getByText('Foto guardada en este dispositivo.')).toBeVisible();

    // Foto de hoy: horizontal, 2000×1500. Debe quedar en 1280×960.
    const bufferHoy = await noiseJpeg(2000, 1500);
    await agregarFoto(page, {
      buffer: bufferHoy,
      fecha: isoDaysAgo(0),
      peso: '76',
    });

    // Dos fotos de fechas distintas a la vez, con la diferencia real.
    const comparador = page.getByTestId('photo-compare');
    await expect(comparador).toBeVisible();
    await expect(comparador.locator('img')).toHaveCount(2);
    const delta = page.getByTestId('photo-delta');
    await expect(delta).toContainText('−4,1 kg en 27 días');
    await expect(delta).toContainText('80,1 → 76,0 kg');

    // Lo que hay de verdad en el dispositivo: dos fotos comprimidas.
    const guardadas = await leerFotosDeIndexedDb(page);
    expect(guardadas).toHaveLength(2);
    const antigua = guardadas.find((foto) => foto.date === isoDaysAgo(27));
    const hoy = guardadas.find((foto) => foto.date === isoDaysAgo(0));
    expect(antigua).toBeTruthy();
    expect(hoy).toBeTruthy();
    expect(antigua.width).toBe(960);
    expect(antigua.height).toBe(1280);
    expect(hoy.width).toBe(1280);
    expect(hoy.height).toBe(960);
    expect(antigua.bytes).toBeLessThan(bufferAntigua.length);
    expect(hoy.bytes).toBeLessThan(bufferHoy.length);
    // Base64 mete un 33 % de sobrecarga: aun así el archivo guardado es menor.
    expect(antigua.size).toBeLessThan(bufferAntigua.length * 1.34);
    expect(antigua.weightKg).toBe(80.1);
    expect(hoy.weightKg).toBe(76);
    await expect(seccion.getByText(/2 fotos · .* en este dispositivo/)).toBeVisible();

    // La cámara sigue sin haberse tocado.
    expect(await contarPeticionesDeCamara(page)).toBe(0);

    // Persistencia: al recargar, las dos fotos y el comparador siguen ahí.
    await page.reload();
    await page.waitForLoadState('networkidle');
    await expect(page.getByTestId('progress-photos')).toBeVisible({ timeout: 10_000 });
    await expect(page.getByTestId('photo-compare').locator('img')).toHaveCount(2);
    await expect(page.getByTestId('photo-delta')).toContainText('−4,1 kg en 27 días');

    // Contraste de la sección con fotos en los dos temas.
    const oscuro = await auditarContraste(page, '[data-testid="progress-photos"]');
    expect(oscuro.infracciones, oscuro.infracciones.join('\n')).toEqual([]);
    if (oscuro.degradados > 0) {
      expect(oscuro.medidos).toBe(oscuro.degradados);
    }

    await seedSession(page, { theme: 'light' });
    await page.goto('/weight');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('html')).toHaveClass(/light/);
    await expect(page.getByTestId('photo-compare').locator('img')).toHaveCount(2);
    const claro = await auditarContraste(page, '[data-testid="progress-photos"]');
    expect(claro.infracciones, claro.infracciones.join('\n')).toEqual([]);
    if (claro.degradados > 0) {
      expect(claro.medidos).toBe(claro.degradados);
    }

    // Borrar una foto: se va de la base y de la pantalla, y el tamaño baja.
    const antes = await leerFotosDeIndexedDb(page);
    const bytesAntes = antes.reduce((total, foto) => total + foto.bytes, 0);
    await page.getByRole('button', { name: /Borrar foto del/ }).first().click();
    await page.getByRole('button', { name: 'Borrar', exact: true }).click();

    await expect(seccion.getByText('Foto borrada. El espacio vuelve a estar libre.')).toBeVisible();
    await expect(seccion.getByText(/1 foto · .* en este dispositivo/)).toBeVisible();
    await expect(seccion.getByText('Añade otra fecha para ver el comparador.')).toBeVisible();
    await expect(page.getByTestId('photo-compare')).toHaveCount(0);

    const despues = await leerFotosDeIndexedDb(page);
    expect(despues).toHaveLength(1);
    // La galería va de más nueva a más antigua: `.first()` borra la de hoy.
    expect(despues[0].date).toBe(isoDaysAgo(27));
    expect(despues[0].bytes).toBeLessThan(bytesAntes);

    // Y sigue sin pedir la cámara.
    expect(await contarPeticionesDeCamara(page)).toBe(0);
  });

  test('una foto por fecha: la segunda del mismo día sustituye a la primera', async ({
    page,
  }) => {
    await seedSession(page);
    await page.goto('/weight');
    await page.waitForLoadState('networkidle');
    const seccion = page.getByTestId('progress-photos');
    await expect(seccion).toBeVisible({ timeout: 10_000 });

    const fecha = isoDaysAgo(2);
    await agregarFoto(page, { buffer: await noiseJpeg(1200, 1600), fecha, peso: undefined });
    await expect(seccion.getByText(/1 foto · /)).toBeVisible();

    await agregarFoto(page, { buffer: await noiseJpeg(1200, 1600), fecha, peso: undefined });
    await expect(seccion.getByText('Foto de ese día sustituida.')).toBeVisible();
    await expect(seccion.getByText(/1 foto · /)).toBeVisible();
    await expect(seccion.getByText(/2 fotos · /)).toHaveCount(0);

    const filas = await leerFotosDeIndexedDb(page);
    expect(filas).toHaveLength(1);
    expect(filas[0].date).toBe(fecha);
  });
});
