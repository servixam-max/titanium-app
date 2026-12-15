"use client";

import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { CheckCircle2, Dumbbell, ArrowUpRight } from "lucide-react";
import { Routine } from "@/lib/types";
import ExerciseImage from "@/components/ui/ExerciseImage";
import { haptics } from "@/lib/haptics";

gsap.registerPlugin(useGSAP);

interface HeroWorkoutCardProps {
  routine: Routine;
  isCompletedToday?: boolean;
  isRecommended?: boolean;
  onStartRoutine: () => void;
  onStartExercise?: (exerciseIndex: number) => void;
  onOpenDetails?: () => void;
}

/**
 * Cartel del día: foto a sangre, número gigante, titulación condensada y una
 * sola acción. Sustituye la tarjeta de cristal con píldoras y dos botones: la
 * jerarquía es foto → día → título → datos → empezar.
 */
export default function HeroWorkoutCard({
  routine,
  isCompletedToday = false,
  isRecommended = false,
  onStartRoutine,
  onStartExercise,
  onOpenDetails,
}: HeroWorkoutCardProps) {
  const totalSets = routine.exercises.reduce((sum, ex) => sum + (ex.sets || 0), 0);
  const dayNumber = routine.day < 10 ? `0${routine.day}` : routine.day;
  const isPersonalized = routine.categoryTag === "personalizado" || routine.day === 18;
  const isHIIT = routine.type === "hiit";
  const root = useRef<HTMLDivElement>(null);

  const equipment = routine.equipment
    ? routine.equipment.length > 3 && routine.equipment === routine.equipment.toUpperCase()
      ? routine.equipment.charAt(0) + routine.equipment.slice(1).toLowerCase()
      : routine.equipment
    : "Libre";

  // Entrada del cartel: una línea de tiempo corta, sin rebote y sin tocar el
  // tamaño. Con `prefers-reduced-motion` no se anima nada.
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("[data-hero]", {
          y: 16,
          opacity: 0,
          duration: 0.5,
          stagger: 0.06,
          ease: "power3.out",
          clearProps: "opacity,transform",
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  const eyebrow = isPersonalized ? "Sesión libre" : isHIIT ? `Día ${dayNumber} · HIIT` : `Día ${dayNumber}`;

  // Reflejo que sigue al dedo. Solo escribe variables CSS y una clase; no
  // provoca re-render ni mueve el layout.
  const trackGlare = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = root.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    el.style.setProperty("--mx", `${x}px`);
    el.style.setProperty("--my", `${y}px`);
    el.style.setProperty("--px", `${((x / r.width) - 0.5) * -10}px`);
    el.style.setProperty("--py", `${((y / r.height) - 0.5) * -8}px`);
    el.dataset.glare = "true";
  };
  const clearGlare = () => {
    const el = root.current;
    if (!el) return;
    el.dataset.glare = "false";
  };

  const ticker = `${routine.duration}  ·  ${routine.exercises.length} EJERCICIOS  ·  ${totalSets} SERIES  ·  ${equipment}  ·  `;

  return (
    <div
      ref={root}
      className="fx-hero fx-poster -mx-5"
      onPointerDown={trackGlare}
      onPointerMove={trackGlare}
      onPointerUp={clearGlare}
      onPointerLeave={clearGlare}
      onPointerCancel={clearGlare}
    >
      {routine.exercises[0]?.image && (
        <div className="fx-hero-media" aria-hidden="true">
          <img src={routine.exercises[0].image} alt="" loading="lazy" />
        </div>
      )}
      <span className="fx-hero-glare" aria-hidden="true" />

      <div className="fx-poster-body">
        <div data-hero className="fx-poster-top">
          <span className="fx-mono-label" style={{ color: "rgba(255,255,255,0.72)" }}>
            {eyebrow} / {equipment}
          </span>
          {isCompletedToday ? (
            <span className="flex items-center gap-1.5 text-[12px] font-semibold tracking-[0.02em] text-[color:var(--volt)]">
              <CheckCircle2 className="h-4 w-4" />
              Hecho hoy
            </span>
          ) : isRecommended ? (
            <span className="fx-poster-flag">Te toca hoy</span>
          ) : null}
        </div>

        <button
          data-hero
          onClick={() => {
            haptics.selection();
            onOpenDetails?.();
          }}
          className="text-left"
        >
          <h3 className="fx-poster-title fx-display">{routine.title.toUpperCase()}</h3>
        </button>

        <div data-hero className="fx-poster-meta">
          <span>{routine.duration}</span>
          <i>/</i>
          <span>{routine.exercises.length} ejercicios</span>
          <i>/</i>
          <span>{totalSets} series</span>
        </div>

        <button
          data-hero
          onClick={() => {
            haptics.impact();
            onStartRoutine();
          }}
          className="fx-poster-cta fx-press"
        >
          Empezar
          <ArrowUpRight className="h-6 w-6" strokeWidth={2.4} />
        </button>

        {routine.exercises.length > 0 && (
          <div data-hero className="fx-poster-strip no-scrollbar">
            {routine.exercises.slice(0, 8).map((ex, idx) => (
              <button
                key={ex.id || idx}
                onClick={() => {
                  haptics.selection();
                  if (onStartExercise) onStartExercise(idx);
                  else onOpenDetails?.();
                }}
                aria-label={`Entrenar solo ${ex.name}`}
                title={`${ex.name} · ${ex.sets} series`}
                data-active={idx === 0 ? "true" : "false"}
                className="fx-poster-thumb fx-press"
              >
                {ex.image ? (
                  <ExerciseImage
                    src={ex.image}
                    alt={ex.name}
                    size="sm"
                    containerClassName="h-full w-full"
                    className="object-cover"
                  />
                ) : (
                  <span className="flex h-full w-full items-center justify-center text-white/60">
                    <Dumbbell className="h-5 w-5" />
                  </span>
                )}
              </button>
            ))}
            {routine.exercises.length > 8 && (
              <span className="flex flex-shrink-0 items-center pl-1 text-[12px] text-white/60">
                +{routine.exercises.length - 8}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="fx-ticker" aria-hidden="true">
        <div className="fx-ticker-track">
          <span>{ticker}</span>
          <span>{ticker}</span>
        </div>
      </div>
    </div>
  );
}