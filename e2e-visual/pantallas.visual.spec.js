const { test } = require("@playwright/test");
const { abrirPantalla, capturar } = require("./helpers/visual");

// F14.4 — capturas de referencia del rediseño.
//
// Las cuatro pantallas clave de FORTIXAM a 390 × 844 (móvil de referencia),
// en claro y en oscuro. La referencia PNG la escribe esta propia prueba con
// ACTUALIZAR_REFERENCIAS=1 (npm run test:visual:update) y la comparativa usa
// el umbral de scripts/lib/visual-diff.mjs: tolera texto y datos (un párrafo
// que se mueve o un número distinto) pero no un cambio de color de un botón ni
// un bloque que se desplaza.
//
// «Hoy» es la sesión de hoy: la que abre el CTA «Empezar» de la tarjeta Hoy.

const TEMAS = [
  { id: "dark", nombre: "oscuro" },
  { id: "light", nombre: "claro" },
];

const PANTALLAS = [
  { id: "inicio", nombre: "Inicio", url: "/", espera: "EMPEZAR" },
  {
    id: "hoy",
    nombre: "Hoy",
    url: "/workout/guided",
    workout: "guided",
    espera: "Completar serie",
  },
  {
    id: "estadisticas",
    nombre: "Estadísticas",
    url: "/stats",
    datos: true,
    espera: "ESTADÍSTICAS",
  },
  {
    id: "peso",
    nombre: "Peso",
    url: "/weight",
    datos: true,
    espera: "CONTROL DE PESO",
  },
];

test.describe("Capturas de referencia · 390 px", () => {
  for (const tema of TEMAS) {
    for (const pantalla of PANTALLAS) {
      test(`${pantalla.nombre} · ${tema.nombre}`, async ({ page }, testInfo) => {
        await abrirPantalla(page, pantalla, tema.id);
        await capturar(page, testInfo, `${pantalla.id}-${tema.nombre}`);
      });
    }
  }
});
