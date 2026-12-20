#!/usr/bin/env node
/**
 * FORTIXAM — comparativa visual (F14.4).
 *
 * Lanza las capturas de referencia (`e2e-visual/`). Antes comprueba que hay
 * navegador de Playwright: si falta —por ejemplo en un CI sin Chromium— NO se
 * salta en silencio: lo dice en consola, deja una anotación de aviso en GitHub
 * Actions, la escribe en el resumen del job y en `test-results/visual-skip.txt`,
 * y termina con código 0 (saltada, no fallida). Las referencias solo las
 * genera el test (ACTUALIZAR_REFERENCIAS=1); aquí nunca se escriben a mano.
 */
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "@playwright/test";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SALIDA = path.join(ROOT, "test-results");

function avisoVisible(mensaje) {
  console.log(mensaje);
  if (process.env.GITHUB_ACTIONS) {
    console.log(`::warning title=Comparativa visual::${mensaje.replace(/\n/g, " ")}`);
  }
  if (process.env.GITHUB_STEP_SUMMARY) {
    appendFileSync(
      process.env.GITHUB_STEP_SUMMARY,
      `### ⚠️ Comparativa visual saltada\n\n${mensaje}\n\n`,
    );
  }
  mkdirSync(SALIDA, { recursive: true });
  writeFileSync(path.join(SALIDA, "visual-skip.txt"), `${mensaje}\n`);
}

let motivo = "";
try {
  const navegador = await chromium.launch();
  await navegador.close();
} catch (error) {
  motivo = String(error?.message || error).split("\n")[0];
}

if (motivo) {
  avisoVisible(
    `⚠️ AVISO: la comparativa visual NO se ha ejecutado porque no hay navegador Chromium ` +
      `disponible (${motivo}). Instálalo con «npx playwright install chromium» para que vuelva a comparar.`,
  );
  process.exit(0);
}

if (process.env.ACTUALIZAR_REFERENCIAS === "1") {
  console.log("📸 Generando referencias con el propio test (ACTUALIZAR_REFERENCIAS=1)…");
}

const bin = path.join(
  ROOT,
  "node_modules",
  ".bin",
  process.platform === "win32" ? "playwright.cmd" : "playwright",
);
const resultado = spawnSync(bin, ["test", "-c", "playwright.visual.config.ts"], {
  cwd: ROOT,
  stdio: "inherit",
  env: process.env,
});

process.exit(resultado.status === null ? 1 : resultado.status);
