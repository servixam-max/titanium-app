const { test, expect } = require("@playwright/test");
const { seedSession } = require("./helpers/session");

// F14.3 — iconografía coherente.
//
// La interfaz ya no mezcla emojis del sistema con iconos de lucide. Estas
// pruebas cuentan los iconos del cuestionario del coach y buscan emojis en el
// texto visible de las pantallas principales. El guard de fuentes (Vitest)
// cubre el resto de la app; aquí se comprueba lo que llega de verdad al DOM.

const EMOJI = /\p{Extended_Pictographic}/u;

async function abrirCuestionario(page) {
  await seedSession(page);
  await page.addInitScript(() => {
    localStorage.setItem(
      "titanium-storage",
      JSON.stringify({ state: { onboardingComplete: false }, version: 0 })
    );
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  const titulo = page.getByRole("heading", { name: "¿Cuál es tu objetivo principal?" });
  await expect(titulo).toBeVisible({ timeout: 10000 });
  return titulo.locator('xpath=ancestor::div[contains(@class,"glass-panel")]');
}

test("el cuestionario del coach usa iconos de lucide, no emojis", async ({ page }) => {
  const panel = await abrirCuestionario(page);

  expect(EMOJI.test(await panel.innerText())).toBe(false);

  // Paso 1: atrás + objetivo del encabezado + cinco objetivos + avanzar.
  const iconos = panel.locator("svg.lucide");
  await expect(iconos).toHaveCount(8);

  const trazos = await iconos.evaluateAll((els) => els.map((e) => e.getAttribute("stroke-width")));
  expect(new Set(trazos)).toEqual(new Set(["2"]));

  // Cada objetivo lleva su icono (Fuerza es el primero).
  await expect(panel.getByRole("button", { name: /Fuerza/ }).locator("svg.lucide")).toHaveCount(1);
});

test("las pantallas principales no muestran emojis", async ({ page }) => {
  test.setTimeout(120000);
  await seedSession(page, { theme: "dark" });

  for (const ruta of ["/", "/history", "/weight", "/stats"]) {
    await page.goto(ruta);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(700);

    const texto = await page.evaluate(() => document.body.innerText);
    const encontrado = texto.match(EMOJI);
    expect(encontrado, `emoji inesperado en ${ruta}: ${encontrado && encontrado[0]}`).toBeNull();
  }
});
