import { defineConfig } from "@playwright/test";

/**
 * FORTIXAM — capturas de referencia del rediseño (F14.4).
 *
 * Configuración propia, separada de los e2e funcionales (`playwright.config.ts`):
 * aquí solo corre `e2e-visual/*.visual.spec.js`, siempre a 390 × 844 con
 * densidad 1, movimiento reducido y reloj fijado por la prueba. Así la
 * comparativa es reproducible y no depende del día ni del tamaño del monitor.
 *
 * Uso:
 *   npm run test:visual          → compara contra e2e-visual/referencias
 *   npm run test:visual:update   → el propio test regenera las referencias
 *
 * Requiere dist-apk (lo arranca el webServer o se reutiliza si ya está).
 */
export default defineConfig({
  testDir: "./e2e-visual",
  testMatch: "**/*.visual.spec.js",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://127.0.0.1:3310",
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 1,
    locale: "es-ES",
    timezoneId: "Europe/Madrid",
    contextOptions: { reducedMotion: "reduce" },
    serviceWorkers: "block",
    screenshot: "off",
    video: "off",
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node scripts/serve-static.mjs dist-apk 3310",
    url: "http://127.0.0.1:3310",
    reuseExistingServer: !process.env.CI,
    timeout: 15_000,
  },
});
