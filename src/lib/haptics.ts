/**
 * Respuesta táctil: desactivada a propósito.
 *
 * La vibración al pulsar se probó y el dueño la rechazó ("hace cosas raras al
 * pulsar"). La regla de la casa es que la app no vibre: el feedback es color y,
 * como mucho, transición de ruta. Se conserva la API porque la usan muchos
 * componentes, pero todas las llamadas son no-op y aquí no queda ninguna
 * referencia a `navigator.vibrate`, para que ninguna sesión futura la reintroduzca.
 */

export type HapticPattern =
  | "success"
  | "error"
  | "tick"
  | "countdown"
  | "complete"
  | "light"
  | "doubleTick"
  | "restStart";

/** No hace nada: la vibración está descartada por decisión de producto. */
export function haptic(_pattern: HapticPattern): void {}

// Convenience exports used by audio.ts and components
export const haptics = {
  success: () => haptic("success"),
  error: () => haptic("error"),
  tick: () => haptic("tick"),
  countdownEnd: () => haptic("countdown"),
  complete: () => haptic("complete"),
  light: () => haptic("light"),
  selection: () => haptic("tick"),
  doubleTick: () => haptic("doubleTick"),
  restStart: () => haptic("restStart"),
  impact: () => haptic("light"),
};

export default haptics;
