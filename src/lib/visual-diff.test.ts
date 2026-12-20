import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import sharp from "sharp";
import {
  MAX_PROPORCION,
  compararImagenes,
  formatearResultado,
  guardarDiferencia,
} from "../../scripts/lib/visual-diff.mjs";

/**
 * F14.4 — criterio del comparador de capturas de referencia.
 *
 * Las capturas se comparan reducidas al 25 % y desenfocadas para que el
 * antialiasado y el texto no pesen, pero sí un cambio de color o de bloque.
 * Estas pruebas fijan ese contrato con imágenes sintéticas de 390 × 844
 * (el mismo tamaño que las referencias reales): un botón que cambia de color
 * hace fallar la comparativa; mover un párrafo o cambiar datos no.
 */

const ANCHO = 390;
const ALTO = 844;
const FONDO = "#0f172a";

let dir: string;

interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
  fill: string;
}

function escena(rects: Rect[]): string {
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${ANCHO}" height="${ALTO}">`,
    `<rect width="${ANCHO}" height="${ALTO}" fill="${FONDO}"/>`,
    ...rects.map((r) => `<rect x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" fill="${r.fill}" rx="8"/>`),
    "</svg>",
  ].join("");
}

async function png(nombre: string, rects: Rect[]): Promise<string> {
  const ruta = path.join(dir, `${nombre}.png`);
  await sharp(Buffer.from(escena(rects))).png().toFile(ruta);
  return ruta;
}

const BOTON: Rect = { x: 45, y: 740, w: 300, h: 48, fill: "#c9f227" };

/** Líneas finas de "texto" (baja cobertura, como glifos reales) que simulan un párrafo. */
function parrafo(y: number, color = "#94a3b8"): Rect[] {
  return [0, 22, 44, 66, 88].map((d, i) => ({
    x: 24,
    y: y + d,
    w: [340, 320, 340, 300, 250][i],
    h: 3,
    fill: color,
  }));
}

beforeAll(async () => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), "fortixam-visual-"));
});

afterAll(() => {
  fs.rmSync(dir, { recursive: true, force: true });
});

describe("comparador visual (F14.4)", () => {
  it("dos capturas idénticas pasan con diferencia cero", async () => {
    const ref = await png("ref", [BOTON, ...parrafo(300)]);
    const act = await png("act", [BOTON, ...parrafo(300)]);
    const resultado = await compararImagenes(ref, act);
    expect(resultado.ok).toBe(true);
    expect(resultado.distintos).toBe(0);
    expect(resultado.total).toBe(Math.round(ANCHO * 0.25) * Math.round(ALTO * 0.25));
    expect(formatearResultado(resultado)).toContain("0,00 %");
  });

  it("cambiar el color de un botón hace fallar la comparativa", async () => {
    const ref = await png("boton-ref", [BOTON, ...parrafo(300)]);
    const act = await png("boton-act", [{ ...BOTON, fill: "#ef4444" }, ...parrafo(300)]);
    const resultado = await compararImagenes(ref, act);
    expect(resultado.ok).toBe(false);
    expect(resultado.proporcion).toBeGreaterThan(MAX_PROPORCION);
    expect(formatearResultado(resultado)).not.toContain("0,00 %");
  });

  it("mover un párrafo 16–48 px no debe hacer fallar la comparativa", async () => {
    const ref = await png("parrafo-ref", [BOTON, ...parrafo(300)]);
    expect((await compararImagenes(ref, ref)).ok).toBe(true);
    for (const desplazamiento of [16, 32, 48]) {
      const act = await png(`parrafo-${desplazamiento}`, [BOTON, ...parrafo(300 + desplazamiento)]);
      const resultado = await compararImagenes(ref, act);
      expect(resultado.ok, `desplazamiento ${desplazamiento} px: ${formatearResultado(resultado)}`).toBe(true);
    }
  });

  it("desplazar un bloque destacado 48 px hace fallar la comparativa", async () => {
    const ref = await png("bloque-ref", [BOTON]);
    const act = await png("bloque-act", [{ ...BOTON, y: BOTON.y + 48 }]);
    const resultado = await compararImagenes(ref, act);
    expect(resultado.ok).toBe(false);
    expect(resultado.proporcion).toBeGreaterThan(MAX_PROPORCION);
  });

  it("tamaños distintos fallan con el motivo explicado", async () => {
    const ref = await png("tamano-ref", [BOTON]);
    const otra = path.join(dir, "tamano-act.png");
    await sharp({ create: { width: 375, height: 844, channels: 3, background: FONDO } }).png().toFile(otra);
    const resultado = await compararImagenes(ref, otra);
    expect(resultado.ok).toBe(false);
    expect(resultado.motivo).toContain("tamaños distintos");
    expect(resultado.motivo).toContain("375×844");
    expect(formatearResultado(resultado)).toContain("tamaños distintos");
  });

  it("cambiar un número o una frase no debe hacer fallar la comparativa", async () => {
    const ref = await png("datos-ref", [BOTON, ...parrafo(300), { x: 24, y: 180, w: 90, h: 10, fill: "#f8fafc" }]);
    const act = await png("datos-act", [
      BOTON,
      ...parrafo(300),
      { x: 24, y: 180, w: 76, h: 10, fill: "#f8fafc" },
    ]);
    const resultado = await compararImagenes(ref, act);
    expect(resultado.ok, formatearResultado(resultado)).toBe(true);
  });

  it("guarda la imagen de diferencia con los píxeles distintos marcados", async () => {
    const ref = await png("diff-ref", [BOTON]);
    const act = await png("diff-act", [{ ...BOTON, fill: "#ef4444" }]);
    const resultado = await compararImagenes(ref, act);
    const destino = path.join(dir, "diff.png");
    await guardarDiferencia(resultado, destino);
    const meta = await sharp(destino).metadata();
    expect(meta.width).toBe(resultado.ancho);
    expect(meta.height).toBe(resultado.alto);
    expect(meta.format).toBe("png");
  });
});
