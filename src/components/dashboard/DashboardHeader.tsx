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
 * Cabecera sobria: saludo, nombre y racha. Sin tarjeta, sin píldoras con
 * borde ni insignias compitiendo: la racha es un dato, no un adorno.
 */
export default function DashboardHeader({
  user,
  streak,
  weeklyDays,
  todayIndex,
  totalXP,
}: DashboardHeaderProps) {
  const { text: greetingText, Icon: GreetingIcon } = useGreeting();

  const athleteInfo = useMemo(
    () => (totalXP !== undefined ? getAthleteLevel(totalXP) : null),
    [totalXP],
  );

  return (
    <header className="flex flex-col gap-4 px-1">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[13px] text-[color:var(--text-secondary)]">
            <GreetingIcon className="h-4 w-4 text-primary" />
            <span>{greetingText}</span>
          </div>
          <h1 className="mt-1.5 truncate text-[32px] leading-none font-semibold tracking-[-0.035em] text-foreground">
            {user?.username || "Atleta"}
          </h1>
          {athleteInfo && (
            <p className="mt-2 text-[13px] text-[color:var(--text-tertiary)]">
              Nivel {athleteInfo.currentLevel.level} · {athleteInfo.currentLevel.title}
            </p>
          )}
        </div>

        {streak > 0 && (
          <div className="flex flex-shrink-0 items-center gap-1.5 rounded-full bg-warning-soft px-3 py-2">
            <Flame className="h-4 w-4 text-warning" />
            <NumberFlow
              value={streak}
              className="fx-num text-[17px] leading-none text-foreground"
            />
            <span className="text-[12px] text-[color:var(--text-tertiary)]">
              {streak === 1 ? "día" : "días"}
            </span>
          </div>
        )}
      </div>

      <div className="flex items-end justify-between gap-1">
        {DAY_LABELS.map((label, idx) => {
          const trained = weeklyDays[idx];
          const isToday = idx === todayIndex;
          return (
            <div key={label} className="flex flex-1 flex-col items-center gap-1.5">
              <span
                className={`text-[12px] leading-none ${
                  isToday
                    ? "font-semibold text-primary"
                    : "text-[color:var(--text-tertiary)]"
                }`}
              >
                {label}
              </span>
              <span
                data-trained={trained ? "true" : "false"}
                data-today={isToday ? "true" : "false"}
                aria-label={trained ? `${label}: entrenado` : `${label}: sin entrenar`}
                className="fx-day"
              />
            </div>
          );
        })}
      </div>

      {athleteInfo && athleteInfo.nextLevel && athleteInfo.progressPercent > 0 && (
        <div className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-[12px] text-[color:var(--text-tertiary)]">
              Progreso al nivel {athleteInfo.nextLevel.level}
            </span>
            <span className="fx-num text-[12px] text-[color:var(--text-secondary)]">
              <NumberFlow value={Math.round(athleteInfo.progressPercent)} />%
            </span>
          </div>
          <div
            className="relative h-1.5 w-full overflow-hidden rounded-full bg-[var(--fx-hairline)]"
            role="progressbar"
            aria-valuenow={Math.round(athleteInfo.progressPercent)}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label={`Progreso al nivel ${athleteInfo.nextLevel.level}`}
          >
            <div
              className="h-full rounded-full bg-gradient-to-r from-primary-400 via-primary to-primary-600 shadow-[0_0_12px_rgb(var(--primary-rgb)/0.55)] transition-[width] duration-700"
              style={{ width: athleteInfo.progressPercent > 0 ? `${Math.min(100, athleteInfo.progressPercent)}%` : "0%" }}
            />
          </div>
        </div>
      )}
    </header>
  );
}
