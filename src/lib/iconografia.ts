// FORTIXAM — iconografía coherente (F14.3)
//
// Un solo lenguaje de iconos en toda la app: lucide con el trazo por defecto
// (2) y la escala óptica de 12/14/16/20/24 px. El cuestionario del coach, el
// modal de planes y las tarjetas de plan comparten este mapa para que el mismo
// objetivo tenga siempre el mismo icono, en vez de mezclar emojis con lucide.

import {
  BicepsFlexed,
  Dumbbell,
  Flame,
  HeartPulse,
  PersonStanding,
  type LucideIcon,
} from "lucide-react";
import type { TrainingGoal } from "./types";

/** Icono de cada objetivo de entrenamiento. */
export const GOAL_ICONS: Record<TrainingGoal, LucideIcon> = {
  strength: Dumbbell,
  hypertrophy: BicepsFlexed,
  fat_loss: Flame,
  endurance: HeartPulse,
  mobility: PersonStanding,
};
