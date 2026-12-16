"use client";

import { Search, X, Dumbbell, User } from "lucide-react";
import { haptics } from "@/lib/haptics";

export type MuscleCategory =
  | "all"
  | "chest"
  | "back"
  | "legs"
  | "shoulders"
  | "biceps"
  | "triceps"
  | "core"
  | "full_body";

export type EquipmentFilter = "all" | "dumbbells" | "bodyweight";

interface ExerciseSearchBarProps {
  searchQuery: string;
  onSearchChange: (q: string) => void;
  selectedMuscle: MuscleCategory;
  onSelectMuscle: (m: MuscleCategory) => void;
  selectedEquipment: EquipmentFilter;
  onSelectEquipment: (e: EquipmentFilter) => void;
  totalCount: number;
}

const MUSCLE_TAGS: { id: MuscleCategory; label: string }[] = [
  { id: "all", label: "Todos" },
  { id: "chest", label: "Pecho" },
  { id: "back", label: "Espalda" },
  { id: "legs", label: "Piernas" },
  { id: "shoulders", label: "Hombros" },
  { id: "biceps", label: "Bíceps" },
  { id: "triceps", label: "Tríceps" },
  { id: "core", label: "Abdomen / Core" },
  { id: "full_body", label: "Full Body / Cardio" },
];

export default function ExerciseSearchBar({
  searchQuery,
  onSearchChange,
  selectedMuscle,
  onSelectMuscle,
  selectedEquipment,
  onSelectEquipment,
  totalCount,
}: ExerciseSearchBarProps) {
  return (
    <div className="flex flex-col gap-2.5 w-full">
      {/* Search Input Box */}
      <div className="relative flex items-center">
        <div className="absolute left-3.5 text-zinc-400 pointer-events-none flex items-center justify-center">
          <Search className="w-4 h-4 text-primary" />
        </div>
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Buscar por ejercicio o músculo (ej. sentadilla, press...)"
          className="w-full h-12 pl-10 pr-10 rounded-2xl fx-card focus:border-primary text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder-zinc-500 text-xs focus:outline-none focus:ring-1 focus:ring-primary shadow-sm dark:shadow-lg transition-all"
        />
        {searchQuery.length > 0 && (
          <button
            onClick={() => {
              haptics.selection();
              onSearchChange("");
            }}
            className="fx-press absolute right-1 flex h-11 w-11 items-center justify-center rounded-full text-slate-600 transition-colors hover:bg-slate-200 dark:text-zinc-300 dark:hover:bg-white/20 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Equipment toggle + Results counter */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por equipamiento">
          {(
            [
              ["all", "Todo", null],
              ["dumbbells", "Mancuernas", Dumbbell],
              ["bodyweight", "Corporal", User],
            ] as const
          ).map(([value, label, Icon]) => {
            const selected = selectedEquipment === value;
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selected}
                onClick={() => {
                  haptics.selection();
                  onSelectEquipment(value);
                }}
                className={`fx-press flex h-11 items-center gap-1.5 whitespace-nowrap rounded-xl px-3 text-[13px] font-bold transition-colors ${
                  selected
                    ? value === "bodyweight"
                      ? "bg-[var(--volt)] text-[color:var(--volt-ink)] shadow-sm"
                      : "bg-primary text-black shadow-sm"
                    : "fx-inset text-[color:var(--text-secondary)] hover:text-foreground"
                }`}
              >
                {Icon && <Icon className="h-4 w-4" />}
                {label}
              </button>
            );
          })}
        </div>

        <span className="text-[12px] font-bold text-slate-500 dark:text-zinc-400">
          {totalCount} {totalCount === 1 ? "ejercicio" : "ejercicios"}
        </span>
      </div>

      {/* Muscle Tag Carousel: envuelve para no cortar pestañas */}
      <div
        className="flex flex-wrap items-center gap-1.5 py-0.5"
        role="group"
        aria-label="Filtrar por grupo muscular"
      >
        {MUSCLE_TAGS.map((tag) => {
          const isSelected = selectedMuscle === tag.id;
          return (
            <button
              key={tag.id}
              type="button"
              aria-pressed={isSelected}
              onClick={() => {
                haptics.selection();
                onSelectMuscle(tag.id);
              }}
              className={`fx-press flex h-11 items-center whitespace-nowrap rounded-xl px-3 text-[13px] font-bold transition-colors cursor-pointer ${
                isSelected
                  ? "bg-primary text-black shadow-sm"
                  : "fx-surface text-[color:var(--text-secondary)] hover:text-foreground"
              }`}
            >
              {tag.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
