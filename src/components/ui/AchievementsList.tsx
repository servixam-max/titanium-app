"use client";

import { useState, useMemo } from "react";
import { Trophy, CheckCircle2, Lock, type LucideIcon } from "lucide-react";
import { Achievement } from "@/lib/gamification";
import { cn } from "@/lib/utils";
import Card3D from "@/components/ui/Card3D";
import BorderBeam from "@/components/ui/BorderBeam";
import { haptics } from "@/lib/haptics";

/** Los logros dibujan su icono con el mismo trazo y tamaño óptico que el resto. */
function AchievementGlyph({ icon: Icon, className }: { icon: LucideIcon; className?: string }) {
  return <Icon className={className} aria-hidden="true" />;
}

interface AchievementsListProps {
  achievements: Achievement[];
  className?: string;
}

type AchievementFilter = "all" | "unlocked" | "locked" | "streak" | "volume" | "discipline" | "milestone";

export default function AchievementsList({ achievements, className }: AchievementsListProps) {
  const [selectedAchievement, setSelectedAchievement] = useState<Achievement | null>(null);
  const [activeFilter, setActiveFilter] = useState<AchievementFilter>("all");

  const unlockedCount = achievements.filter((a) => a.isUnlocked).length;
  const totalCount = achievements.length;
  const overallPercentage = Math.round((unlockedCount / Math.max(1, totalCount)) * 100);

  const filteredAchievements = useMemo(() => {
    switch (activeFilter) {
      case "unlocked":
        return achievements.filter((a) => a.isUnlocked);
      case "locked":
        return achievements.filter((a) => !a.isUnlocked);
      case "streak":
      case "volume":
      case "discipline":
      case "milestone":
        return achievements.filter((a) => a.category === activeFilter);
      case "all":
      default:
        return achievements;
    }
  }, [achievements, activeFilter]);

  return (
    <div className={cn("space-y-4", className)}>
      {/* Header Bar with Overall Progress */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="w-7 h-7 rounded-xl bg-primary/20 border-primary/30 flex items-center justify-center text-primary">
              <Trophy className="w-4 h-4" />
            </span>
            <div>
              <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                Logros y Medallas
              </h3>
              <span className="text-[12px] text-slate-500 dark:text-zinc-400">
                {unlockedCount} de {totalCount} desbloqueados ({overallPercentage}%)
              </span>
            </div>
          </div>
          <span className="text-[13px] font-semibold text-primary bg-primary/10 border-primary/30 px-3 py-1 rounded-full shadow-sm">
            {overallPercentage}%
          </span>
        </div>

        {/* Global Progress Bar */}
        <div className="w-full bg-slate-100 dark:bg-[#0d101a] h-2 rounded-full overflow-hidden">
          <div
            className="h-full rounded-full bg-primary transition-all duration-700 shadow-sm"
            style={{ width: `${overallPercentage}%` }}
          />
        </div>
      </div>

      {/* Filter Tabs Carousel */}
      <div
        role="group"
        aria-label="Filtrar logros"
        className="flex flex-wrap items-center gap-1.5 py-1"
      >
        {[
          { id: "all", label: `Todos (${totalCount})` },
          { id: "unlocked", label: `Desbloqueados (${unlockedCount})` },
          { id: "locked", label: `Pendientes (${totalCount - unlockedCount})` },
          { id: "streak", label: "Racha" },
          { id: "volume", label: "Volumen" },
          { id: "milestone", label: "Hitos" },
          { id: "discipline", label: "Disciplina" },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => {
              haptics.tick();
              setActiveFilter(tab.id as AchievementFilter);
            }}
            aria-pressed={activeFilter === tab.id}
            className={cn(
              "fx-press flex h-11 items-center rounded-xl px-3 text-[13px] font-bold transition-colors",
              activeFilter === tab.id
                ? "bg-primary text-black shadow-sm"
                : "fx-inset text-[color:var(--text-secondary)] hover:text-foreground"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Grid of achievements */}
      <div className="grid grid-cols-2 gap-2.5">
        {filteredAchievements.map((achievement) => {
          const pct = Math.min(
            100,
            Math.round((achievement.progress / Math.max(1, achievement.target)) * 100)
          );

          return (
            <button
              key={achievement.id}
              onClick={() => {
                haptics.selection();
                setSelectedAchievement(achievement);
              }}
              className={cn(
                "p-3 rounded-2xl text-left transition-all relative overflow-hidden flex flex-col justify-between min-h-[115px] cursor-pointer",
                achievement.isUnlocked
                  ? "bg-white fx-surface border-primary/50 shadow-sm dark:shadow-md hover:border-primary/80"
                  : "bg-slate-50 dark:bg-[#131626] border-slate-200 dark:border-white/5 opacity-70 hover:opacity-100 hover:border-slate-300 dark:hover:border-white/10"
              )}
            >
              {achievement.isUnlocked && (
                <div className="absolute top-0 right-0 w-16 h-16 bg-primary/10 rounded-full blur-xl pointer-events-none" />
              )}

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <AchievementGlyph
                    icon={achievement.icon}
                    className={cn(
                      "h-6 w-6 drop-shadow-md",
                      achievement.isUnlocked ? "text-primary" : "text-zinc-500"
                    )}
                  />
                  {achievement.isUnlocked ? (
                    <span className="flex items-center gap-0.5 text-[12px] font-semibold text-primary">
                      <CheckCircle2 className="w-3 h-3 text-primary" />
                      OK
                    </span>
                  ) : (
                    <Lock className="w-3 h-3 text-zinc-500" />
                  )}
                </div>
                <h4 className="text-xs font-semibold text-white leading-tight">
                  {achievement.title}
                </h4>
                <p className="text-[12px] text-zinc-400 line-clamp-2 mt-0.5 leading-snug">
                  {achievement.description}
                </p>
              </div>

              {/* Progress bar */}
              <div className="mt-2 pt-2 border-t border-hairline-soft">
                <div className="flex justify-between text-[12px] mb-1">
                  <span className="text-zinc-500">Progreso</span>
                  <span className={achievement.isUnlocked ? "text-primary font-bold" : "text-zinc-400"}>
                    {achievement.progress}/{achievement.target} {achievement.unit}
                  </span>
                </div>
                <div className="w-full bg-panel h-1.5 rounded-full overflow-hidden">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-500",
                      achievement.isUnlocked
                        ? "bg-gradient-to-r from-primary to-[#E7FF77] shadow-[0_0_8px_rgba(201,242,39,0.55)]"
                        : "bg-[var(--volt)]/60"
                    )}
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* 3D Interactive Trophy Modal */}
      {selectedAchievement && (
        <div
          className="fixed inset-0 z-50 bg-scrim/85 backdrop-blur-md flex items-center justify-center p-4 select-none animate-in fade-in duration-200"
          onClick={() => setSelectedAchievement(null)}
        >
          <div
            className="max-w-xs w-full"
            onClick={(e) => e.stopPropagation()}
          >
            <Card3D highlight rotateXMax={14} rotateYMax={14}>
              <div className="relative overflow-hidden bg-gradient-to-b from-card-hi via-card-mid to-card-lo border-primary/40 rounded-3xl p-6 text-center shadow-2xl">
                {selectedAchievement.isUnlocked && (
                  <BorderBeam
                    size={160}
                    duration={5}
                    colorFrom="#C9F227"
                    colorTo="#8FB800"
                    borderWidth={2}
                    borderRadius={24}
                  />
                )}

                <div className="relative z-10">
                  <div className="w-24 h-24 mx-auto mb-3 rounded-full bg-gradient-to-tr from-black/80 to-white/5 border-primary/30 flex items-center justify-center shadow-[0_0_18px_rgba(201,242,39,0.22)]">
                    <AchievementGlyph
                      icon={selectedAchievement.icon}
                      className="h-12 w-12 text-primary"
                    />
                  </div>

                  <span className="text-[12px] font-bold text-zinc-400 block mb-1">
                    {selectedAchievement.category}
                  </span>
                  <h3 className="text-lg font-semibold text-white">
                    {selectedAchievement.title}
                  </h3>
                  <p className="text-xs text-zinc-300 mt-1 leading-relaxed">
                    {selectedAchievement.description}
                  </p>

                  <div className="my-4 p-3 bg-inset rounded-2xl border-hairline-soft">
                    <span className="text-[12px] text-zinc-400 block mb-1">
                      Estado del Logro
                    </span>
                    <span
                      className={cn(
                        "text-xs font-mono font-semibold tracking-wide",
                        selectedAchievement.isUnlocked
                          ? "text-primary flex items-center justify-center gap-1"
                          : "text-zinc-500"
                      )}
                    >
                      {selectedAchievement.isUnlocked ? (
                        <>
                          <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
                          ¡Completado y Desbloqueado!
                        </>
                      ) : (
                        `En progreso (${selectedAchievement.progress} / ${selectedAchievement.target} ${selectedAchievement.unit})`
                      )}
                    </span>
                  </div>

                  <button
                    onClick={() => {
                      haptics.tick();
                      setSelectedAchievement(null);
                    }}
                    className="w-full py-2.5 rounded-xl bg-primary text-black font-bold text-xs transition-all shadow-sm cursor-pointer border-primary/40"
                  >
                    Entendido
                  </button>
                </div>
              </div>
            </Card3D>
          </div>
        </div>
      )}
    </div>
  );
}
