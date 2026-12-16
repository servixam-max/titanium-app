"use client";

import UserAvatar from "@/components/ui/UserAvatar";
import { useState, useEffect, useMemo, useCallback } from "react";
import { useRouter } from "next/navigation";
import {
  CheckCircle2,
  Flame,
  ChevronDown,
  ChevronUp,
  Clock,
  Dumbbell,
  Trash2,
  Search,
  Zap,
  Layers,
  ArrowRight,
  NotebookPen,
  Check,
  FileSpreadsheet,
  Download,
  RotateCcw,
  AlertTriangle,
} from "lucide-react";
import { Capacitor } from "@capacitor/core";
import TopAppBar from "@/components/ui/TopAppBar";
import TopAppBarSpacer from "@/components/ui/TopAppBarSpacer";
import Ambient from "@/components/ui/Ambient";
import BottomNav from "@/components/ui/BottomNav";
import { SkeletonSessionCard } from "@/components/ui/Skeleton";
import { getSessions, deleteSession, deleteExerciseFromSession, getRoutines, LocalSession } from "@/lib/db";
import { routines } from "@/lib/data";
import { useAppStore } from "@/lib/store";
import { haptics } from "@/lib/haptics";
import { normalizeNote } from "@/lib/workout-notes";
import { downloadTextFile, saveTextFileViaShare } from "@/lib/backup-save";
import {
  buildHistoryCsv,
  countHistoryCsvRows,
  historyCsvFileName,
} from "@/lib/history-csv";
import { TrainingMode } from "@/lib/types";
import { MAJOR_GROUPS, type MajorGroupKey } from "@/lib/muscle-engine";
import { formatThousands } from "@/lib/share-summary";
import { findRoutineForSession, sessionWeights } from "@/lib/repeat-workout";
import {
  matchesHistoryFilters,
  sessionMajorGroups,
  splitGroupLabels,
  summarizeGroupFilter,
  type HistoryPeriod,
} from "@/lib/history-filters";

export default function HistoryPage() {
  const router = useRouter();
  const { currentUser, startWorkout } = useAppStore();
  const [sessions, setSessions] = useState<LocalSession[]>([]);
  const [filterMode, setFilterMode] = useState<TrainingMode | "all">("all");
  const [filterPeriod, setFilterPeriod] = useState<HistoryPeriod>("all");
  const [filterGroup, setFilterGroup] = useState<MajorGroupKey | "all">("all");
  const [search, setSearch] = useState("");
  const [expandedSession, setExpandedSession] = useState<string | null>(null);
  const [repeatNotice, setRepeatNotice] = useState<{ sessionId: string; routineName?: string } | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);
  const [exerciseDeleteConfirm, setExerciseDeleteConfirm] = useState<string | null>(null);
  const [exportState, setExportState] = useState<"idle" | "working" | "success" | "error">("idle");
  const [exportMessage, setExportMessage] = useState("");
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const data = await getSessions(currentUser?.id);
      setSessions(data);
    } catch (err) {
      console.error("Error loading history:", err);
    } finally {
      setIsLoading(false);
    }
  }, [currentUser]);

  useEffect(() => {
    load();
  }, [load]);

  const parseReps = (repsStr: string | undefined): number => {
    if (!repsStr) return 0;
    const match = repsStr.match(/(\d+)/);
    return match ? parseInt(match[1], 10) : 0;
  };

  const filteredSessions = useMemo(() => {
    // La búsqueda se queda fuera del módulo puro porque necesita el nombre de
    // la rutina; modo, periodo y grupo muscular sí se deciden allí (y se
    // prueban sin React).
    return sessions
      .filter((s) =>
        matchesHistoryFilters(s, {
          mode: filterMode,
          period: filterPeriod,
          group: filterGroup,
        }),
      )
      .filter((s) => {
        if (!search.trim()) return true;
        const routine = routines.find((r) => r.day === s.routineId);
        const routineLabel = s.routineName || routine?.title || `Día ${s.routineId}`;
        const query = search.toLowerCase();
        return (
          routineLabel.toLowerCase().includes(query) ||
          s.mode.toLowerCase().includes(query) ||
          (s.routineId?.toString() || "").includes(query)
        );
      });
  }, [sessions, filterMode, filterPeriod, filterGroup, search]);

  // Grupos entrenados por sesión, calculados una sola vez (motor biomecánico).
  const groupsBySession = useMemo(() => {
    const map = new Map<string, MajorGroupKey[]>();
    for (const session of sessions) {
      map.set(session.id, sessionMajorGroups(session));
    }
    return map;
  }, [sessions]);

  // Resumen del grupo elegido: las mismas sesiones que se están viendo.
  const groupSummary = useMemo(() => {
    if (filterGroup === "all") return null;
    return summarizeGroupFilter(filteredSessions, filterGroup);
  }, [filteredSessions, filterGroup]);

  const activeGroup = filterGroup === "all" ? null : MAJOR_GROUPS.find((g) => g.key === filterGroup);

  const completed = useMemo(() => {
    return sessions.filter((s) => s.completed);
  }, [sessions]);

  const totalVolume = useMemo(() => {
    return completed.reduce((total, session) => {
      return (
        total +
        session.exercises.reduce((exTotal, ex) => {
          const routine = routines.find((r) => r.day === session.routineId);
          const exerciseDef = routine?.exercises.find((e) => e.id === ex.exerciseId);
          const baseReps = parseReps(exerciseDef?.reps);
          return (
            exTotal +
            ex.sets.reduce((sum, set) => {
              const reps = set.reps ?? baseReps;
              return sum + (set.weight && reps ? set.weight * reps : 0);
            }, 0)
          );
        }, 0)
      );
    }, 0);
  }, [completed]);

  const totalDurationSeconds = useMemo(() => {
    return completed.reduce((sum, s) => {
      if (!s.endTime) return sum;
      const dur = (new Date(s.endTime).getTime() - new Date(s.startTime).getTime()) / 1000;
      return sum + Math.max(0, dur);
    }, 0);
  }, [completed]);

  const totalSetsCount = useMemo(() => {
    return completed.reduce((sum, s) => {
      return sum + s.exercises.reduce((exSum, ex) => exSum + ex.sets.length, 0);
    }, 0);
  }, [completed]);

  const formatDurationHoursMins = (totalSecs: number) => {
    const hours = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    if (hours > 0) return `${hours}h ${mins}m`;
    return `${mins}m`;
  };

  const formatDate = (dateVal: string | Date) => {
    const date = new Date(dateVal);
    return date.toLocaleDateString("es-ES", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const handleRepeatSession = async (session: LocalSession) => {
    setRepeatNotice(null);
    try {
      const customRoutines = await getRoutines(currentUser?.id);
      const routine = findRoutineForSession(session, routines, customRoutines);
      if (!routine) {
        setExpandedSession(session.id);
        setRepeatNotice({
          sessionId: session.id,
          routineName: session.routineName?.trim() || undefined,
        });
        return;
      }
      const mode: TrainingMode = session.mode === "guided" ? "guided" : "individual";
      // Mismos ejercicios y orden de la rutina; los pesos de aquel día mandan
      // sobre los recordados por el store.
      startWorkout(routine, mode, 0, sessionWeights(session));
      router.push(mode === "guided" ? "/workout/guided" : "/workout/individual");
    } catch (err) {
      console.error("Error repeating session:", err);
      setExpandedSession(session.id);
      setRepeatNotice({
        sessionId: session.id,
        routineName: session.routineName?.trim() || undefined,
      });
    }
  };

  const handleDeleteSession = async (sessionId: string) => {
    haptics.tick();
    await deleteSession(sessionId);
    useAppStore.setState({
      sessions: useAppStore.getState().sessions.filter((s) => s.id !== sessionId),
    });
    setDeleteConfirm(null);
    await load();
  };

  const handleDeleteExercise = async (sessionId: string, exerciseIndex: number) => {
    haptics.tick();
    await deleteExerciseFromSession(sessionId, exerciseIndex);
    setExerciseDeleteConfirm(null);
    await load();
  };

  // F13.3: una fila por serie de lo que se está viendo (filtros incluidos).
  const csvRows = useMemo(() => countHistoryCsvRows(filteredSessions), [filteredSessions]);

  const handleExportCsv = async () => {
    if (exportState === "working" || csvRows === 0) return;
    setExportState("working");
    setExportMessage("Preparando el archivo…");
    try {
      const csv = buildHistoryCsv(filteredSessions, {
        // El mismo nombre que pinta la tarjeta del historial.
        routineLabel: (session) => {
          const routine = routines.find((r) => r.day === session.routineId);
          if (routine) return `Día ${routine.day} • ${routine.title}`;
          return session.routineName || undefined;
        },
        // Si la serie no guardó las reps, las prescritas del catálogo.
        baseReps: (session, exercise) => {
          const routine = routines.find((r) => r.day === session.routineId);
          const definition = routine?.exercises.find((e) => e.id === exercise.exerciseId);
          const reps = parseReps(definition?.reps);
          return reps > 0 ? reps : undefined;
        },
      });

      const fileName = historyCsvFileName(currentUser?.username, new Date().toISOString());

      // APK: misma ruta nativa que la copia de seguridad (escribir + compartir).
      if (Capacitor.isNativePlatform()) {
        const result = await saveTextFileViaShare(fileName, csv, {
          title: "Historial de FORTIXAM",
          text: "Tu historial de entrenamientos en CSV, listo para Excel o Numbers.",
          dialogTitle: "Guardar o compartir el historial",
        });
        if (result.cancelled) {
          setExportState("idle");
          setExportMessage("Cerraste la hoja: el CSV no se ha guardado fuera de la app.");
          return;
        }
        if (!result.ok) {
          throw new Error(result.error || "No se pudo guardar el CSV");
        }
        setExportState("success");
        setExportMessage("CSV listo: elige dónde guardarlo y ábrelo con Excel o Numbers.");
        return;
      }

      // Web/PWA: descarga directa.
      if (!downloadTextFile(fileName, csv, "text/csv;charset=utf-8")) {
        throw new Error("El navegador no pudo descargar el archivo");
      }
      setExportState("success");
      setExportMessage("CSV descargado: ábrelo con Excel o Numbers.");
    } catch (err) {
      setExportState("error");
      setExportMessage(
        err instanceof Error && err.message
          ? `No se pudo exportar: ${err.message}`
          : "No se pudo exportar el historial.",
      );
    }
  };

  return (
    <div className="relative min-h-screen pb-[120px] text-on-background">
      <Ambient />
      <TopAppBar title="FORTIXAM" showBack backHref="/" showSettings />

      <TopAppBarSpacer />

      <main className="relative z-10 w-full px-4 pt-4 flex flex-col gap-5 max-w-lg mx-auto">
        {/* Header Title with User Chip */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="fx-display flex items-center gap-2 text-[34px] leading-[1.2] tracking-[0.02em] text-foreground">
              <Flame className="w-5 h-5 text-emerald-700 dark:text-[color:var(--volt)]" />
              HISTORIAL
            </h1>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Registro completo de entrenamientos y marcas
            </p>
          </div>
          <div className="flex items-center gap-1.5 px-2.5 py-1 fx-card rounded-full shadow-sm">
            <UserAvatar user={currentUser} size="xs" />
            <span className="text-[13px] font-bold text-slate-800 dark:text-white">
              {currentUser?.username || "Atleta"}
            </span>
          </div>
        </div>

        {/* Hero Cyber Metrics Grid */}
        <section className="grid grid-cols-2 gap-2.5">
          {/* Metric 1: Total Volume */}
          <div className="fx-card rounded-2xl p-3.5 flex flex-col justify-between shadow-sm dark:shadow-lg relative overflow-hidden group">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-emerald-700 dark:text-[color:var(--volt)]">
                Volumen Total
              </span>
              <div className="w-7 h-7 rounded-lg bg-[var(--volt-soft)] flex items-center justify-center text-emerald-700 dark:text-[color:var(--volt)]">
                <Dumbbell className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2">
              <span className="fx-display text-[30px] leading-[1.5] py-0.5 tracking-[0.01em] text-slate-900 dark:text-white">
                {(totalVolume / 1000).toFixed(1)}
                <span className="text-xs font-normal text-emerald-700 dark:text-[color:var(--volt)] ml-1">Ton</span>
              </span>
              <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5">Carga levantada</p>
            </div>
          </div>

          {/* Metric 2: Completed Sessions */}
          <div className="fx-card rounded-2xl p-3.5 flex flex-col justify-between shadow-sm dark:shadow-lg relative overflow-hidden group">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-emerald-700 dark:text-[color:var(--volt)]">
                Entrenos
              </span>
              <div className="w-7 h-7 rounded-lg bg-[var(--volt-soft)] flex items-center justify-center text-emerald-700 dark:text-[color:var(--volt)]">
                <CheckCircle2 className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2">
              <span className="fx-display text-[30px] leading-[1.5] py-0.5 tracking-[0.01em] text-slate-900 dark:text-white">
                {completed.length}
                <span className="text-xs font-normal text-emerald-700 dark:text-[color:var(--volt)] ml-1">sesiones</span>
              </span>
              <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5">Completados</p>
            </div>
          </div>

          {/* Metric 3: Total Time */}
          <div className="fx-card rounded-2xl p-3.5 flex flex-col justify-between shadow-sm dark:shadow-lg">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-slate-500 dark:text-zinc-400">
                Tiempo Total
              </span>
              <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-white/5 flex items-center justify-center text-slate-600 dark:text-zinc-300">
                <Clock className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2">
              <span className="fx-display text-[30px] leading-[1.5] py-0.5 tracking-[0.01em] text-slate-900 dark:text-white">
                {formatDurationHoursMins(totalDurationSeconds)}
              </span>
              <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5">Bajo la barra</p>
            </div>
          </div>

          {/* Metric 4: Total Sets */}
          <div className="fx-card rounded-2xl p-3.5 flex flex-col justify-between shadow-sm dark:shadow-lg">
            <div className="flex items-center justify-between">
              <span className="text-[12px] font-bold text-slate-500 dark:text-zinc-400">
                Series Totales
              </span>
              <div className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-white/5 flex items-center justify-center text-slate-600 dark:text-zinc-300">
                <Layers className="w-4 h-4" />
              </div>
            </div>
            <div className="mt-2">
              <span className="fx-display text-[30px] leading-[1.5] py-0.5 tracking-[0.01em] text-slate-900 dark:text-white">
                {totalSetsCount}
                <span className="text-xs font-normal text-slate-500 dark:text-zinc-400 ml-1">sets</span>
              </span>
              <p className="text-[12px] text-slate-500 dark:text-zinc-400 mt-0.5">Series registradas</p>
            </div>
          </div>
        </section>

        {/* Filter Controls */}
        <section className="flex flex-col gap-2.5">
          {/* Search Input */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 dark:text-zinc-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por rutina o modo..."
              className="w-full h-10 fx-card rounded-xl pl-10 pr-3 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-primary transition-all font-sans shadow-sm"
            />
          </div>

          {/* Filter Chips Bar */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
            {/* Period Filters */}
            <button
              onClick={() => setFilterPeriod("all")} className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold whitespace-nowrap transition-all ${ filterPeriod ==="all"
                  ? "bg-primary text-black shadow-sm border-primary/40"
                  : "bg-white fx-surface text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white shadow-sm"
              }`}
            >
              Todos
            </button>
            <button
              onClick={() => setFilterPeriod("week")} className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold whitespace-nowrap transition-all ${ filterPeriod ==="week"
                  ? "bg-primary text-black shadow-sm border-primary/40"
                  : "bg-white fx-surface text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white shadow-sm"
              }`}
            >
              Esta Semana
            </button>
            <button
              onClick={() => setFilterPeriod("month")} className={`px-3 py-1.5 rounded-lg text-xs font-mono font-bold whitespace-nowrap transition-all ${ filterPeriod ==="month"
                  ? "bg-primary text-black shadow-sm border-primary/40"
                  : "bg-white fx-surface text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white shadow-sm"
              }`}
            >
              Este Mes
            </button>

            <span className="w-[1px] h-4 bg-slate-200 dark:bg-white/10 mx-1 flex-shrink-0" />

            {/* Mode Filters */}
            <button
              onClick={() => setFilterMode(filterMode === "guided" ? "all" : "guided")} className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold whitespace-nowrap transition-all flex items-center gap-1 ${ filterMode ==="guided"
                  ? "bg-[var(--volt)] text-[color:var(--volt-ink)] shadow-sm border-[color:var(--volt)]/40"
                  : "bg-white fx-surface text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white shadow-sm"
              }`}
            >
              <Zap className="w-3 h-3" />
              Guiados
            </button>
            <button
              onClick={() => setFilterMode(filterMode === "individual" ? "all" : "individual")} className={`px-2.5 py-1.5 rounded-lg text-xs font-mono font-bold whitespace-nowrap transition-all flex items-center gap-1 ${ filterMode ==="individual"
                  ? "bg-primary text-black shadow-sm border-primary/40"
                  : "bg-white fx-surface text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white shadow-sm"
              }`}
            >
              <Dumbbell className="w-3 h-3" />
              Individuales
            </button>
          </div>

          {/* Filtro por grupo muscular (F8.1) */}
          <div
            className="flex flex-wrap items-center gap-1.5"
            role="group"
            aria-label="Filtrar por grupo muscular"
          >
            <span className="text-xs font-bold text-slate-500 dark:text-zinc-400 whitespace-nowrap pr-0.5">
              Grupo
            </span>
            <button
              onClick={() => setFilterGroup("all")}
              aria-pressed={filterGroup === "all"}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all ${
                filterGroup === "all"
                  ? "bg-primary text-black shadow-sm border-primary/40"
                  : "bg-white fx-surface text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white shadow-sm"
              }`}
            >
              Todos
            </button>
            {MAJOR_GROUPS.map((group) => {
              const selected = filterGroup === group.key;
              return (
                <button
                  key={group.key}
                  onClick={() => setFilterGroup(selected ? "all" : group.key)}
                  aria-pressed={selected}
                  aria-label={`Filtrar por ${group.name}`}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-all flex items-center gap-1.5 ${
                    selected
                      ? "bg-primary text-black shadow-sm border-primary/40"
                      : "bg-white fx-surface text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white shadow-sm"
                  }`}
                >
                  {selected ? (
                    <Check className="w-3 h-3" />
                  ) : (
                    <span
                      className="w-2 h-2 rounded-full flex-shrink-0"
                      style={{ backgroundColor: group.color }}
                    />
                  )}
                  {group.name}
                </button>
              );
            })}
          </div>

          {/* Resumen del grupo elegido: mismas sesiones que se están viendo */}
          {activeGroup && groupSummary && (
            <div
              data-testid="group-summary"
              data-sessions={groupSummary.sessions}
              data-kg={groupSummary.volumeKg}
              className="fx-card rounded-xl px-3 py-2 flex items-center justify-between gap-3 shadow-sm"
            >
              <span className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-2 h-2 rounded-full flex-shrink-0"
                  style={{ backgroundColor: activeGroup.color }}
                />
                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {activeGroup.name}
                </span>
              </span>
              <span className="text-xs text-slate-500 dark:text-zinc-400 whitespace-nowrap fx-num">
                {groupSummary.sessions === 0
                  ? "Sin sesiones con estos filtros"
                  : `${groupSummary.sessions} ${
                      groupSummary.sessions === 1 ? "sesión" : "sesiones"
                    } · ${formatThousands(groupSummary.volumeKg)} kg`}
              </span>
            </div>
          )}
        </section>

        {/* Exportar a CSV (F13.3): una fila por serie, con los filtros de arriba */}
        {csvRows > 0 && (
          <section className="flex flex-col gap-1.5">
            <button
              type="button"
              data-testid="export-history-csv"
              data-rows={csvRows}
              onClick={handleExportCsv}
              disabled={exportState === "working"}
              className="w-full min-h-12 fx-card rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-3 text-left shadow-sm transition-all disabled:opacity-60"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <span className="w-9 h-9 rounded-lg bg-success-soft text-emerald-700 dark:text-[color:var(--volt)] flex items-center justify-center flex-shrink-0">
                  <FileSpreadsheet className="w-4 h-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-bold text-slate-900 dark:text-white">
                    {exportState === "working" ? "Preparando el CSV…" : "Exportar a CSV"}
                  </span>
                  <span className="block text-[12px] text-slate-500 dark:text-zinc-400">
                    {csvRows} {csvRows === 1 ? "serie" : "series"} · con los filtros de arriba
                  </span>
                </span>
              </span>
              <Download className="w-4 h-4 text-slate-400 dark:text-zinc-400 flex-shrink-0" />
            </button>
            {exportMessage && (
              <p
                role="status"
                data-testid="export-history-csv-status"
                className={`px-1 text-[12px] leading-snug ${
                  exportState === "error" ? "text-danger" : "text-slate-500 dark:text-zinc-400"
                }`}
              >
                {exportMessage}
              </p>
            )}
          </section>
        )}

        {/* Sessions List */}
        <section className="flex flex-col gap-3">
          {isLoading ? (
            <div className="flex flex-col gap-3">
              {[1, 2, 3, 4].map((i) => (
                <SkeletonSessionCard key={i} />
              ))}
            </div>
          ) : filteredSessions.length === 0 ? (
            <div className="fx-card rounded-2xl p-8 flex flex-col items-center text-center my-4 shadow-sm dark:shadow-lg">
              <div className="w-14 h-14 rounded-2xl bg-slate-100 dark:bg-white/5 flex items-center justify-center text-slate-400 dark:text-zinc-400 mb-3">
                <Dumbbell className="w-7 h-7" />
              </div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">Sin entrenamientos aún</h3>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-1 max-w-xs">
                {sessions.length === 0
                  ? "Tu historial está completamente limpio para empezar a registrar tus récords."
                  : "No hay sesiones que coincidan con los filtros seleccionados."}
              </p>
              <button
                onClick={() => router.push("/")}
                className="mt-4 px-4 py-2 bg-primary text-black font-bold text-xs rounded-xl shadow-sm border-primary/40 flex items-center gap-1.5 transition-all"
              >
                <span>Empezar a Entrenar</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            filteredSessions.map((session) => {
              const routine = routines.find((r) => r.day === session.routineId);
              // El nombre que guardó la sesión ya trae «Día N: …» en las de
              // fábrica y el nombre real en las propias; evita «Día 1 • Día 1:».
              const routineTitle =
                session.routineName ||
                (routine ? `Día ${routine.day} • ${routine.title}` : `Día ${session.routineId}`);
              const isExpanded = expandedSession === session.id;
              const durationMins = session.endTime
                ? Math.round((new Date(session.endTime).getTime() - new Date(session.startTime).getTime()) / 60000)
                : 0;

              const totalSets = session.exercises.reduce((acc, ex) => acc + ex.sets.length, 0);

              // Grupos primarios de la sesión (máx. 3 en la tarjeta + "N").
              const { shown: cardGroups, extra: hiddenGroups } = splitGroupLabels(
                groupsBySession.get(session.id) ?? [],
                3,
              );

              return (
                <div
                  key={session.id}
                  data-testid="history-session"
                  data-groups={(groupsBySession.get(session.id) ?? []).join(" ")}
                  className="fx-card rounded-2xl overflow-hidden transition-all shadow-sm dark:shadow-md"
                >
                  {/* Card Header Summary */}
                  <div
                    onClick={() => {
                      setRepeatNotice(null);
                      setExpandedSession(isExpanded ? null : session.id);
                    }}
                    className="p-4 cursor-pointer flex items-center justify-between"
                  >
                    <div className="flex items-start gap-3">
                      {/* Mode Badge Icon */}
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 mt-0.5 ${
                          session.mode === "guided"
                            ? "bg-[var(--volt-soft)] text-emerald-700 dark:text-[color:var(--volt)] border-[color:var(--volt)]/30"
                            : "bg-success-soft text-emerald-700 dark:text-[color:var(--volt)] border-primary/30"
                        }`}
                      >
                        {session.mode === "guided" ? (
                          <Zap className="w-5 h-5" />
                        ) : (
                          <Dumbbell className="w-5 h-5" />
                        )}
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="font-bold text-sm text-slate-900 dark:text-white leading-tight">
                            {routineTitle}
                          </h4>
                          {session.completed && (
                            <span className="w-2 h-2 rounded-full bg-primary" title="Completado" />
                          )}
                        </div>

                        <span className="text-[13px] text-slate-500 dark:text-zinc-400 block mt-1">
                          {formatDate(session.startTime)}
                        </span>

                        {/* Metric chips */}
                        <div className="flex items-center gap-2 mt-2">
                          <span className="text-[12px] font-bold bg-slate-100 dark:bg-white/5 px-2 py-0.5 rounded-md text-slate-700 dark:text-zinc-300">
                            ⏱️ {durationMins > 0 ? `${durationMins} min` : "< 1 min"}
                          </span>
                          <span className="text-[12px] font-bold bg-slate-100 dark:bg-white/5 px-2 py-0.5 rounded-md text-slate-700 dark:text-zinc-300">
                            💪 {session.exercises.length} ejer.
                          </span>
                          <span className="text-[12px] font-bold bg-slate-100 dark:bg-white/5 px-2 py-0.5 rounded-md text-slate-700 dark:text-zinc-300">
                            ⚡ {totalSets} series
                          </span>
                        </div>

                        {/* Grupos trabajados (F8.1): los mismos que filtra la barra de arriba */}
                        {cardGroups.length > 0 && (
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 mt-2">
                            {cardGroups.map((group) => (
                              <span
                                key={group.key}
                                className={`inline-flex items-center gap-1 text-[12px] ${
                                  filterGroup === group.key
                                    ? "font-bold text-slate-900 dark:text-white"
                                    : "text-slate-500 dark:text-zinc-400"
                                }`}
                              >
                                <span
                                  className="w-1.5 h-1.5 rounded-full flex-shrink-0"
                                  style={{ backgroundColor: group.color }}
                                />
                                {group.name}
                              </span>
                            ))}
                            {hiddenGroups > 0 && (
                              <span className="text-[12px] text-slate-400 dark:text-zinc-400">
                                +{hiddenGroups}
                              </span>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      className="text-slate-400 dark:text-zinc-400 hover:text-slate-700 dark:hover:text-white p-1"
                      aria-label="Ver detalles"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-5 h-5" />
                      ) : (
                        <ChevronDown className="w-5 h-5" />
                      )}
                    </button>
                  </div>

                  {/* Expanded Details Drawer */}
                  {isExpanded && (
                    <div className="px-4 pb-4 pt-2 border-t border-slate-100 dark:border-white/5 bg-slate-50/70 dark:bg-[#0d101a]">
                      <div className="space-y-3 mb-4">
                        {session.exercises.map((ex, idx) => {
                          const exerciseDef = routine?.exercises.find((e) => e.id === ex.exerciseId);
                          // El nombre real ya viene guardado en la propia sesión:
                          // antes, si la rutina no estaba en el catálogo, se perdía.
                          const exerciseName = exerciseDef?.name || ex.exerciseName || `Ejercicio ${idx + 1}`;
                          return (
                            <div
                              key={ex.exerciseId + idx}
                              className="bg-white fx-surface rounded-xl p-2.5 flex items-start justify-between gap-2"
                            >
                              <div className="min-w-0">
                                <span className="text-xs font-bold text-slate-900 dark:text-white block">
                                  {exerciseName}
                                </span>
                                {normalizeNote(ex.note) && (
                                  <p className="mt-1 flex items-start gap-1.5 text-[12px] leading-snug text-slate-600 dark:text-zinc-300">
                                    <NotebookPen className="w-3 h-3 flex-shrink-0 mt-[1px] text-emerald-700 dark:text-[color:var(--volt)]" />
                                    <span className="min-w-0 break-words">{normalizeNote(ex.note)}</span>
                                  </p>
                                )}
                                <div className="flex items-center gap-2 mt-1">
                                  <span className="text-[12px] text-slate-500 dark:text-zinc-400">
                                    {ex.sets.length} {ex.sets.length === 1 ? "serie" : "series"}
                                  </span>
                                  {ex.sets.some((s) => s.weight) && (
                                    <span className="text-[12px] text-emerald-700 dark:text-[color:var(--volt)] font-bold">
                                      {Math.max(...ex.sets.map((s) => s.weight || 0))} kg máx
                                    </span>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-2 flex-shrink-0">
                                <div className="flex items-center gap-1"> {ex.sets.map((set, sIdx) => ( <span key={sIdx} className={`w-6 h-6 rounded-md flex items-center justify-center text-[12px] font-mono font-bold ${ set.completed ?"bg-[var(--volt-soft)] text-emerald-700 dark:text-[color:var(--volt)] border-primary/40"
                                          : "bg-slate-100 dark:bg-white/5 text-slate-400 dark:text-zinc-400"
                                      }`}
                                    >
                                      {set.reps || 10}
                                    </span>
                                  ))}
                                </div>

                                {exerciseDeleteConfirm === `${session.id}_${idx}` ? (
                                  <div className="flex items-center gap-1 bg-danger-soft border-red-500/40 rounded-lg px-1.5 py-0.5">
                                    <button
                                      onClick={() => setExerciseDeleteConfirm(null)}
                                      className="text-[12px] text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white px-1"
                                    >
                                      No
                                    </button>
                                    <button
                                      onClick={() => handleDeleteExercise(session.id, idx)}
                                      className="text-[12px] font-bold text-danger hover:opacity-80 px-1"
                                    >
                                      Borrar
                                    </button>
                                  </div>
                                ) : (
                                  <button
                                    onClick={() => setExerciseDeleteConfirm(`${session.id}_${idx}`)}
                                    className="w-6 h-6 rounded-md flex items-center justify-center text-slate-400 dark:text-zinc-400 hover:text-danger hover:bg-slate-100 dark:hover:bg-white/5 transition-colors cursor-pointer"
                                    title="Eliminar este ejercicio de la sesión"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {/* Repetir sesión (F14.1) */}
                      <div className="mb-3">
                        {repeatNotice?.sessionId === session.id && (
                          <div
                            role="alert"
                            className="fx-note-volt mb-3 flex items-start gap-2 p-3 text-[13px] leading-snug"
                          >
                            <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0 text-[color:var(--warning)]" />
                            <span>
                              {repeatNotice.routineName
                                ? `La rutina «${repeatNotice.routineName}» ya no está disponible. `
                                : "La rutina de esta sesión ya no está disponible. "}
                              Puedes consultar sus ejercicios aquí mismo, en el historial.
                            </span>
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRepeatSession(session)}
                          className="fx-press flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-[13px] font-bold text-black shadow-sm border-primary/40"
                        >
                          <RotateCcw className="h-4 w-4" />
                          Repetir entrenamiento
                        </button>
                      </div>

                      {/* Delete Session Action */}
                      <div className="flex items-center justify-between pt-2 border-t border-slate-200 dark:border-white/5">
                        <span className="text-[13px] text-slate-400 dark:text-zinc-400">
                          ID: {session.id.slice(0, 8)}
                        </span>
                        {deleteConfirm === session.id ? (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => setDeleteConfirm(null)}
                              className="px-2.5 py-1 text-[13px] text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
                            >
                              Cancelar
                            </button>
                            <button
                              onClick={() => handleDeleteSession(session.id)}
                              className="px-3 py-1 bg-red-500 text-white rounded-lg text-[13px] font-bold shadow-sm"
                            >
                              Confirmar
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={() => setDeleteConfirm(session.id)}
                            className="flex items-center gap-1 text-[13px] text-slate-400 dark:text-zinc-400 hover:text-danger transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Eliminar sesión</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </section>
      </main>

      <BottomNav />
    </div>
  );
}