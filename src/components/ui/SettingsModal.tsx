"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  Trash2,
  Volume2,
  VolumeX,
  Download,
  RefreshCw,
  Dumbbell,
  Music,
  Briefcase,
  Database,
  BarChart3,
  Settings,
  Mic,
  Bell,
  BellOff,
  Speaker,
  Gauge,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Sparkles,
  LogOut,
  Upload,
  RotateCcw,
  Sun,
  Moon,
  Laptop,
  History as HistoryIcon,
} from "lucide-react";
import { useAppStore } from "@/lib/store";
import { haptics } from "@/lib/haptics";
import { AudioMode } from "@/lib/types";
import {
  setAudioMode as setGlobalAudioMode,
  setVoiceRate as setGlobalVoiceRate,
  speak,
} from "@/lib/audio";
import {
  APP_VERSION,
  checkOtaUpdate,
  openApkDownload,
} from "@/lib/ota-sync";
import { Capacitor } from "@capacitor/core";
import {
  canInstallUnknownApps,
  requestInstallPermission,
  startInAppUpdate,
} from "@/lib/app-updater";
import {
  getSessions,
  saveSession,
  getWeights,
  saveWeight,
  getRoutines,
  saveRoutine,
  ROUTINES_CHANGED_EVENT,
} from "@/lib/db";
import UserAvatar from "./UserAvatar";
import ChangelogList from "@/components/ui/ChangelogList";
import TrainingReminderSection from "@/components/ui/TrainingReminderSection";
import BodyHeightSection from "@/components/ui/BodyHeightSection";
import HealthConnectSection from "@/components/ui/HealthConnectSection";
import { ChangelogEntry, fetchChangelog } from "@/lib/changelog";
import {
  buildBackupPayload,
  parseBackupJson,
  backupFileName,
  mergeLastExerciseWeights,
  planRoutineRestore,
  restoreSummary,
  BackupParseError,
} from "@/lib/backup";
import { downloadBackupFile, saveBackupViaShare } from "@/lib/backup-save";
import {
  hasUnseenNews,
  markCurrentVersionSeen,
  WHATS_NEW_SEEN_EVENT,
} from "@/lib/whats-new";

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export default function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
  const {
    sessions,
    audioEnabled,
    audioMode,
    setAudioMode,
    voiceRate,
    setVoiceRate,
    toggleAudio,
    setEquipmentPreference,
    equipmentPreference,
    clearSessions,
    loadSessions,
    currentUser,
    logout,
    theme,
    setTheme,
  } = useAppStore();
  const [showResetConfirm, setShowResetConfirm] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // OTA state
  const [otaStatus, setOtaStatus] = useState<
    "idle" | "checking" | "update-found" | "downloading" | "up-to-date" | "error"
  >("idle");
  const [otaInfo, setOtaInfo] = useState<{ version: string; downloadUrl: string; serverUrl: string } | null>(null);
  const [otaError, setOtaError] = useState("");
  const [downloadProgress, setDownloadProgress] = useState<number>(0);
  const [downloadStats, setDownloadStats] = useState<{ current: string; total: string }>({
    current: "0 MB",
    total: "0 MB",
  });
  const [hasInstallPermission, setHasInstallPermission] = useState<boolean>(true);

  // Sync / Backup state
  const [syncStatus, setSyncStatus] = useState<"idle" | "syncing" | "success" | "error">("idle");
  const [syncMsg, setSyncMsg] = useState("");

  // Novedades (changelog) state
  const [changelog, setChangelog] = useState<ChangelogEntry[]>([]);
  const [changelogLoading, setChangelogLoading] = useState(false);
  const [changelogError, setChangelogError] = useState("");
  const [changelogFromCache, setChangelogFromCache] = useState(false);
  // Distintivo "Nuevas" hasta que el usuario ve la sección de Novedades.
  const [hasUnseen, setHasUnseen] = useState(false);
  const changelogSectionRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const update = () => setHasUnseen(hasUnseenNews());
    update();
    window.addEventListener(WHATS_NEW_SEEN_EVENT, update);
    return () => window.removeEventListener(WHATS_NEW_SEEN_EVENT, update);
  }, []);

  // Al asomarse la sección de Novedades (o pasar de ella), deja de ser "nueva".
  useEffect(() => {
    if (!isOpen || !hasUnseen) return;
    const node = changelogSectionRef.current;
    if (!node || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          markCurrentVersionSeen();
          setHasUnseen(false);
        }
      },
      { threshold: 0.35 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [isOpen, hasUnseen, changelog]);

  const loadChangelog = useCallback(async (force = false) => {
    setChangelogLoading(true);
    setChangelogError("");
    try {
      const { entries, cached } = await fetchChangelog({ force });
      setChangelog(entries);
      setChangelogFromCache(cached);
    } catch {
      setChangelogError("Comprueba tu conexión a Internet e inténtalo de nuevo.");
    } finally {
      setChangelogLoading(false);
    }
  }, []);

  // Se cargan al abrir Ajustes: si hay copia fresca es instantáneo y sin red.
  useEffect(() => {
    if (isOpen) loadChangelog();
  }, [isOpen, loadChangelog]);

  const handleExportBackup = async () => {
    try {
      setSyncStatus("syncing");
      setSyncMsg("Generando copia de seguridad...");
      const userSessions = await getSessions(currentUser?.id);
      const userWeights = await getWeights(currentUser?.id);
      const userRoutines = await getRoutines(currentUser?.id);
      const payload = buildBackupPayload({
        version: APP_VERSION.version,
        user: {
          id: currentUser?.id,
          username: currentUser?.username,
          email: currentUser?.email,
        },
        sessions: userSessions,
        weights: userWeights,
        lastExerciseWeights: useAppStore.getState().lastExerciseWeights,
        routines: userRoutines,
      });

      const jsonStr = JSON.stringify(payload, null, 2);
      const fileName = backupFileName(currentUser?.username, payload.exportedAt);

      // Android (APK): escribe el archivo y lo entrega al sistema con la hoja
      // nativa; el camino `Blob`+`<a download>` no existe en el WebView.
      if (Capacitor.isNativePlatform()) {
        const result = await saveBackupViaShare(fileName, jsonStr);
        if (result.cancelled) {
          setSyncStatus("idle");
          setSyncMsg("Cerraste la hoja: la copia no se ha guardado fuera de la app.");
          return;
        }
        if (!result.ok) {
          throw new Error(result.error || "No se pudo guardar la copia");
        }
        setSyncStatus("success");
        setSyncMsg("¡Copia creada! Elige dónde guardarla o con quién compartirla.");
        setTimeout(() => setSyncStatus("idle"), 4000);
        return;
      }

      // Web/PWA: descarga clásica, que en el navegador sí funciona.
      if (!downloadBackupFile(fileName, jsonStr)) {
        throw new Error("El navegador no pudo descargar el archivo");
      }
      setSyncStatus("success");
      setSyncMsg("¡Copia de seguridad descargada!");
      setTimeout(() => setSyncStatus("idle"), 4000);
    } catch (err) {
      setSyncStatus("error");
      setSyncMsg(
        err instanceof Error && err.message
          ? `Error al generar la copia: ${err.message}`
          : "Error al generar copia de seguridad.",
      );
    }
  };

  const handleImportBackup = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSyncStatus("syncing");
    setSyncMsg("Restaurando datos...");
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const text = event.target?.result as string;
        const backup = parseBackupJson(text);

        const targetUserId = currentUser?.id || "xam-seed-id";
        let sessionCount = 0;
        let weightCount = 0;

        for (const s of backup.sessions) {
          await saveSession(s, targetUserId);
          sessionCount++;
        }
        for (const w of backup.weights) {
          await saveWeight(w, targetUserId);
          weightCount++;
        }

        // Rutinas propias (F15.1): vuelven a «Mis Rutinas» sin duplicar las que
        // ya estén en este dispositivo; el resumen dice cuántas entraron.
        const existingRoutines = await getRoutines(targetUserId);
        const routinePlan = planRoutineRestore({
          incoming: backup.routines,
          existing: existingRoutines,
          ownerUserId: targetUserId,
        });
        for (const routine of routinePlan.toSave) {
          await saveRoutine(routine, targetUserId);
        }
        if (routinePlan.added > 0) {
          window.dispatchEvent(new CustomEvent(ROUTINES_CHANGED_EVENT));
        }

        // "Última marca por ejercicio": lo que ya hay en este dispositivo no se
        // pisa (puede ser más reciente); lo que falta se rellena desde el archivo.
        const merged = mergeLastExerciseWeights(
          useAppStore.getState().lastExerciseWeights,
          backup.lastExerciseWeights,
        );
        useAppStore.setState({ lastExerciseWeights: merged });

        await loadSessions();
        setSyncStatus("success");
        setSyncMsg(
          restoreSummary({
            sessions: sessionCount,
            weights: weightCount,
            routines: routinePlan.added,
            lastWeights: Object.keys(backup.lastExerciseWeights).length,
          }),
        );
        setTimeout(() => setSyncStatus("idle"), 4000);
      } catch (err) {
        setSyncStatus("error");
        setSyncMsg(
          err instanceof BackupParseError
            ? `Error: ${err.userMessage}`
            : "Error: El archivo seleccionado no es válido.",
        );
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  // Sync audio engine with store when modal opens / settings change
  useEffect(() => {
    setGlobalAudioMode(audioMode);
    setGlobalVoiceRate(voiceRate);
  }, [audioMode, voiceRate]);

  // Prevent body scroll when open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [isOpen]);

  // Detect mobile viewport
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  const handleResetHistory = async () => {
    await clearSessions();
    setShowResetConfirm(false);
    onClose();
  };



  const handleBackdropClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) onClose();
  };

  const handleSetMode = (mode: AudioMode) => {
    setAudioMode(mode);
  };

  const modeOptions: {
    value: AudioMode;
    label: string;
    icon: React.ReactNode;
    desc: string;
  }[] = [
    {
      value: "full",
      label: "Completo",
      icon: <Speaker className="w-5 h-5" />,
      desc: "Voz + pitidos",
    },
    {
      value: "voice",
      label: "Solo Voz",
      icon: <Mic className="w-5 h-5" />,
      desc: "Anuncios hablados",
    },
    {
      value: "beeps",
      label: "Solo Pitidos",
      icon: <Bell className="w-5 h-5" />,
      desc: "Tonos y vibración",
    },
    {
      value: "silent",
      label: "Silencio",
      icon: <BellOff className="w-5 h-5" />,
      desc: "Sin sonido ni voz",
    },
  ];

  if (!mounted) return null;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[9999] flex items-center justify-center p-0 md:p-4">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="absolute inset-0 bg-scrim/80 backdrop-blur-xl"
            onClick={handleBackdropClick}
            aria-hidden="true"
          />

          {/* Modal */}
          <motion.div
            initial={
              isMobile
                ? { y: "100%", opacity: 0.9 }
                : { y: 40, scale: 0.95, opacity: 0 }
            }
            animate={
              isMobile ? { y: 0, opacity: 1 } : { y: 0, scale: 1, opacity: 1 }
            }
            exit={
              isMobile
                ? { y: "100%", opacity: 0.9 }
                : { y: 40, scale: 0.95, opacity: 0 }
            }
            transition={{
              type: isMobile ? "spring" : "tween",
              stiffness: 300,
              damping: 30,
              duration: isMobile ? undefined : 0.25,
            }}
            className="relative w-full h-full md:h-auto md:max-w-app bg-white dark:bg-[#0A0B10] md:rounded-3xl shadow-2xl md:max-h-[85vh] flex flex-col overflow-hidden"
            role="dialog"
            aria-modal="true"
            aria-labelledby="settings-title"
          >
            {/* Header */}
            <div className="safe-top sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white/95 p-container-padding backdrop-blur-md dark:border-white/10 dark:bg-[#0d101a]/95">
              <div className="flex items-center gap-3">
                <Settings className="w-5 h-5 text-primary hidden md:block" />
                <h2
                  id="settings-title"
                  className="text-base font-semibold text-slate-900 dark:text-white"
                >
                  AJUSTES DEL SISTEMA
                </h2>
              </div>
              <button
                onClick={onClose}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-500 transition-colors hover:bg-slate-200 hover:text-slate-900 dark:bg-white/5 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-white cursor-pointer"
                aria-label="Cerrar ajustes"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Content */}
            <div className="p-container-padding flex-1 overflow-y-auto pb-[10vh]">
              <div className="flex flex-col gap-section-gap">
                {/* User Profile Card */}
                <section className="fx-card rounded-2xl p-4 flex items-center justify-between shadow-sm dark:shadow-lg relative overflow-hidden">
                  <div className="flex items-center gap-3.5 relative z-10">
                    <UserAvatar user={currentUser} size="lg" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-base font-bold text-slate-900 dark:text-white">
                          {currentUser?.username || "Atleta"}
                        </span>
                        <span className="whitespace-nowrap rounded-full bg-success-soft px-2 py-0.5 text-[12px] font-bold text-primary-strong">
                          CONECTADO
                        </span>
                      </div>
                      <span className="mt-0.5 block truncate text-xs text-slate-500 dark:text-zinc-400">
                        {currentUser?.email || "atleta@fortixam.com"}
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      logout();
                      onClose();
                    }}
                    className="fx-press flex h-11 flex-shrink-0 items-center gap-1.5 whitespace-nowrap rounded-xl bg-slate-100 px-3 text-[13px] font-bold text-slate-700 transition-colors hover:bg-danger/10 hover:text-danger dark:bg-white/5 dark:text-zinc-300 cursor-pointer"
                    title="Cerrar sesión"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Cerrar Sesión</span>
                  </button>
                </section>

                {/* Visual Theme */}
                <section className="flex flex-col gap-stack-gap">
                  <SectionHeader
                    icon={<Sun className="w-4 h-4" />}
                    label="Tema Visual"
                  />
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      {
                        value: "dark" as const,
                        label: "Oscuro",
                        icon: <Moon className="w-4 h-4" />,
                        desc: "Volt Pro",
                      },
                      {
                        value: "light" as const,
                        label: "Claro",
                        icon: <Sun className="w-4 h-4" />,
                        desc: "Titanium Day",
                      },
                      {
                        value: "system" as const,
                        label: "Sistema",
                        icon: <Laptop className="w-4 h-4" />,
                        desc: "Automático",
                      },
                    ].map((opt) => {
                      const isSelected = theme === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => {
                            haptics.selection();
                            setTheme(opt.value);
                          }}
                          className={`flex flex-col items-center justify-center gap-1.5 h-[76px] rounded-2xl transition-all cursor-pointer ${
                            isSelected
                              ? "border-primary bg-primary/10 text-primary shadow-sm"
                              : "border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#131626] text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                          }`}
                        >
                          <span className={isSelected ? "text-primary scale-110 transition-transform" : "text-zinc-400"}>
                            {opt.icon}
                          </span>
                          <span className="text-xs font-bold leading-none">
                            {opt.label}
                          </span>
                          <span className="text-[12px] opacity-70 leading-none">
                            {opt.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Audio */}
                <section className="flex flex-col gap-stack-gap">
                  <SectionHeader
                    icon={<Music className="w-4 h-4" />}
                    label="Audio y Sonidos"
                  />
                  <button
                    onClick={toggleAudio}
                    className={`w-full h-touch-target-min rounded-2xl flex items-center justify-between px-4 transition-all cursor-pointer ${
                      audioEnabled
                        ? "border-primary/40 bg-primary/10 shadow-sm"
                        : "border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#131626]"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {audioEnabled ? (
                        <Volume2 className="w-6 h-6 text-primary" />
                      ) : (
                        <VolumeX className="w-6 h-6 text-zinc-400" />
                      )}
                      <span className="text-sm font-bold text-slate-900 dark:text-white">
                        {audioEnabled
                          ? "Efectos y Voz Activados"
                          : "Efectos y Voz Desactivados"}
                      </span>
                    </div>
                    <div
                      className={`w-12 h-7 rounded-full p-1 transition-colors ${
                        audioEnabled
                          ? "bg-primary shadow-sm"
                          : "bg-slate-200 dark:bg-white/10"
                      }`}
                    >
                      <div
                        className={`w-5 h-5 rounded-full bg-white transition-transform ${
                          audioEnabled ? "translate-x-5" : "translate-x-0"
                        }`}
                      />
                    </div>
                  </button>

                  {/* Audio Mode Grid */}
                  <div className="grid grid-cols-2 gap-2">
                    {modeOptions.map((option) => {
                      const selected = audioMode === option.value;
                      return (
                        <button
                          key={option.value}
                          onClick={() => handleSetMode(option.value)}
                          disabled={!audioEnabled && option.value !== "silent"}
                          className={`flex flex-col items-center justify-center gap-1 h-[76px] rounded-xl transition-all cursor-pointer ${
                            selected
                              ? "border-primary bg-primary/10 text-primary shadow-sm"
                              : "border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#131626] text-slate-600 dark:text-zinc-400"
                          } ${!audioEnabled && option.value !== "silent" ? "opacity-50" : ""}`}
                        >
                          <span
                            className={
                              selected
                                ? "text-primary"
                                : "text-slate-500 dark:text-zinc-400"
                            }
                          >
                            {option.icon}
                          </span>
                          <span className="font-body-sm text-body-sm font-bold">
                            {option.label}
                          </span>
                          <span className="font-label-caps text-[12px] leading-tight text-center">
                            {option.desc}
                          </span>
                        </button>
                      );
                    })}
                  </div>

                  {/* Voice Rate */}
                  <div className="flex flex-col gap-3 fx-card rounded-2xl p-stack-gap shadow-sm dark:shadow-lg">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 text-slate-900 dark:text-white">
                        <Gauge className="w-4 h-4 text-emerald-700 dark:text-[color:var(--volt)]" />
                        <span className="text-xs font-bold">
                          Velocidad de Voz IA
                        </span>
                      </div>
                      <span className="text-xs text-emerald-700 dark:text-[color:var(--volt)] font-bold">
                        {voiceRate.toFixed(2)}x
                      </span>
                    </div>

                    {/* Speed Presets */}
                    <div className="grid grid-cols-3 gap-2">
                      {[
                        { label: "Lenta", rate: 0.80 },
                        { label: "Normal", rate: 0.92, recommended: true },
                        { label: "Rápida", rate: 1.05 },
                      ].map((preset) => {
                        const isSelected = Math.abs(voiceRate - preset.rate) < 0.04;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              setVoiceRate(preset.rate);
                              speak("Velocidad ajustada", 1.0, preset.rate); }} aria-pressed={isSelected} className={`fx-press flex h-11 items-center justify-center rounded-xl px-2 text-[13px] font-bold transition-colors cursor-pointer ${
                              isSelected
                                ? "bg-primary text-black shadow-sm"
                                : "fx-inset text-[color:var(--text-secondary)] hover:text-foreground"
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>

                    <input
                      type="range"
                      min={0.65}
                      max={1.30}
                      step={0.05}
                      value={voiceRate}
                      onChange={(e) => setVoiceRate(parseFloat(e.target.value))}
                      className="w-full accent-primary cursor-pointer"
                      disabled={
                        !audioEnabled ||
                        audioMode === "silent" ||
                        audioMode === "beeps"
                      }
                    />

                    <div className="flex justify-between items-center text-xs">
                      <span className="text-slate-400 dark:text-zinc-400">0.65x</span>
                      <button
                        type="button"
                        onClick={() =>
                          speak("Prepárate, tres, dos, uno, a entrenar", 1.0, voiceRate)
                        }
                        className="fx-press flex h-11 items-center gap-1 rounded-xl px-3 text-[13px] font-bold text-emerald-700 transition-colors hover:opacity-80 dark:text-[color:var(--volt)] cursor-pointer"
                      >
                        <Speaker className="h-4 w-4" aria-hidden="true" /> Probar Voz
                      </button>
                      <span className="text-slate-400 dark:text-zinc-400">1.30x</span>
                    </div>
                  </div>
                </section>

                {/* Equipment Preference */}
                <section className="flex flex-col gap-stack-gap">
                  <SectionHeader
                    icon={<Briefcase className="w-4 h-4" />}
                    label="Equipamiento Predeterminado"
                  />
                  <div className="flex gap-2">
                    <button
                      onClick={() => setEquipmentPreference("bodyweight")} className={`flex-1 h-12 rounded-2xl font-mono text-xs font-bold transition-all cursor-pointer ${ equipmentPreference ==="bodyweight"
                          ? "border-primary bg-primary/10 text-primary shadow-sm"
                          : "border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#131626] text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      SIN MATERIAL
                    </button>
                    <button
                      onClick={() => setEquipmentPreference("dumbbells")} className={`flex-1 h-12 rounded-2xl font-mono text-xs font-bold transition-all cursor-pointer ${ equipmentPreference ==="dumbbells"
                          ? "border-primary bg-primary/10 text-primary shadow-sm"
                          : "border-slate-200 dark:border-white/10 bg-slate-100 dark:bg-[#131626] text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                      }`}
                    >
                      MANCUERNAS
                    </button>
                  </div>
                </section>

                {/* Altura para el IMC (F12.1) */}
                <BodyHeightSection userId={currentUser?.id} />

                {/* Training reminder (F8.3) */}
                <TrainingReminderSection userId={currentUser?.id} sessions={sessions} />

                {/* Health Connect (F13.2) */}
                <HealthConnectSection userId={currentUser?.id} />

                {/* Updates */}
                <section className="flex flex-col gap-stack-gap">
                  <SectionHeader
                    icon={<Download className="w-4 h-4" />}
                    label="Actualizaciones"
                  />
                  <div className="fx-card rounded-2xl p-4 flex flex-col gap-3 shadow-sm dark:shadow-lg">
                    <div className="flex items-center justify-between text-xs text-slate-600 dark:text-zinc-400 pb-2 border-b border-slate-200 dark:border-white/10">
                      <span>Versión instalada:</span>
                      <span className="font-semibold text-emerald-700 dark:text-[color:var(--volt)] text-sm">v{APP_VERSION.version}</span>
                    </div>

                    {otaStatus === "idle" && (
                      <button
                        onClick={async () => {
                          setOtaStatus("checking");
                          setOtaError("");
                          setOtaInfo(null);
                          try {
                            const result = await checkOtaUpdate();
                            setOtaInfo({
                              version: result.latestVersion,
                              downloadUrl: result.downloadUrl,
                              serverUrl: result.serverUrl,
                            });
                            if (result.hasUpdate) {
                              const canInst = await canInstallUnknownApps();
                              setHasInstallPermission(canInst);
                              setOtaStatus("update-found");
                            } else {
                              setOtaStatus("up-to-date");
                            }
                          } catch (err: unknown) {
                            setOtaStatus("error");
                            const msg = err instanceof Error ? err.message : "No se pudo contactar con el servidor";
                            setOtaError(msg);
                          }
                        }}
                        className="w-full h-12 bg-primary hover:bg-[#E7FF77] hover:text-[color:var(--volt-ink)] text-black font-bold text-xs rounded-2xl flex items-center justify-center gap-2 transition-all shadow-sm border-primary cursor-pointer"
                      >
                        <RefreshCw className="w-4 h-4" />
                        Comprobar Actualizaciones
                      </button>
                    )}

                    {otaStatus === "checking" && (
                      <div className="w-full h-12 bg-slate-100 dark:bg-[#131626] border-[color:var(--volt)]/30 rounded-2xl flex items-center justify-center gap-3 text-emerald-700 dark:text-[color:var(--volt)] font-bold text-xs">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>Buscando actualizaciones...</span>
                      </div>
                    )}

                    {otaStatus === "update-found" && otaInfo && (
                      <div className="bg-white fx-surface border-emerald-500/40 rounded-2xl p-4 flex flex-col gap-3 shadow-sm dark:shadow-lg">
                        <div className="flex items-center gap-2 text-primary-strong font-semibold text-sm">
                          <Sparkles className="w-5 h-5" />
                          <span>¡Nueva versión v{otaInfo.version} lista!</span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-zinc-400">
                          Servidor: <strong className="text-slate-900 dark:text-white">{otaInfo.serverUrl}</strong>
                        </p>

                        {!hasInstallPermission && (
                          <div className="bg-warning-soft border-amber-500/30 rounded-xl p-3 flex flex-col gap-2">
                            <div className="flex items-center gap-2 text-amber-700 dark:text-amber-400 text-xs font-bold">
                              <AlertTriangle className="w-4 h-4" />
                              <span>Permiso para autoinstalar</span>
                            </div>
                            <p className="text-[13px] text-slate-700 dark:text-zinc-300">
                              Para instalar sin salir al navegador, activa el permiso de &ldquo;Instalar apps desconocidas&rdquo; para FORTIXAM (solo se hace una vez).
                            </p>
                            <button
                              onClick={async () => {
                                await requestInstallPermission();
                                setTimeout(async () => {
                                  const ok = await canInstallUnknownApps();
                                  setHasInstallPermission(ok);
                                }, 1500);
                              }}
                              className="h-8 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-lg flex items-center justify-center gap-1.5 cursor-pointer shadow-sm"
                            >
                              <span>Conceder permiso en Ajustes</span>
                            </button>
                          </div>
                        )}

                        <button
                          onClick={async () => {
                            setOtaStatus("downloading");
                            setDownloadProgress(0);
                            setDownloadStats({ current: "0 MB", total: "..." });

                            const formatMb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

                            const result = await startInAppUpdate(otaInfo.downloadUrl, (progress) => {
                              if (progress.percent >= 0) {
                                setDownloadProgress(progress.percent);
                              }
                              if (progress.totalBytes > 0) {
                                setDownloadStats({
                                  current: formatMb(progress.bytesDownloaded),
                                  total: formatMb(progress.totalBytes),
                                });
                              }
                            });

                            if (!result.success) {
                              setOtaStatus("error");
                              setOtaError(result.error || "Fallo en la descarga interna. Puedes descargar desde el navegador.");
                            }
                          }}
                          className="w-full h-12 bg-primary hover:bg-[#E7FF77] hover:text-[color:var(--volt-ink)] text-black font-bold text-xs rounded-2xl flex items-center justify-center gap-2 shadow-sm border-primary  transition-all cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                          Descargar e Instalar v{otaInfo.version}
                        </button>

                        <div className="flex items-center justify-between pt-1">
                          <button
                            onClick={() => openApkDownload(otaInfo.downloadUrl)}
                            className="text-[13px] text-emerald-700 dark:text-[color:var(--volt)] underline hover:text-slate-900 dark:hover:text-white"
                          >
                            Descarga clásica (navegador)
                          </button>
                          <button
                            onClick={() => setOtaStatus("idle")}
                            className="text-[13px] text-slate-500 dark:text-zinc-400 underline hover:text-slate-900 dark:hover:text-white"
                          >
                            Cancelar
                          </button>
                        </div>
                      </div>
                    )}

                    {otaStatus === "downloading" && otaInfo && (
                      <div className="bg-white fx-surface border-2 border-primary/50 rounded-2xl p-4 flex flex-col gap-3.5 shadow-sm dark:shadow-lg">
                        <div className="flex items-center justify-between text-slate-900 dark:text-white text-xs font-bold">
                          <span className="flex items-center gap-2 text-primary font-bold">
                            <Loader2 className="w-4 h-4 animate-spin" />
                            {downloadProgress >= 100
                              ? "¡Descargado! Abriendo instalador..."
                              : `Descargando v${otaInfo.version}...`}
                          </span>
                          <span className="text-emerald-700 dark:text-[color:var(--volt)]">{downloadProgress}%</span>
                        </div>

                        <div className="w-full bg-slate-200 dark:bg-black/50 rounded-full h-3.5 border-slate-300 dark:border-white/10 overflow-hidden p-0.5">
                          <div
                            className="bg-primary h-full rounded-full transition-all duration-200 shadow-sm"
                            style={{ width: `${Math.max(5, Math.min(100, downloadProgress))}%` }}
                          />
                        </div>

                        <div className="flex items-center justify-between text-[13px] text-slate-600 dark:text-zinc-400">
                          <span>{downloadStats.current} / {downloadStats.total}</span>
                          <span className="text-slate-400 dark:text-zinc-400">No cierres la app</span>
                        </div>
                      </div>
                    )}

                    {otaStatus === "up-to-date" && otaInfo && (
                      <div className="bg-white fx-surface border-primary/30 rounded-2xl p-4 flex flex-col items-center gap-2 text-center shadow-sm dark:shadow-lg">
                        <CheckCircle2 className="w-6 h-6 text-primary" />
                        <span className="font-bold text-slate-900 dark:text-white text-xs">Tu aplicación está al día (v{APP_VERSION.version})</span>
                        <p className="text-[13px] text-slate-600 dark:text-zinc-400">
                          Última versión en servidor: <strong className="text-slate-900 dark:text-white">v{otaInfo.version}</strong>
                        </p>
                        <button
                          onClick={() => setOtaStatus("idle")}
                          className="text-xs text-emerald-700 dark:text-[color:var(--volt)] underline mt-1"
                        >
                          Comprobar de nuevo
                        </button>
                      </div>
                    )}

                    {otaStatus === "error" && (
                      <div className="bg-danger-soft border-error/30 rounded-2xl p-4 flex flex-col gap-2">
                        <div className="flex items-center gap-2 text-red-400 font-bold text-sm">
                          <AlertTriangle className="w-5 h-5" />
                          <span>No se pudo comprobar</span>
                        </div>
                        <p className="text-xs text-zinc-400">{otaError}</p>
                        <button
                          onClick={() => setOtaStatus("idle")}
                          className="w-full h-10 mt-1 bg-inset hover:bg-inset-strong text-white font-bold rounded-xl flex items-center justify-center gap-2 text-xs transition-all cursor-pointer"
                        >
                          <RefreshCw className="w-4 h-4" />
                          Reintentar
                        </button>
                      </div>
                    )}

                    <p className="text-[13px] text-zinc-400 text-center">
                      Actualizaciones automáticas y seguras a nivel global.
                    </p>
                  </div>
                </section>

                {/* Novedades (changelog) */}
                <section
                  ref={changelogSectionRef}
                  className="flex flex-col gap-stack-gap"
                >
                  <div className="flex items-center justify-between gap-2">
                    <SectionHeader
                      icon={<HistoryIcon className="w-4 h-4" />}
                      label="Novedades"
                    />
                    {hasUnseen && (
                      <span className="rounded-full bg-primary/15 px-2 py-0.5 text-xs font-semibold text-primary">
                        Nuevas
                      </span>
                    )}
                  </div>
                  <ChangelogList
                    entries={changelog}
                    loading={changelogLoading && changelog.length === 0}
                    error={changelogError}
                    fromCache={changelogFromCache}
                    onRetry={() => loadChangelog(true)}
                  />
                </section>

                {/* Local Backup and Restore */}
                <section className="flex flex-col gap-stack-gap">
                  <SectionHeader
                    icon={<Database className="w-4 h-4" />}
                    label="Copias de Seguridad Locales"
                  />
                  <div className="fx-card rounded-xl p-4 flex flex-col gap-3 shadow-sm">
                    <p className="text-xs text-slate-600 dark:text-zinc-400">
                      Guarda o restaura tus entrenamientos y pesos directamente en un archivo <strong className="text-slate-900 dark:text-white">.json</strong> en tu móvil.
                    </p>

                    <button
                      disabled={syncStatus === "syncing"}
                      onClick={handleExportBackup}
                      className="w-full h-12 bg-slate-50 dark:bg-[#181d2e] border-primary/30 rounded-xl flex items-center justify-center gap-2 hover:bg-primary/10 transition-all text-primary-strong cursor-pointer"
                    >
                      <Download className="w-5 h-5" />
                      <span className="font-bold text-sm">
                        {syncStatus === "syncing" ? "Generando copia..." : "Exportar Copia de Seguridad (JSON)"}
                      </span>
                    </button>

                    <label className="w-full h-12 bg-slate-50 dark:bg-[#181d2e] rounded-xl flex items-center justify-center gap-2 text-slate-800 dark:text-white hover:bg-slate-100 dark:hover:bg-white/5 transition-all cursor-pointer">
                      <Upload className="w-4 h-4 text-primary" />
                      <span className="text-sm font-semibold">Restaurar Copia de Seguridad</span>
                      <input
                        type="file"
                        accept=".json"
                        onChange={handleImportBackup}
                        className="hidden"
                      />
                    </label>
                    
                    {syncMsg && (
                      <p className={`text-xs text-center font-bold ${syncStatus === "error" ? "text-danger" : "text-primary"}`}>
                        {syncMsg}
                      </p>
                    )}
                  </div>
                </section>

                {/* Reset Section */}
                <section className="flex flex-col gap-stack-gap">
                  <SectionHeader
                    icon={<RotateCcw className="w-4 h-4" />}
                    label="Zona de Peligro"
                  />
                  <div className="bg-white dark:bg-[#131626] border-red-500/20 rounded-2xl p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs font-bold text-danger block">
                          Restablecer Historial
                        </span>
                        <span className="text-[13px] text-slate-500 dark:text-zinc-400">
                          Borra todas las sesiones locales de entrenamiento
                        </span>
                      </div>
                    </div>

                    {!showResetConfirm ? (
                      <button
                        onClick={() => setShowResetConfirm(true)}
                        className="fx-press mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-50 text-danger transition-colors hover:bg-danger/10 dark:bg-[#181d2e] border-red-500/20 cursor-pointer"
                      >
                        <Trash2 className="h-4 w-4" />
                        <span className="text-[13px] font-bold">Borrar todos los datos locales</span>
                      </button>
                    ) : (
                      <div className="bg-danger-soft border-error/20 rounded-lg p-3 mt-2">
                        <p className="text-xs text-danger mb-3 text-center">¿Seguro? Se perderán tus entrenamientos en este dispositivo.</p>
                        <div className="flex gap-2">
                          <button onClick={() => setShowResetConfirm(false)} className="flex h-11 flex-1 items-center justify-center rounded-xl bg-slate-100 text-[13px] font-bold text-slate-700 dark:bg-[#131626] dark:text-white cursor-pointer">Cancelar</button>
                          <button onClick={handleResetHistory} className="flex h-11 flex-1 items-center justify-center rounded-xl bg-red-500 text-[13px] font-bold text-white hover:bg-red-600 cursor-pointer">Sí, borrar</button>
                        </div>
                      </div>
                    )}
                  </div>
                </section>

                {/* Stats */}
                <section className="flex flex-col gap-stack-gap">
                  <SectionHeader
                    icon={<BarChart3 className="w-4 h-4" />}
                    label="Información y Estadísticas"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="bg-white fx-surface border-[color:var(--volt)]/20 rounded-2xl p-4 text-center shadow-sm dark:shadow-lg">
                      <Dumbbell className="w-6 h-6 text-emerald-700 dark:text-[color:var(--volt)] mx-auto mb-2" />
                      <span className="fx-num text-2xl font-semibold text-slate-900 dark:text-white block">
                        {sessions.length}
                      </span>
                      <p className="text-[12px] font-bold text-emerald-700 dark:text-[color:var(--volt)] mt-1">
                        ENTRENAMIENTOS
                      </p>
                    </div>
                    <div className="bg-white fx-surface border-primary/20 rounded-2xl p-4 text-center shadow-sm dark:shadow-lg">
                      <Sparkles className="w-6 h-6 text-primary mx-auto mb-2" />
                      <span className="fx-num text-2xl font-semibold text-slate-900 dark:text-white block">
                        v{APP_VERSION.version}
                      </span>
                      <p className="text-[12px] font-bold text-primary mt-1">
                        VERSIÓN ACTUAL
                      </p>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body
  );
}

function SectionHeader({
  icon,
  label,
}: {
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2 text-slate-500 dark:text-zinc-400 mb-1">
      <span className="text-primary">{icon}</span>
      <h3 className="text-xs font-bold text-slate-900 dark:text-white">
        {label}
      </h3>
    </div>
  );
}
