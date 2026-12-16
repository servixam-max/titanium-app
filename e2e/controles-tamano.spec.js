const { test, expect } = require("@playwright/test");
const { seedSession } = require("./helpers/session");
const { seedWorkout } = require("./helpers/workout-session");

// Vigila que ningún botón, pestaña o control quede por debajo de 44 px de alto,
// se recorte o se salga de la pantalla. Los carruseles horizontales declarados
// (overflow-x auto/scroll) pueden tener hijos fuera de vista a propósito; un
// recorte dentro de un botón, no.
async function auditControls(page) {
  return page.evaluate(() => {
    const visible = (el) => {
      const r = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return r.width >= 2 && r.height >= 2 && cs.visibility !== "hidden" && cs.display !== "none";
    };
    const insideHorizontalScroll = (el) => {
      let p = el.parentElement;
      while (p && p !== document.body) {
        const ox = getComputedStyle(p).overflowX;
        if (ox === "auto" || ox === "scroll") return true;
        p = p.parentElement;
      }
      return false;
    };
    const res = { small: [], clipped: [], offscreen: [] };
    const controls = document.querySelectorAll(
      'button, a, [role="tab"], [role="button"], [role="switch"]',
    );
    for (const el of controls) {
      if (!visible(el)) continue;
      const r = el.getBoundingClientRect();
      const txt = (el.innerText || el.getAttribute("aria-label") || el.title || "")
        .trim()
        .replace(/\s+/g, " ")
        .slice(0, 30);
      const label = `${txt || el.tagName} ${Math.round(r.width)}x${Math.round(r.height)}`;
      if (r.height < 44) res.small.push(label);
      if (el.scrollWidth > el.clientWidth + 2 || el.scrollHeight > el.clientHeight + 2) {
        res.clipped.push(`${label} (${el.scrollWidth}x${el.scrollHeight} en ${el.clientWidth}x${el.clientHeight})`);
      }
      if (!insideHorizontalScroll(el) && (r.right > window.innerWidth + 1 || r.left < -1)) {
        res.offscreen.push(label);
      }
    }
    return res;
  });
}

const EMPTY = { small: [], clipped: [], offscreen: [] };

async function dismissNews(page) {
  const ok = page.getByRole("button", { name: /Entendido/i });
  if (await ok.count()) {
    try {
      await ok.first().click({ timeout: 800 });
    } catch {}
  }
}

test("ningún botón o pestaña mide menos de 44 px, se corta ni se sale de pantalla", async ({
  page,
}) => {
  test.setTimeout(180000);
  await seedSession(page, { theme: "dark" });

  for (const ruta of ["/", "/stats", "/history", "/weight", "/warmup?redirect=/", "/audio"]) {
    await page.goto(ruta);
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(900);
    await dismissNews(page);
    await page.waitForTimeout(300);
    expect(await auditControls(page), `controles en ${ruta}`).toEqual(EMPTY);
  }

  // Ajustes
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(800);
  await page.locator('button[aria-label^="Ajustes"]').first().click();
  await page.waitForTimeout(700);
  expect(await auditControls(page), "controles en Ajustes").toEqual(EMPTY);
  await page.keyboard.press("Escape");
  await page.waitForTimeout(300);

  // Pestañas de la home
  for (const tab of ["Planes", "Ejercicios", "Crear"]) {
    await page.goto("/");
    await page.waitForLoadState("networkidle");
    await page.waitForTimeout(700);
    const button = page.getByRole("tab", { name: new RegExp(tab, "i") }).first();
    if (!(await button.count())) continue;
    await button.click();
    await page.waitForTimeout(700);
    expect(await auditControls(page), `controles en pestaña ${tab}`).toEqual(EMPTY);
  }

  // Entrenos individual y guiado
  await seedWorkout(page, "individual");
  await page.goto("/workout/individual");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1000);
  expect(await auditControls(page), "controles en entreno individual").toEqual(EMPTY);

  await seedWorkout(page, "guided");
  await page.goto("/workout/guided");
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(1000);
  expect(await auditControls(page), "controles en entreno guiado").toEqual(EMPTY);

  // Pantalla de acceso (sin sesión sembrada)
  const authContext = await page.context().browser().newContext({ viewport: { width: 390, height: 844 } });
  const authPage = await authContext.newPage();
  await authPage.goto("/");
  await authPage.waitForLoadState("networkidle");
  await authPage.waitForTimeout(900);
  expect(await auditControls(authPage), "controles en acceso").toEqual(EMPTY);
  await authContext.close();
});
