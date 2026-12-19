import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { render } from "@testing-library/react";
import { GOAL_ICONS } from "./iconografia";
import { computeAchievements } from "./gamification";

/**
 * FORTIXAM — iconografía coherente (F14.3)
 *
 * La app venía mezclando iconos de lucide con emojis del sistema (sobre todo en
 * el cuestionario del coach y en las tarjetas de plan). Los emojis cambian de
 * aspecto en cada móvil, no comparten trazo con lucide y no se pueden alinear
 * a la retícula. Estas pruebas vigilan:
 *
 *   1. que no quede ningún emoji en la UI (el texto que se comparte por
 *      WhatsApp conserva los suyos: no es una pantalla);
 *   2. que ningún icono de lucide lleve un grosor propio: todos usan el trazo
 *      por defecto de lucide (2);
 *   3. que cada objetivo del coach tenga su icono y se cuenten cinco;
 *   4. que los logros usen componentes de icono, no cadenas con emoji.
 */

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

function archivos(carpeta: string, salida: string[] = []): string[] {
  for (const entrada of fs.readdirSync(carpeta, { withFileTypes: true })) {
    const ruta = path.join(carpeta, entrada.name);
    if (entrada.isDirectory()) archivos(ruta, salida);
    else if (/\.(ts|tsx)$/.test(entrada.name)) salida.push(ruta);
  }
  return salida;
}

const FUENTES = archivos(path.join(ROOT, "src")).filter((f) => !/\.(test|spec)\./.test(f));
const rel = (f: string) => path.relative(ROOT, f).split(path.sep).join("/");

// El resumen del entreno se comparte como texto plano (WhatsApp y compañía):
// sus emojis son parte del mensaje, no iconografía de la interfaz.
const TEXTO_COMPARTIDO = new Set(["src/lib/share-summary.ts"]);

describe("iconografía — un solo lenguaje de iconos (F14.3)", () => {
  it("no queda ningún emoji en la UI (salvo el texto que se comparte)", () => {
    const conEmoji: string[] = [];
    for (const f of FUENTES) {
      if (TEXTO_COMPARTIDO.has(rel(f))) continue;
      fs.readFileSync(f, "utf8")
        .split("\n")
        .forEach((linea, i) => {
          if (/\p{Extended_Pictographic}/u.test(linea)) {
            conEmoji.push(`${rel(f)}:${i + 1}: ${linea.trim().slice(0, 80)}`);
          }
        });
    }

    expect(conEmoji).toEqual([]);
    expect(FUENTES.length).toBeGreaterThan(100);
  });

  it("los iconos de lucide no llevan un trazo propio: todos usan el de lucide", () => {
    const conTrazoPropio: string[] = [];
    for (const f of FUENTES.filter((x) => x.endsWith(".tsx"))) {
      const texto = fs.readFileSync(f, "utf8");
      const importacion = texto.match(/import\s*\{([^}]+)\}\s*from\s*["']lucide-react["']/);
      if (!importacion) continue;
      const nombres = importacion[1]
        .split(",")
        .map((s) => s.trim().replace(/^type\s+/, ""))
        .filter(Boolean);
      for (const nombre of nombres) {
        if (new RegExp(`<${nombre}\\b[^>]*strokeWidth`).test(texto)) {
          conTrazoPropio.push(`${rel(f)}: ${nombre}`);
        }
      }
    }

    expect(conTrazoPropio).toEqual([]);
  });

  it("cada objetivo del coach tiene su icono lucide y se cuentan cinco", () => {
    expect(Object.keys(GOAL_ICONS).sort()).toEqual([
      "endurance",
      "fat_loss",
      "hypertrophy",
      "mobility",
      "strength",
    ]);

    const { container } = render(
      <div>
        {Object.values(GOAL_ICONS).map((Icon, i) => (
          <Icon key={i} className="h-6 w-6" aria-hidden="true" />
        ))}
      </div>
    );

    const iconos = container.querySelectorAll("svg");
    expect(iconos).toHaveLength(5);
    for (const icono of iconos) {
      expect(icono).toHaveAttribute("stroke-width", "2");
      expect(icono).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("los logros usan componentes de icono, no emojis", () => {
    const logros = computeAchievements([], 0);
    expect(logros.length).toBeGreaterThan(0);

    for (const logro of logros) {
      expect(typeof logro.icon).not.toBe("string");
      expect(logro.icon).toBeTruthy();
    }

    const { container } = render(
      <div>
        {logros.map((logro) => {
          const Icon = logro.icon;
          return <Icon key={logro.id} className="h-6 w-6" aria-hidden="true" />;
        })}
      </div>
    );
    expect(container.querySelectorAll("svg")).toHaveLength(logros.length);
  });
});
