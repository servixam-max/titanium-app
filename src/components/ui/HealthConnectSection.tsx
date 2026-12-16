"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, HeartPulse, Loader2 } from "lucide-react";
import { haptics } from "@/lib/haptics";
import {
  consultarSaludConnect,
  healthConnectSupported,
  loadHealthConnectSetting,
  pedirPermisoSalud,
  saveHealthConnectSetting,
  type EstadoSalud,
} from "@/lib/health-connect";

interface HealthConnectSectionProps {
  userId?: string | null;
}

type Aviso = { tone: "ok" | "error"; text: string } | null;

/**
 * Interruptor de Health Connect (F13.2), apagado por defecto.
 *
 * No se enciende hasta que Android concede el permiso de escritura de verdad.
 * Si se deniega, se explica en claro y el interruptor vuelve a apagado; si el
 * permiso se revoca después desde Health Connect, al abrir Ajustes se detecta y
 * se apaga solo. La app sigue funcionando exactamente igual en ambos casos.
 */
export default function HealthConnectSection({ userId }: HealthConnectSectionProps) {
  const [nativo, setNativo] = useState(false);
  const [encendido, setEncendido] = useState(false);
  const [estado, setEstado] = useState<EstadoSalud | null>(null);
  const [consultando, setConsultando] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState<Aviso>(null);

  useEffect(() => {
    const soportado = healthConnectSupported();
    setNativo(soportado);
    setEncendido(loadHealthConnectSetting(userId));
    if (!soportado) {
      setConsultando(false);
      return;
    }

    let cancelado = false;
    (async () => {
      const actual = await consultarSaludConnect();
      if (cancelado) return;
      setEstado(actual);

      // El permiso se puede quitar desde Health Connect en cualquier momento.
      if (loadHealthConnectSetting(userId) && !actual.granted) {
        saveHealthConnectSetting(userId, false);
        setEncendido(false);
        setAviso({
          tone: "error",
          text: "Health Connect ya no tiene el permiso de FORTIXAM, así que el envío queda apagado. Puedes volver a activarlo cuando quieras.",
        });
      }
      setConsultando(false);
    })();

    return () => {
      cancelado = true;
    };
  }, [userId]);

  const alternar = useCallback(async () => {
    if (!nativo || ocupado || consultando) return;
    setOcupado(true);
    setAviso(null);
    haptics.selection();

    try {
      if (encendido) {
        saveHealthConnectSetting(userId, false);
        setEncendido(false);
        setAviso({ tone: "ok", text: "Apagado: los próximos entrenos no se enviarán a Health Connect." });
        return;
      }

      if (!estado?.available) {
        setAviso({
          tone: "error",
          text: "Este móvil no tiene Health Connect disponible. Necesita Android 14 o la app Health Connect instalada.",
        });
        return;
      }

      const concedido = await pedirPermisoSalud();
      if (!concedido) {
        saveHealthConnectSetting(userId, false);
        setEncendido(false);
        setAviso({
          tone: "error",
          text: "Sin permiso no se escribe nada. Puedes concederlo en Health Connect → Permisos de apps → FORTIXAM.",
        });
        return;
      }

      saveHealthConnectSetting(userId, true);
      setEncendido(true);
      setEstado({ ...estado, granted: true });
      setAviso({
        tone: "ok",
        text: "Encendido: cada entreno terminado se guardará en Health Connect con sus calorías estimadas.",
      });
    } finally {
      setOcupado(false);
    }
  }, [consultando, encendido, estado, nativo, ocupado, userId]);

  const activo = nativo && encendido;

  return (
    <section className="flex flex-col gap-stack-gap" data-testid="health-connect">
      <div className="flex items-center gap-2 text-slate-500 dark:text-zinc-400 mb-1">
        <span className="text-primary">
          <HeartPulse className="w-4 h-4" aria-hidden="true" />
        </span>
        <h3 className="text-xs font-bold text-slate-900 dark:text-white">Salud</h3>
      </div>

      <div className="fx-card rounded-2xl p-4 flex flex-col gap-3 shadow-sm dark:shadow-lg">
        <button
          type="button"
          role="switch"
          aria-checked={activo}
          aria-label="Guardar entrenos en Health Connect"
          onClick={alternar}
          disabled={!nativo || ocupado || consultando}
          className={`w-full min-h-touch-target-min rounded-2xl flex items-center justify-between gap-3 px-4 py-2.5 transition-all ${
            nativo ? "cursor-pointer" : "cursor-not-allowed opacity-70"
          } ${
            activo
              ? "border-primary/40 bg-primary/10 shadow-sm"
              : "border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#131626]"
          }`}
        >
          <div className="flex items-center gap-3">
            <HeartPulse
              className={`w-6 h-6 ${activo ? "text-primary" : "text-zinc-400"}`}
              aria-hidden="true"
            />
            <span className="text-left">
              <span className="block text-sm font-bold text-slate-900 dark:text-white">
                {activo ? "Health Connect activado" : "Health Connect apagado"}
              </span>
              <span className="block text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                {activo
                  ? "Los entrenos se guardan al terminar"
                  : "Tus entrenos se quedan solo en FORTIXAM"}
              </span>
            </span>
          </div>

          <span
            className={`w-12 h-7 rounded-full p-1 transition-colors shrink-0 ${
              activo ? "bg-primary shadow-sm" : "bg-slate-200 dark:bg-white/10"
            }`}
            aria-hidden="true"
          >
            <span
              className={`flex items-center justify-center w-5 h-5 rounded-full bg-white transition-transform ${
                activo ? "translate-x-5" : "translate-x-0"
              }`}
            >
              {(ocupado || consultando) && (
                <Loader2 className="w-3 h-3 text-primary animate-spin" />
              )}
            </span>
          </span>
        </button>

        <p className="text-xs text-slate-600 dark:text-zinc-300">
          Al terminar un entreno se guarda en Health Connect el tipo de ejercicio, la hora de
          inicio y fin y las calorías estimadas. FORTIXAM no lee datos de salud ni envía nada
          fuera del móvil.
        </p>

        {!nativo && (
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Health Connect solo está disponible en la app instalada en Android.
          </p>
        )}

        {nativo && estado && !estado.available && (
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            No se ha encontrado Health Connect en este móvil. Necesita Android 14 o la app
            Health Connect instalada; el resto de FORTIXAM funciona igual.
          </p>
        )}

        {aviso && (
          <p
            role="status"
            data-tone={aviso.tone}
            className={`flex items-start gap-2 text-xs font-bold ${
              aviso.tone === "ok" ? "text-primary" : "text-danger"
            }`}
          >
            {aviso.tone === "ok" ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            )}
            <span>{aviso.text}</span>
          </p>
        )}
      </div>
    </section>
  );
}
