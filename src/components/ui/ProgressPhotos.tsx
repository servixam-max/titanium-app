"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { ArrowLeftRight, Camera, HardDrive, ImagePlus, Trash2 } from "lucide-react";
import { haptics } from "@/lib/haptics";
import { compressPhotoFile, type CompressedPhoto } from "@/lib/photo-compress";
import {
  compareProgressPhotos,
  defaultComparisonIds,
  deleteProgressPhoto,
  formatPhotoBytes,
  formatPhotoDate,
  formatWeightDelta,
  isValidIsoDate,
  listProgressPhotos,
  MAX_PHOTO_WEIGHT_KG,
  MIN_PHOTO_WEIGHT_KG,
  photoWeightByDate,
  progressPhotoStorage,
  saveProgressPhoto,
  todayIso,
  type ProgressPhoto,
} from "@/lib/progress-photos";
import { formatKg } from "@/lib/weight-trend";

interface ProgressPhotosProps {
  userId?: string | null;
  weights?: Array<{ date: string; weight: number }>;
}

function weightLabel(
  photo: ProgressPhoto,
  byDate: Map<string, number>,
): string {
  const value = photo.weightKg ?? byDate.get(photo.date);
  return value !== undefined && value !== null ? `${formatKg(value)} kg` : "Sin pesaje";
}

/**
 * Fotos de progreso con comparador (F13.4).
 *
 * Una foto por fecha, guardada en el dispositivo y comprimida antes de
 * escribirla. El comparador pone la más antigua y la más reciente lado a lado
 * con la diferencia de peso; las dos fechas se pueden cambiar desde la propia
 * tarjeta. La cámara solo se abre al tocar «Hacer foto» (el `<input capture>`
 * lanza la app de cámara del sistema, sin pedir permisos a FORTIXAM).
 */
export default function ProgressPhotos({ userId, weights = [] }: ProgressPhotosProps) {
  const [photos, setPhotos] = useState<ProgressPhoto[]>([]);
  const [storageBytes, setStorageBytes] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<CompressedPhoto | null>(null);
  const [date, setDate] = useState(() => todayIso());
  const [weightInput, setWeightInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [selection, setSelection] = useState<[string | null, string | null]>([null, null]);
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null);

  const cameraInput = useRef<HTMLInputElement | null>(null);
  const galleryInput = useRef<HTMLInputElement | null>(null);

  const byDate = useMemo(() => photoWeightByDate(weights), [weights]);

  const reload = useCallback(async () => {
    const list = await listProgressPhotos(userId);
    const storage = await progressPhotoStorage(userId);
    setPhotos(list);
    setStorageBytes(storage.bytes);
    setSelection(([left, right]) => {
      const ids = new Set(list.map((photo) => photo.id));
      const validLeft = left && ids.has(left) ? left : null;
      const validRight = right && ids.has(right) ? right : null;
      if (validLeft && validRight && validLeft !== validRight) {
        return [validLeft, validRight];
      }
      return defaultComparisonIds(list);
    });
  }, [userId]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    reload()
      .catch((err) => {
        console.error("Error cargando las fotos de progreso:", err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reload]);

  const photosById = useMemo(
    () => new Map(photos.map((photo) => [photo.id, photo])),
    [photos],
  );

  const comparison = useMemo(() => {
    const left = selection[0] ? photosById.get(selection[0]) : undefined;
    const right = selection[1] ? photosById.get(selection[1]) : undefined;
    if (!left || !right) return null;
    return compareProgressPhotos(left, right, byDate);
  }, [selection, photosById, byDate]);

  const openPicker = (target: "camera" | "gallery") => {
    haptics.light();
    setError(null);
    setStatus(null);
    if (target === "camera") cameraInput.current?.click();
    else galleryInput.current?.click();
  };

  const handleFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0] ?? null;
    // Permite volver a elegir el mismo archivo si el usuario se arrepiente.
    event.target.value = "";
    if (!file) return;

    setError(null);
    setStatus(null);
    setBusy(true);
    try {
      const compressed = await compressPhotoFile(file);
      const defaultDate = todayIso();
      setPending(compressed);
      setDate(defaultDate);
      const known = byDate.get(defaultDate);
      setWeightInput(known !== undefined ? String(known) : "");
      haptics.tick();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo preparar la foto.");
    } finally {
      setBusy(false);
    }
  };

  const handleDateChange = (value: string) => {
    setDate(value);
    setError(null);
    const known = byDate.get(value);
    setWeightInput(known !== undefined ? String(known) : "");
  };

  const cancelPending = () => {
    setPending(null);
    setError(null);
    haptics.tick();
  };

  const savePending = async () => {
    if (!pending) return;
    if (!isValidIsoDate(date)) {
      setError("Pon una fecha válida para la foto.");
      return;
    }
    if (date > todayIso()) {
      setError("La foto no puede ser de una fecha futura.");
      return;
    }

    const parsedWeight =
      weightInput.trim() === "" ? null : Number(weightInput.replace(",", "."));
    if (
      parsedWeight !== null &&
      (!Number.isFinite(parsedWeight) ||
        parsedWeight < MIN_PHOTO_WEIGHT_KG ||
        parsedWeight > MAX_PHOTO_WEIGHT_KG)
    ) {
      setError(`El peso debe estar entre ${MIN_PHOTO_WEIGHT_KG} y ${MAX_PHOTO_WEIGHT_KG} kg.`);
      return;
    }

    setBusy(true);
    setError(null);
    try {
      const { replaced } = await saveProgressPhoto({
        ownerUserId: userId,
        date,
        dataUrl: pending.dataUrl,
        width: pending.width,
        height: pending.height,
        bytes: pending.bytes,
        weightKg: parsedWeight,
      });
      setPending(null);
      setStatus(
        replaced ? "Foto de ese día sustituida." : "Foto guardada en este dispositivo.",
      );
      haptics.success();
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo guardar la foto.");
    } finally {
      setBusy(false);
    }
  };

  const removePhoto = async (id: string) => {
    haptics.tick();
    try {
      await deleteProgressPhoto(id);
      setDeleteTarget(null);
      setStatus("Foto borrada. El espacio vuelve a estar libre.");
      await reload();
    } catch (err) {
      console.error("Error borrando la foto:", err);
      setError("No se pudo borrar la foto.");
    }
  };

  const setSlot = (slot: 0 | 1, id: string) => {
    setSelection(([left, right]) => (slot === 0 ? [id, right] : [left, id]));
  };

  const daysLabel = comparison
    ? comparison.days === 1
      ? "1 día"
      : `${comparison.days} días`
    : "";

  return (
    <section
      data-testid="progress-photos"
      className="fx-card rounded-3xl p-5 shadow-sm dark:shadow-2xl"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-[13px] font-bold text-foreground">
            <Camera className="w-4 h-4 text-primary" aria-hidden="true" />
            Fotos de progreso
          </h2>
          <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--text-tertiary)]">
            El peso dice una parte; la foto, la otra.
          </p>
        </div>
      </div>

      {photos.length > 0 && (
        <p className="mt-1 flex items-center gap-1.5 text-[12px] text-[color:var(--text-tertiary)]">
          <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
          {photos.length === 1 ? "1 foto" : `${photos.length} fotos`} ·{" "}
          {formatPhotoBytes(storageBytes)} en este dispositivo
        </p>
      )}

      {loading && (
        <p className="mt-3 text-[13px] text-[color:var(--text-tertiary)]">
          Cargando tus fotos…
        </p>
      )}

      {!loading && photos.length === 0 && (
        <div className="mt-3">
          <p className="text-[13px] font-semibold text-foreground">Aún no hay fotos</p>
          <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--text-tertiary)]">
            Hazte una foto de frente, con la misma luz y a la misma hora. Con dos fechas
            verás el cambio que la báscula no cuenta.
          </p>
        </div>
      )}

      {!loading && photos.length === 1 && (
        <p className="mt-3 text-[13px] font-semibold text-foreground">
          Añade otra fecha para ver el comparador.
        </p>
      )}

      {comparison && (
        <>
          <div data-testid="photo-compare" className="mt-4 grid grid-cols-2 gap-2.5">
            {([0, 1] as const).map((slot) => {
              const selectedId = selection[slot];
              const photo = selectedId ? photosById.get(selectedId) : undefined;
              const otherId = selection[slot === 0 ? 1 : 0];
              return (
                <div key={slot} className="min-w-0">
                  <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-[var(--fx-inset)]">
                    {photo ? (
                      <img
                        src={photo.dataUrl}
                        alt={`Foto del ${formatPhotoDate(photo.date)}`}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <span className="flex h-full items-center justify-center px-2 text-center text-[12px] text-[color:var(--text-tertiary)]">
                        Sin foto
                      </span>
                    )}
                  </div>
                  <select
                    aria-label={slot === 0 ? "Fecha de la foto izquierda" : "Fecha de la foto derecha"}
                    value={selectedId ?? ""}
                    onChange={(event) => setSlot(slot, event.target.value)}
                    className="mt-2 h-12 w-full rounded-xl bg-[var(--fx-inset)] px-2 text-base text-foreground outline-none focus:ring-2 focus:ring-primary/40"
                  >
                    {photos.map((option) => (
                      <option key={option.id} value={option.id} disabled={option.id === otherId}>
                        {formatPhotoDate(option.date)}
                      </option>
                    ))}
                  </select>
                  <p className="mt-1 text-[12px] font-semibold text-[color:var(--text-tertiary)]">
                    {photo ? weightLabel(photo, byDate) : "—"}
                  </p>
                </div>
              );
            })}
          </div>

          <div
            data-testid="photo-delta"
            className="mt-3 flex items-start gap-2 rounded-xl bg-[var(--fx-inset)] px-3 py-2.5"
          >
            <ArrowLeftRight className="mt-0.5 w-4 h-4 shrink-0 text-primary-strong" aria-hidden="true" />
            <div className="min-w-0">
              {comparison.weightDelta !== null ? (
                <p className="text-[13px] font-semibold text-foreground">
                  {formatWeightDelta(comparison.weightDelta)} kg en {daysLabel}
                </p>
              ) : (
                <p className="text-[13px] font-semibold text-foreground">
                  {formatPhotoDate(comparison.earlier.date)} → {formatPhotoDate(comparison.later.date)}
                </p>
              )}
              <p className="mt-0.5 text-[12px] text-[color:var(--text-tertiary)]">
                {comparison.weightFrom !== null && comparison.weightTo !== null
                  ? `${formatKg(comparison.weightFrom)} → ${formatKg(comparison.weightTo)} kg`
                  : "Sin pesaje en esas fechas: la foto ya cuenta el cambio."}
              </p>
            </div>
          </div>
        </>
      )}

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => openPicker("camera")}
          disabled={busy}
          className="flex h-12 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-bold text-black transition-all active:scale-95 disabled:opacity-60"
        >
          <Camera className="w-4 h-4" aria-hidden="true" />
          Hacer foto
        </button>
        <button
          type="button"
          onClick={() => openPicker("gallery")}
          disabled={busy}
          className="flex h-12 items-center justify-center gap-2 rounded-xl bg-[var(--fx-inset)] text-sm font-semibold text-foreground transition-all active:scale-95 disabled:opacity-60"
        >
          <ImagePlus className="w-4 h-4" aria-hidden="true" />
          Galería
        </button>
      </div>

      <input
        ref={cameraInput}
        data-testid="photo-input-camera"
        type="file"
        accept="image/*"
        capture="environment"
        aria-label="Hacer una foto con la cámara"
        className="sr-only"
        onChange={handleFile}
      />
      <input
        ref={galleryInput}
        data-testid="photo-input-gallery"
        type="file"
        accept="image/*"
        aria-label="Elegir una foto de la galería"
        className="sr-only"
        onChange={handleFile}
      />

      {busy && !pending && (
        <p aria-live="polite" className="mt-2 text-[12px] text-[color:var(--text-tertiary)]">
          Preparando la foto…
        </p>
      )}

      {pending && (
        <div
          data-testid="photo-pending"
          className="mt-4 rounded-2xl bg-[var(--fx-inset)] p-3"
        >
          <div className="flex items-start gap-3">
            <img
              src={pending.dataUrl}
              alt="Vista previa de la foto"
              className="h-32 w-24 shrink-0 rounded-xl object-cover"
            />
            <div className="min-w-0 flex-1">
              <p className="text-[13px] font-semibold text-foreground">Foto lista</p>
              <p className="mt-0.5 text-[12px] text-[color:var(--text-tertiary)]">
                {pending.width} × {pending.height} px · {formatPhotoBytes(pending.bytes)}
              </p>
              <p className="mt-1 text-[12px] leading-relaxed text-[color:var(--text-tertiary)]">
                Comprimida en el móvil. No se sube a ningún servidor.
              </p>
            </div>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2">
            <div className="min-w-0">
              <label
                htmlFor="photo-date"
                className="block text-[12px] font-semibold text-[color:var(--text-tertiary)]"
              >
                Fecha de la foto
              </label>
              <input
                id="photo-date"
                type="date"
                value={date}
                max={todayIso()}
                onChange={(event) => handleDateChange(event.target.value)}
                className="mt-1 h-12 w-full rounded-xl bg-[var(--fx-card)] px-2 text-base text-foreground outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
            <div className="min-w-0">
              <label
                htmlFor="photo-weight"
                className="block text-[12px] font-semibold text-[color:var(--text-tertiary)]"
              >
                Peso de ese día
              </label>
              <input
                id="photo-weight"
                type="number"
                inputMode="decimal"
                step="0.1"
                min={MIN_PHOTO_WEIGHT_KG}
                max={MAX_PHOTO_WEIGHT_KG}
                placeholder="Opcional"
                value={weightInput}
                onChange={(event) => {
                  setWeightInput(event.target.value);
                  setError(null);
                }}
                className="mt-1 h-12 w-full rounded-xl bg-[var(--fx-card)] px-2 text-base text-foreground outline-none focus:ring-2 focus:ring-primary/40"
              />
            </div>
          </div>

          <div className="mt-2 grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={cancelPending}
              disabled={busy}
              className="h-12 rounded-xl bg-[var(--fx-card)] text-sm font-semibold text-foreground transition-all active:scale-95 disabled:opacity-60"
            >
              Descartar
            </button>
            <button
              type="button"
              onClick={savePending}
              disabled={busy}
              className="h-12 rounded-xl bg-primary text-sm font-bold text-black transition-all active:scale-95 disabled:opacity-60"
            >
              {busy ? "Guardando…" : "Guardar foto"}
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-2 text-[12px] font-semibold text-danger">
          {error}
        </p>
      )}
      {status && !error && (
        <p role="status" className="mt-2 text-[12px] font-semibold text-primary-strong">
          {status}
        </p>
      )}

      {photos.length > 0 && (
        <div
          data-testid="photo-gallery"
          className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3"
        >
          {photos.map((photo) => (
            <div key={photo.id} className="min-w-0 rounded-2xl bg-[var(--fx-inset)] p-2">
              <div className="relative aspect-[3/4] overflow-hidden rounded-xl">
                <img
                  src={photo.dataUrl}
                  alt={`Foto del ${formatPhotoDate(photo.date)}`}
                  loading="lazy"
                  className="h-full w-full object-cover"
                />
              </div>
              <p className="mt-1.5 truncate text-[12px] font-semibold text-foreground">
                {formatPhotoDate(photo.date)}
              </p>
              <p className="text-[12px] text-[color:var(--text-tertiary)]">
                {weightLabel(photo, byDate)}
              </p>
              {deleteTarget === photo.id ? (
                <div className="mt-1 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(null)}
                    className="h-12 flex-1 rounded-lg bg-[var(--fx-inset)] text-[12px] font-semibold text-foreground"
                  >
                    No
                  </button>
                  <button
                    type="button"
                    onClick={() => removePhoto(photo.id)}
                    className="h-12 flex-1 rounded-lg bg-danger-soft text-[12px] font-bold text-danger"
                  >
                    Borrar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    haptics.light();
                    setDeleteTarget(photo.id);
                  }}
                  aria-label={`Borrar foto del ${formatPhotoDate(photo.date)}`}
                  className="mt-1 flex h-12 w-full items-center justify-center gap-1.5 rounded-lg text-[12px] font-semibold text-[color:var(--text-tertiary)] transition-colors hover:text-danger"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Borrar
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
