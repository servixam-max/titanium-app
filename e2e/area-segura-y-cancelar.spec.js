const { test, expect } = require("@playwright/test");
const { seedSession } = require("./helpers/session");
const { seedWorkout } = require("./helpers/workout-session");

// Simula lo que Capacitor 8 (SystemBars) inyecta en el APK real cuando el
// WebView ocupa toda la pantalla bajo la barra de estado.
async function simularInsets(page, top = 28, bottom = 24) {
  await page.evaluate(
    ({ t, b }) => {
      document.documentElement.style.setProperty("--safe-area-inset-top", `${t}px`);
      document.documentElement.style.setProperty("--safe-area-inset-bottom", `${b}px`);
    },
    { t: top, b: bottom },
  );
  await page.waitForTimeout(250);
}

test("la barra de estado no tapa la cabecera ni el contenido", async ({ page }) => {
  await seedSession(page, { theme: "dark" });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(800);
  await simularInsets(page, 28, 24);

  const home = await page.evaluate(() => {
    const header = document.querySelector("header");
    const firstButton = header?.querySelector("button");
    const spacer = document.querySelector(".fx-appbar-spacer");
    const main = document.querySelector("main");
    const nav = document.querySelector("nav.fx-nav");
    return {
      headerTop: header?.getBoundingClientRect().top ?? -1,
      headerHeight: header?.getBoundingClientRect().height ?? 0,
      buttonTop: firstButton?.getBoundingClientRect().top ?? -1,
      spacerHeight: spacer?.getBoundingClientRect().height ?? 0,
      mainTop: main?.getBoundingClientRect().top ?? -1,
      navGap: nav ? window.innerHeight - nav.getBoundingClientRect().bottom : -1,
    };
  });
  expect(home.headerTop).toBe(0);
  expect(home.headerHeight).toBeGreaterThanOrEqual(75);
  expect(home.buttonTop).toBeGreaterThanOrEqual(28);
  expect(home.spacerHeight).toBeGreaterThanOrEqual(75);
  expect(home.mainTop).toBeGreaterThanOrEqual(75);
  expect(home.navGap).toBeGreaterThanOrEqual(22);

  // Entreno individual: la cabecera propia del entreno también respeta el inset
  await seedWorkout(page, "individual");
  await page.goto("/workout/individual");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(900);
  await simularInsets(page, 28, 24);
  const workout = await page.evaluate(() => {
    const header = document.querySelector("header");
    const back = document.querySelector('button[aria-label="Volver atrás"]');
    const footer = document.querySelector("footer");
    return {
      headerHeight: header?.getBoundingClientRect().height ?? 0,
      backTop: back?.getBoundingClientRect().top ?? -1,
      footerPadBottom: footer ? parseFloat(getComputedStyle(footer).paddingBottom) : 0,
    };
  });
  expect(workout.headerHeight).toBeGreaterThanOrEqual(83);
  expect(workout.backTop).toBeGreaterThanOrEqual(28);
  expect(workout.footerPadBottom).toBeGreaterThanOrEqual(23);

  // Ajustes a pantalla completa
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(700);
  await simularInsets(page, 28, 24);
  await page.locator('button[aria-label^="Ajustes"]').first().click();
  await page.waitForTimeout(600);
  const settingsPad = await page.evaluate(() => {
    const dialog = document.querySelector('[role="dialog"]');
    const header = dialog?.querySelector("div.sticky");
    return header ? parseFloat(getComputedStyle(header).paddingTop) : 0;
  });
  expect(settingsPad).toBeGreaterThanOrEqual(28);
});

test("cancelar entrenamiento desde la home y desde el calentamiento", async ({ page }) => {
  await seedSession(page, { theme: "dark" });
  await seedWorkout(page, "guided");
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(900);

  await page.getByRole("button", { name: "Cancelar entrenamiento" }).click();
  await expect(page.getByRole("dialog", { name: "¿Cancelar el entrenamiento?" })).toBeVisible();
  await page.getByRole("button", { name: "Cancelar entreno" }).click();
  await expect(page.getByRole("button", { name: /Continuar entrenamiento/ })).toHaveCount(0);
  const active = await page.evaluate(() => {
    const raw = localStorage.getItem("titanium-storage");
    const parsed = raw ? JSON.parse(raw) : null;
    return parsed?.state?.activeWorkout?.routine ?? null;
  });
  expect(active).toBeNull();

  // Calentamiento: cancelar vuelve al inicio y no arranca nada
  await page.goto("/warmup?redirect=/workout/guided");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(600);
  await page.getByRole("button", { name: /Saltar/ }).click();
  await expect(page.getByRole("dialog", { name: "¿Salir del calentamiento?" })).toBeVisible();
  await page.getByRole("button", { name: "Cancelar y volver al inicio" }).click();
  await expect(page).toHaveURL(/\/$/);
});
