"use client";

import { ReactNode, useState } from "react";
import { ArrowLeft, Volume2, VolumeX, Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import SectionTitle from "@/components/ui/SectionTitle";
import { useWakeLock } from "@/hooks/useWakeLock";
import { haptics } from "@/lib/haptics";

interface WorkoutShellProps {
  title?: string;
  children: ReactNode;
  footer?: ReactNode;
  showBack?: boolean;
  onBack?: () => void;
  audioEnabled?: boolean;
  onToggleAudio?: () => void;
  progress?: number; // 0-100
  className?: string;
}

export default function WorkoutShell({
  title = "ENTRENAMIENTO",
  children,
  footer,
  showBack = true,
  onBack,
  audioEnabled,
  onToggleAudio,
  progress,
  className,
}: WorkoutShellProps) {
  const [focusMode, setFocusMode] = useState(false);

  // Keep screen awake during workouts
  useWakeLock(true);

  const toggleFocus = () => {
    haptics.light();
    setFocusMode((prev) => !prev);
  };

  return (
    <div
      className={cn(
        "h-[100dvh] flex flex-col overflow-hidden bg-background select-none",
        className,
      )}
    >
      {/* Header — can be collapsed in focus mode */}
      <header
        className={cn(
          "flex-shrink-0 border-b border-slate-200 dark:border-white/10 flex items-center justify-between px-4 bg-background/90 backdrop-blur-md z-50 transition-all duration-300",
          focusMode ? "min-h-[52px] py-1 bg-slate-100/90 dark:bg-black/60" : "h-[56px]"
        )}
      >
        {showBack ? (
          <button
            onClick={onBack}
            className="fx-press flex h-11 items-center gap-1 px-2 text-slate-800 transition-opacity hover:opacity-80 dark:text-white cursor-pointer"
            aria-label="Volver atrás"
          >
            <ArrowLeft className={focusMode ? "w-4 h-4 text-slate-500 dark:text-zinc-400" : "w-6 h-6 text-slate-800 dark:text-white"} />
            {focusMode && (
              <span className="text-[12px] text-slate-500 dark:text-zinc-400 font-bold">Salir</span>
            )}
          </button>
        ) : (
          <div className="w-11" />
        )}

        {focusMode ? (
          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-primary/15 border-primary/30">
            <span className="w-1.5 h-1.5 rounded-full bg-primary animate-pulse" />
            <span className="text-[12px] font-bold text-primary">
              MODO ENFOQUE
            </span>
          </div>
        ) : (
          <SectionTitle
            align="center"
            className="absolute left-1/2 -translate-x-1/2 m-0 text-slate-900 dark:text-white"
          >
            {title}
          </SectionTitle>
        )}

        <div className="flex items-center gap-1">
          {/* Focus Mode Toggle */}
          <button
            onClick={toggleFocus}
            className={cn(
              "fx-press flex h-11 w-11 items-center justify-center rounded-xl transition-colors cursor-pointer",
              focusMode
                ? "bg-primary/20 text-emerald-700 dark:text-primary border-primary/40 shadow-sm"
                : "text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white"
            )}
            title={focusMode ? "Salir de modo enfoque" : "Activar modo enfoque sin distracciones"}
            aria-label={focusMode ? "Desactivar modo enfoque" : "Activar modo enfoque"}
          >
            {focusMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>

          {onToggleAudio && !focusMode && (
            <button
              onClick={onToggleAudio}
              className="fx-press flex h-11 w-11 items-center justify-center text-slate-500 transition-colors hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white cursor-pointer"
              title={audioEnabled ? "Desactivar audio" : "Activar audio"}
            >
              {audioEnabled ? (
                <Volume2 className="w-5 h-5 text-emerald-600 dark:text-primary" />
              ) : (
                <VolumeX className="w-5 h-5" />
              )}
            </button>
          )}
        </div>
      </header>

      {typeof progress === "number" && (
        <div className="w-full bg-slate-200 dark:bg-[#0d101a] h-1.5 relative overflow-hidden flex-shrink-0">
          <div
            className="h-full bg-primary transition-all duration-500 shadow-sm"
            style={{ width: `${Math.max(0, Math.min(100, progress))}%` }}
          />
        </div>
      )}

      <main className="flex-1 flex flex-col min-h-0 overflow-y-auto overflow-x-hidden px-4 py-2 gap-2">
        {children}
      </main>

      {footer && (
        <footer className="flex-shrink-0 px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-2 bg-background border-t border-slate-200 dark:border-white/10 z-50">
          {footer}
        </footer>
      )}
    </div>
  );
}
