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
            className="absolute right-3 w-6 h-6 rounded-full bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-slate-600 dark:text-zinc-300 flex items-center justify-center cursor-pointer transition-transform"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Equipment toggle + Results counter */}
      <div className="flex items-center justify-between gap-2 px-1">
        <div className="flex items-center gap-1.5">
          <button
            onClick={() => {
              haptics.selection();
              onSelectEquipment("all"); }} className={`px-2.5 py-1 rounded-xl text-[13px] font-mono font-bold transition-all ${ selectedEquipment ==="all"
                ? "bg-slate-900 dark:bg-white/20 text-white border-slate-700 dark:border-white/30"
                : "text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-300 bg-slate-100 dark:bg-black/30"
            }`}
          >
            Todo
          </button>
          <button
            onClick={() => {
              haptics.selection();
              onSelectEquipment("dumbbells"); }} className={`px-2.5 py-1 rounded-xl text-[13px] font-mono font-bold flex items-center gap-1 transition-all ${ selectedEquipment ==="dumbbells"
                ? "bg-primary text-black border-primary/40 shadow-sm"
                : "text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-300 bg-slate-100 dark:bg-black/30"
            }`}
          >
            <Dumbbell className="w-3 h-3" />
            Mancuernas
          </button>
          <button
            onClick={() => {
              haptics.selection();
              onSelectEquipment("bodyweight"); }} className={`px-2.5 py-1 rounded-xl text-[13px] font-mono font-bold flex items-center gap-1 transition-all ${ selectedEquipment ==="bodyweight"
                ? "bg-[var(--volt)] text-[color:var(--volt-ink)] border-[color:var(--volt)]/40 shadow-sm"
                : "text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-300 bg-slate-100 dark:bg-black/30"
            }`}
          >
            <User className="w-3 h-3" />
            Corporal
          </button>
        </div>

        <span className="text-[12px] text-slate-500 dark:text-zinc-400 font-bold">
          {totalCount} {totalCount === 1 ? "ejercicio" : "ejercicios"}
        </span>
      </div>

      {/* Muscle Tag Carousel */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5 px-0.5"> {MUSCLE_TAGS.map((tag) => { const isSelected = selectedMuscle === tag.id; return ( <button key={tag.id} onClick={() => { haptics.selection(); onSelectMuscle(tag.id); }} className={`px-3 py-1.5 rounded-xl text-xs font-mono font-bold whitespace-nowrap transition-all duration-200 cursor-pointer ${ isSelected ?"bg-primary text-black font-bold shadow-sm border-primary/40"
                  : "bg-white dark:bg-[#131626] hover:bg-slate-100 dark:hover:bg-[#181d2e] text-slate-600 dark:text-zinc-400"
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
