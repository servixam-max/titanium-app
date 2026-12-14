import { describe, expect, it } from "vitest";
import {
  compareProgressPhotos,
  daysBetweenIso,
  defaultComparisonIds,
  estimateDataUrlBytes,
  fitWithin,
  formatPhotoBytes,
  formatPhotoDate,
  formatWeightDelta,
  isValidIsoDate,
  photoWeightByDate,
  sortProgressPhotos,
  todayIso,
  type ProgressPhoto,
} from "./progress-photos";

function photo(partial: Partial<ProgressPhoto> & { id: string; date: string }): ProgressPhoto {
  return {
    ownerUserId: "u1",
    createdAt: `${partial.date}T08:00:00.000Z`,
    dataUrl: "data:image/jpeg;base64,AAAA",
    width: 960,
    height: 1280,
    bytes: 3,
    weightKg: null,
    ...partial,
  };
}

describe("fitWithin", () => {
  it("reduce el lado largo a 1280 y mantiene la proporción", () => {
    expect(fitWithin(1500, 2000)).toEqual({ width: 960, height: 1280 });
    expect(fitWithin(2000, 1500)).toEqual({ width: 1280, height: 960 });
  });

  it("no amplía una foto que ya es pequeña", () => {
    expect(fitWithin(640, 480)).toEqual({ width: 640, height: 480 });
  });

  it("redondea y nunca deja un lado a cero", () => {
    const result = fitWithin(4000, 3);
    expect(result.width).toBe(1280);
    expect(result.height).toBe(1);
  });
});

describe("estimateDataUrlBytes", () => {
  it("calcula el tamaño de la carga base64 con y sin relleno", () => {
    expect(estimateDataUrlBytes("data:image/jpeg;base64,AAAA")).toBe(3);
    expect(estimateDataUrlBytes("data:image/jpeg;base64,AAA=")).toBe(2);
    expect(estimateDataUrlBytes("data:image/jpeg;base64,AA==")).toBe(1);
  });

  it("devuelve 0 si no hay carga", () => {
    expect(estimateDataUrlBytes("")).toBe(0);
    expect(estimateDataUrlBytes("data:image/jpeg;base64,")).toBe(0);
  });
});

describe("formatPhotoBytes", () => {
  it("usa B, KB y MB con coma decimal española", () => {
    expect(formatPhotoBytes(512)).toBe("512 B");
    expect(formatPhotoBytes(1024)).toBe("1 KB");
    expect(formatPhotoBytes(380_000)).toBe("371 KB");
    expect(formatPhotoBytes(1_468_006)).toBe("1,4 MB");
  });

  it("no enseña cifras raras cuando no hay tamaño", () => {
    expect(formatPhotoBytes(0)).toBe("0 KB");
    expect(formatPhotoBytes(Number.NaN)).toBe("0 KB");
  });
});

describe("fechas", () => {
  it("formatea la fecha en español sin depender del ICU del móvil", () => {
    expect(formatPhotoDate("2026-12-14")).toBe("14 dic 2026");
    expect(formatPhotoDate("2026-01-05")).toBe("5 ene 2026");
    expect(formatPhotoDate("no-es-fecha")).toBe("no-es-fecha");
  });

  it("valida fechas reales del calendario", () => {
    expect(isValidIsoDate("2026-12-14")).toBe(true);
    expect(isValidIsoDate("2024-02-29")).toBe(true);
    expect(isValidIsoDate("2026-02-30")).toBe(false);
    expect(isValidIsoDate("14/12/2026")).toBe(false);
    expect(isValidIsoDate("2026-13-01")).toBe(false);
  });

  it("cuenta días de calendario aunque haya cambio de hora", () => {
    expect(daysBetweenIso("2026-03-28", "2026-03-30")).toBe(2);
    expect(daysBetweenIso("2026-10-24", "2026-10-26")).toBe(2);
    expect(daysBetweenIso("2026-12-14", "2026-12-14")).toBe(0);
  });

  it("hoy se calcula en hora local, no en UTC", () => {
    expect(todayIso(new Date(2026, 11, 14, 23, 30))).toBe("2026-12-14");
    expect(todayIso(new Date(2026, 0, 1, 0, 5))).toBe("2026-01-01");
  });
});

describe("orden y comparador", () => {
  const antigua = photo({ id: "a", date: "2026-11-17", createdAt: "2026-11-17T09:00:00.000Z", weightKg: 80.1 });
  const media = photo({ id: "m", date: "2026-11-30", createdAt: "2026-11-30T09:00:00.000Z" });
  const nueva = photo({ id: "n", date: "2026-12-14", createdAt: "2026-12-14T09:00:00.000Z", weightKg: 76 });

  it("ordena de más reciente a más antigua", () => {
    expect(sortProgressPhotos([antigua, nueva, media]).map((p) => p.id)).toEqual([
      "n",
      "m",
      "a",
    ]);
  });

  it("elige la más antigua contra la más reciente", () => {
    expect(defaultComparisonIds([media, nueva, antigua])).toEqual(["a", "n"]);
    expect(defaultComparisonIds([nueva])).toEqual(["n", null]);
    expect(defaultComparisonIds([])).toEqual([null, null]);
  });

  it("compara en orden cronológico y redondea la diferencia", () => {
    const comparison = compareProgressPhotos(nueva, antigua, new Map());
    expect(comparison).not.toBeNull();
    expect(comparison!.earlier.id).toBe("a");
    expect(comparison!.later.id).toBe("n");
    expect(comparison!.days).toBe(27);
    expect(comparison!.weightFrom).toBe(80.1);
    expect(comparison!.weightTo).toBe(76);
    expect(comparison!.weightDelta).toBe(-4.1);
  });

  it("tira del pesaje del día cuando la foto no guardó peso", () => {
    const comparison = compareProgressPhotos(antigua, media, photoWeightByDate([
      { date: "2026-11-30", weight: 78.4 },
      { date: "2026-11-17", weight: 80.1 },
    ]));
    expect(comparison!.weightFrom).toBe(80.1);
    expect(comparison!.weightTo).toBe(78.4);
    expect(comparison!.weightDelta).toBe(-1.7);
  });

  it("no inventa la diferencia si falta el peso de una de las fechas", () => {
    const comparison = compareProgressPhotos(antigua, nueva, new Map());
    expect(comparison!.weightFrom).toBe(80.1);
    expect(comparison!.weightTo).toBe(76);
    expect(comparison!.weightDelta).toBe(-4.1);

    const sinPeso = compareProgressPhotos(media, nueva, new Map());
    expect(sinPeso!.weightFrom).toBeNull();
    expect(sinPeso!.weightDelta).toBeNull();
  });

  it("devuelve null si se compara una foto consigo misma", () => {
    expect(compareProgressPhotos(antigua, antigua)).toBeNull();
    expect(compareProgressPhotos(antigua, { ...antigua })).toBeNull();
  });
});

describe("formatWeightDelta", () => {
  it("lleva signo y coma decimal, con el menos de la app", () => {
    expect(formatWeightDelta(-4.1)).toBe("−4,1");
    expect(formatWeightDelta(1.25)).toBe("+1,3");
    expect(formatWeightDelta(0)).toBe("0,0");
    expect(formatWeightDelta(-0.04)).toBe("0,0");
  });
});

describe("photoWeightByDate", () => {
  it("se queda con el primer pesaje de cada fecha e ignora valores rotos", () => {
    const map = photoWeightByDate([
      { date: "2026-12-14", weight: 76 },
      { date: "2026-12-14", weight: 77 },
      { date: "2026-12-01", weight: Number.NaN },
    ]);
    expect(map.get("2026-12-14")).toBe(76);
    expect(map.has("2026-12-01")).toBe(false);
  });
});
