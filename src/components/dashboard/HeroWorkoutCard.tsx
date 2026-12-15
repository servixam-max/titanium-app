"use client";

import { useRef, type PointerEvent as ReactPointerEvent } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { Play, CheckCircle2, Dumbbell } from "lucide-react";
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
 * Tarjeta principal: una sola jerarquía. Etiqueta discreta, título grande,
 * una línea de datos y un único botón. Los ejercicios son una tira silenciosa
 * que abre la ficha al tocarla (antes convivían píldoras, caja de métricas con
 * separadores, insignias y dos acciones compitiendo entre sí).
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

  // Entrada del héroe: una sola línea de tiempo, sin rebote y sin tocar el
  // tamaño. Con `prefers-reduced-motion` no se anima nada.
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap.from("[data-hero]", {
          y: 14,
          opacity: 0,
          duration: 0.55,
          stagger: 0.07,
          ease: "power3.out",
          clearProps: "opacity,transform",
        });
      });
      return () => mm.revert();
    },
    { scope: root },
  );

  const eyebrow = isPersonalized
    ? "Sesión libre"
    : isHIIT
      ? `Día ${dayNumber} · HIIT`
      : `Día ${dayNumber}`;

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
    el.style.setProperty("--px", `${((x / r.width) - 0.5) * -12}px`);
    el.style.setProperty("--py", `${((y / r.height) - 0.5) * -9}px`);
    // Inclinación de esquina muy corta: 2,5° como máximo. Se resetea al soltar.
    el.style.setProperty("--ry", `${((x / r.width) - 0.5) * 5}deg`);
    el.style.setProperty("--rx", `${((y / r.height) - 0.5) * -5}deg`);
    el.dataset.glare = "true";
  };
  const clearGlare = () => {
    const el = root.current;
    if (!el) return;
    el.dataset.glare = "false";
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
  };

  return (
    <div
      ref={root}
      className="fx-hero flex flex-col gap-4 p-5"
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
      <div data-hero className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between gap-3">
          <span className="text-[12px] font-medium tracking-wide text-[color:var(--text-tertiary)]">
            {eyebrow}
          </span>
          {isCompletedToday ? (
            <span className="flex items-center gap-1.5 text-[13px] font-medium text-primary">
              <CheckCircle2 className="h-4 w-4" />
              Hecho hoy
            </span>
          ) : isRecommended ? (
            <span className="flex items-center gap-2 text-[12px] font-semibold text-primary">
              <span className="fx-live-dot" aria-hidden="true" />
              Te toca hoy
            </span>
          ) : null}
        </div>

        <button
          onClick={() => {
            haptics.selection();
            onOpenDetails?.();
          }}
          className="text-left"
        >
          <h3 className="fx-num fx-hero-title text-[30px] leading-[1.05] font-semibold tracking-[-0.03em]">
            {routine.title}
          </h3>
        </button>

        {routine.subtitle && (
          <p className="mt-1 line-clamp-2 text-[15px] leading-snug text-[color:var(--text-secondary)]">
            {routine.subtitle}
          </p>
        )}
      </div>

      {/* Datos clave: duración y volumen en una línea; el material, aparte. */}
      <div data-hero className="flex flex-col gap-1">
        <div className="flex flex-wrap items-baseline gap-x-2 text-[14px] text-[color:var(--text-secondary)]">
          <span className="rounded-full bg-[var(--fx-inset-strong)] px-2.5 py-1 text-[13px] font-semibold text-foreground">
            {routine.duration}
          </span>
          <span className="rounded-full bg-[var(--fx-inset-strong)] px-2.5 py-1 text-[13px]">
            {routine.exercises.length} ejercicios
          </span>
          <span className="rounded-full bg-[var(--fx-inset-strong)] px-2.5 py-1 text-[13px]">
            {totalSets} series
          </span>
        </div>
      <span className="text-[13px] text-[color:var(--text-tertiary)]">
        {routine.equipment
          ? routine.equipment.length > 3 && routine.equipment === routine.equipment.toUpperCase()
            ? routine.equipment.charAt(0) + routine.equipment.slice(1).toLowerCase()
            : routine.equipment
          : "Libre"}
      </span>
      </div>

      {/* Tira de ejercicios: solo imagen, sin etiquetas ni numeritos */}
      {routine.exercises.length > 0 && (
        <div data-hero className="no-scrollbar -mx-1 flex items-center gap-2.5 overflow-x-auto px-1 py-0.5">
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
              className="fx-press h-14 w-14 flex-shrink-0 overflow-hidden rounded-full bg-[var(--fx-inset)] shadow-[0_0_0_1px_rgba(255,255,255,0.06),0_8px_20px_-10px_rgba(0,0,0,0.7)]"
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
                <span className="flex h-full w-full items-center justify-center text-[color:var(--text-tertiary)]">
                  <Dumbbell className="h-5 w-5" />
                </span>
              )}
            </button>
          ))}
          {routine.exercises.length > 8 && (
            <span className="flex-shrink-0 pl-1 text-[12px] text-[color:var(--text-tertiary)]">
              +{routine.exercises.length - 8}
            </span>
          )}
        </div>
      )}

      <button
        data-hero
        onClick={() => {
          haptics.impact();
          onStartRoutine();
        }}
        className="fx-press fx-cta flex min-h-[54px] w-full items-center justify-center gap-2 rounded-[var(--fx-radius-control)] text-[17px] font-bold tracking-[-0.01em]"
      >
        <Play className="h-4 w-4 fill-current" />
        Empezar
      </button>
    </div>
  );
}
