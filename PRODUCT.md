# PRODUCT.md — FORTIXAM

> Verdad de producto, no de diseño. Este documento fija qué es la app y para quién;
> las decisiones visuales viven en `docs/roadmap-visual.md` y en los tokens de
> `src/app/globals.css`. Borrador construido con evidencia del repositorio y del uso
> real (2026-12-15); corregir si algo no encaja.

## Qué es

FORTIXAM es una app de entrenamiento de fuerza para una persona, que funciona
**sin conexión y sin cuenta obligatoria**: los datos viven en el móvil
(IndexedDB) y el modo offline es un modo de primera clase, no un fallback.

## Para quién

- Alguien que entrena en casa o en un gimnasio básico, con mancuernas y peso
  corporal, y quiere saber **qué toca hoy** sin pensar un plan cada semana.
- Usa el móvil como mando durante el entreno: una mano, de pie, con sudor, entre
  series. Todo objetivo táctil debe funcionar así.
- No quiere una red social ni un coach que hable: quiere registro rápido,
  progreso visible y una sesión que no le haga perder el hilo.

## Trabajos principales (en orden)

1. **Empezar la sesión de hoy en menos de 10 segundos** desde que abre la app.
2. **Registrar series sin fricción** (peso, reps, RPE) y no perder el hilo si se
   interrumpe.
3. **Ver que progresa**: récords, volumen, constancia, peso y fotos.
4. **Elegir y seguir un plan semanal** que diga qué toca cada día y respete los
   descansos.
5. **Llevarse sus datos** (CSV, copia de seguridad) y conectarlos con el móvil
   (Health Connect, recordatorios).

## Principios de producto

- **Decir la verdad**: si no hay datos, se dice; no se inventa una tendencia ni
  una duración. Si algo falla, se explica en claro y sin culpar al usuario.
- **Una decisión por pantalla**: la home responde "¿qué hago hoy?"; el resto se
  alcanza después.
- **Offline primero**: ninguna función esencial puede depender de la red.
- **El entreno manda**: avisos, actualizaciones y modales nunca interrumpen una
  serie en curso.
- **Español de España**, con coma decimal y unidades del sistema métrico.

## Restricciones no negociables

- Móvil primero, 390 px de referencia; sin scroll horizontal; campos de 16 px;
  objetivos táctiles ≥ 44 px.
- Sin efectos que agranden al pulsar (ripple, `scale`, vibración): se probaron y
  se rechazaron. El feedback es color y transición de ruta.
- Nada de cambios arquitectónicos grandes sin justificación y verificación.
- La app se publica como APK firmado por CI; los datos del usuario sobreviven a
  la actualización.

## Qué NO es

- No es una app de nutrición, ni un chat de coach, ni una red social.
- No es una web de escritorio: el escritorio es una comodidad, no el objetivo.
- No compite por número de funciones, sino por que las que hay se sientan
  terminadas.
