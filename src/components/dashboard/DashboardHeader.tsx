"use client";

import { useMemo, useState, useEffect } from "react";
import NumberFlow from "@number-flow/react";
import { Sunrise, Sun, Moon, Flame } from "lucide-react";
import { UserAccount } from "@/lib/types";
import { getAthleteLevel } from "@/lib/gamification";

interface DashboardHeaderProps {
  user: UserAccount | null;
  streak: number;
  weeklyDays: boolean[];
  todayIndex: number;
  totalXP?: number;
}

const DAY_LABELS = ["L", "M", "X", "J", "V", "S", "D"];

function useGreeting() {
  const [greeting, setGreeting] = useState<{ text: string; Icon: React.ComponentType<{ className?: string }> }>({
    text: "Hola",
    Icon: Sun,
  });

  useEffect(() => {
    const hour = new Date().getHours();
    if (hour >= 6 && hour < 13) setGreeting({ text: "Buenos días", Icon: Sunrise });
    else if (hour >= 13 && hour < 20) setGreeting({ text: "Buenas tardes", Icon: Sun });
    else setGreeting({ text: "Buenas noches", Icon: Moon });
  }, []);

  return greeting;
}

/**
 * Cabecera de cartel: marca, fecha, saludo y semana en bloques. La racha y el
 * nivel son datos pequeños; el protagonista de la pantalla es el héroe.
 */
export default function DashboardHeader({
  user,
  streak,
  weeklyDays,
  todayIndex,
  totalXP,
}: DashboardHeaderProps) {
  const { text: greetingText, Icon: GreetingIcon } = useGreeting();
  const [fecha, setFecha] = useState("");

  useEffect(() => {
    setFecha(
      new Date()
        .toLocaleDateString("es-ES", { weekday: "short", day: "2-digit", month: "short" })
        .replace(/\./g, "")
        .toUpperCase(),
    );
  }, []);

  const athleteInfo = useMemo(
    () => (totalXP !== undefined ? getAthleteLevel(totalXP) : null),
    [totalXP],
  );

  return (
    <header className="flex flex-col gap-3 px-1">
      <div className="flex items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="fx-mono-label flex items-center gap-1.5" style={{ color: "var(--text-secondary)" }}>
            <GreetingIcon className="h-3.5 w-3.5 text-[color:var(--volt)]" />
            {greetingText}
            {fecha && <span aria-hidden="true">·</span>}
            {fecha && <span>{fecha}</span>}
          </p>
          <h1 className="fx-display mt-1 truncate text-[32px] leading-[0.9] text-foreground">
            {user?.username || "Atleta"}
          </h1>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          {streak > 0 && (
            <span className="flex items-center gap-1 rounded-[4px] bg-[var(--volt-soft)] px-2 py-1 text-[color:var(--volt)]">
              <Flame className="h-3.5 w-3.5" />
              <NumberFlow value={streak} className="fx-num text-[13px] leading-none text-foreground" />
              <span className="text-[12px] font-semibold tracking-[0.02em]">días</span>
            </span>
          )}
          {athleteInfo && (
            <div className="text-right">
              <p className="fx-mono-label" style={{ color: "var(--text-secondary)" }}>
                Nivel {athleteInfo.currentLevel.level}
              </p>
              <p className="mt-0.5 text-[14px] font-semibold leading-none text-foreground">
                {athleteInfo.currentLevel.title}
              </p>
            </div>
          )}
        </div>
      </div>

      <div className="flex gap-1.5">
        {DAY_LABELS.map((label, idx) => {
          const trained = weeklyDays[idx];
          const isToday = idx === todayIndex;
          return (
            <div
              key={label}
              data-trained={trained ? "true" : "false"}
              data-today={isToday ? "true" : "false"}
              aria-label={`${label}: ${trained ? "entrenado" : "sin entrenar"}${isToday ? ", hoy" : ""}`}
              className="fx-week-square"
            >
              <span className="fx-display text-[16px] leading-[20px]">{label}</span>
              <span
                aria-hidden="true"
                className="h-[3px] w-3 rounded-full bg-current"
                style={{ opacity: trained || isToday ? 0.9 : 0.25 }}
              />
            </div>
          );
        })}
      </div>

      {athleteInfo && athleteInfo.nextLevel && athleteInfo.progressPercent > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="fx-mono-label" style={{ color: "var(--text-secondary)" }}>
              Al nivel {athleteInfo.nextLevel.level}
            </span>
            <span className="fx-num text-[12px] text-[color:var(--text-secondary)]">
              <NumberFlow value={Math.round(athleteInfo.progressPercent)} />%
            </span>
          </div>
          <div
            className="relative h-1 w-full overflow-hidden bg-[var(--fx-hairline)]"
            role="progressbar"
            aria-valuenow={Math.round(athleteInfo.progressPercent)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Progreso al nivel ${athleteInfo.nextLevel.level}`}
          >
            <div
              className="h-full bg-[var(--volt)] transition-[width] duration-700"
              style={{ width: athleteInfo.progressPercent > 0 ? `${Math.min(100, athleteInfo.progressPercent)}%` : "0%" }}
            />
          </div>
        </div>
      )}
    </header>
  );
}