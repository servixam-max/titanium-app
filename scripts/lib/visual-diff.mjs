// FORTIXAM — comparador de capturas de referencia (F14.4).
//
// Las referencias se generan con los propios tests y la comparativa corre en
// CI (Linux) aunque la referencia se haya generado en un Mac: el rasterizado
// de las fuentes cambia entre sistemas. Por eso la comparación no se hace
// píxel a píxel sobre la captura completa, sino sobre una versión reducida al
// 25 % y desenfocada (4 px). Al promediar cada bloque de 4 × 4 píxeles y
// suavizar el resultado, el antialiasado y el texto dejan de pesar —mover un
// párrafo o cambiar un número no cambia la imagen reducida— mientras que un
// cambio de color de un botón o un bloque que se desplaza sí se notan.
//
// Sobre esa imagen reducida se mide la distancia de color por píxel con la
// misma fórmula YIQ que usa pixelmatch (la de Playwright) y se cuenta cuántos
// píxeles superan el umbral. El resultado es la proporción de píxeles
// distintos: por debajo de MAX_PROPORCION se considera ruido de datos o de
// texto; por encima, un cambio de diseño.

import path from "node:path";
import { mkdir } from "node:fs/promises";
import sharp from "sharp";

/** Escala de la comparación: 1 de cada 4 píxeles en cada eje. */
export const ESCALA = 0.25;
/** Desenfoque (sigma de sharp) aplicado tras reducir. */
export const DESENFOQUE = 4;
/** Distancia YIQ mínima para considerar un píxel "distinto" (0..1). */
export const UMBRAL_COLOR = 0.2;
/** Proporción máxima de píxeles distintos aceptada como ruido. */
export const MAX_PROPORCION = 0.003;

// Valores medidos en F14.4 (390 × 844, 20 678 píxeles en la reducida):
//   cambiar el color del botón principal a rojo ... 14,17 %  → falla
//   cambiar el color del botón principal a azul ... 17,14 %  → falla
//   desplazar el botón principal 48 px ............ 7,05 %   → falla
//   mover un párrafo 24–48 px ..................... 0,00 %   → pasa
//   cambiar un número o una frase ................. 0,00 %   → pasa
//   Mac (referencia) contra Linux (CI) ............ 0,00 %   → pasa

function aYIQ(r, g, b) {
  return [
    0.29889531 * r + 0.58662247 * g + 0.11448223 * b,
    0.59597799 * r - 0.2741761 * g - 0.32180189 * b,
    0.21147017 * r - 0.52261711 * g + 0.31114694 * b,
  ];
}

async function decodificar(ruta, ancho, alto, desenfoque) {
  let imagen = sharp(ruta)
    .removeAlpha()
    .resize(ancho, alto, { fit: "fill", kernel: "cubic" });
  if (desenfoque > 0) imagen = imagen.blur(desenfoque);
  const { data, info } = await imagen.raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/**
 * Compara dos PNG y devuelve la proporción de píxeles distintos.
 * @param {string} rutaReferencia
 * @param {string} rutaActual
 * @param {{ escala?: number, desenfoque?: number, umbralColor?: number }} [opciones]
 */
export async function compararImagenes(rutaReferencia, rutaActual, opciones = {}) {
  const escala = opciones.escala ?? ESCALA;
  const desenfoque = opciones.desenfoque ?? DESENFOQUE;
  const umbralColor = opciones.umbralColor ?? UMBRAL_COLOR;

  const metaRef = await sharp(rutaReferencia).metadata();
  const metaAct = await sharp(rutaActual).metadata();
  if (metaRef.width !== metaAct.width || metaRef.height !== metaAct.height) {
    return {
      ok: false,
      motivo: `tamaños distintos: referencia ${metaRef.width}×${metaRef.height}, actual ${metaAct.width}×${metaAct.height}`,
      proporcion: 1,
      distintos: metaRef.width * metaRef.height,
      total: metaRef.width * metaRef.height,
    };
  }

  const ancho = Math.max(1, Math.round(metaRef.width * escala));
  const alto = Math.max(1, Math.round(metaRef.height * escala));
  const a = await decodificar(rutaReferencia, ancho, alto, desenfoque);
  const b = await decodificar(rutaActual, ancho, alto, desenfoque);

  const maxDelta = 35215 * umbralColor * umbralColor;
  const mascara = new Uint8Array(ancho * alto);
  let distintos = 0;

  for (let i = 0; i < ancho * alto; i++) {
    const k = i * 3;
    const [y1, i1, q1] = aYIQ(a.data[k], a.data[k + 1], a.data[k + 2]);
    const [y2, i2, q2] = aYIQ(b.data[k], b.data[k + 1], b.data[k + 2]);
    const dy = y1 - y2;
    const di = i1 - i2;
    const dq = q1 - q2;
    const delta = 0.5053 * dy * dy + 0.299 * di * di + 0.196 * dq * dq;
    if (delta > maxDelta) {
      distintos++;
      mascara[i] = 1;
    }
  }

  const total = ancho * alto;
  return {
    ok: distintos / total <= MAX_PROPORCION,
    proporcion: distintos / total,
    distintos,
    total,
    ancho,
    alto,
    maxProporcion: MAX_PROPORCION,
    datos: { a, b, mascara },
  };
}

/**
 * Guarda una imagen de diferencia (la referencia reducida con los píxeles
 * distintos marcados en magenta) para adjuntarla al informe de la prueba.
 * @param {Awaited<ReturnType<typeof compararImagenes>>} resultado
 * @param {string} destino
 */
export async function guardarDiferencia(resultado, destino) {
  const { a, b, mascara } = resultado.datos ?? {};
  if (!a || !b) return null;
  const { width: ancho, height: alto } = a;
  const salida = Buffer.alloc(ancho * alto * 3);
  for (let i = 0; i < ancho * alto; i++) {
    if (mascara[i]) {
      // Marca en magenta los píxeles distintos sobre la referencia.
      salida[i * 3] = 255;
      salida[i * 3 + 1] = 0;
      salida[i * 3 + 2] = 180;
    } else {
      salida[i * 3] = a.data[i * 3];
      salida[i * 3 + 1] = a.data[i * 3 + 1];
      salida[i * 3 + 2] = a.data[i * 3 + 2];
    }
  }
  await mkdir(path.dirname(destino), { recursive: true });
  await sharp(salida, { raw: { width: ancho, height: alto, channels: 3 } })
    .png()
    .toFile(destino);
  return destino;
}

/** Texto corto para el informe: "0,12 % (25/20678 píxeles reducidos)". */
export function formatearResultado(resultado) {
  if (resultado.motivo) return resultado.motivo;
  const pct = (resultado.proporcion * 100).toFixed(2).replace(".", ",");
  return `${pct} % (${resultado.distintos}/${resultado.total} píxeles reducidos)`;
}
