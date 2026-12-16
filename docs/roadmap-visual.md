# Roadmap visual — de "app correcta" a "app premium"

Estado de partida: **v8.5.73**, 646 pruebas, ~231 e2e, CI del APK en verde.
La base funcional está; lo que falta es **jerarquía, ritmo y acabado**.

Reglas de la casa: móvil primero (390 px), nada que se agrande al pulsar, sin
scroll horizontal, verificación con captura real. Cada fase se publica sola y se
puede revertir.

---

## Lo que dijo el equipo (revisión del 2026-12-15)

Ocho perfiles, ocho lentes, mismo briefing con datos medidos. Coincidencia amplia:

| Propuesta | Quién la pidió | Coste |
|---|---|---|
| Una sola decisión en la home: «Hoy» manda, el selector se pliega | arceus, chansey, charizard, ditto, pikachu | M |
| Estadísticas con 3 métricas principales y el resto agrupado | arceus, chansey, ditto, pikachu | M |
| Estados vacíos: un mensaje y un CTA (Peso), filtros fuera hasta que haya datos (Historial) | arceus, chansey, ditto, pikachu | S |
| Contratos de CI: desbordamiento, 44 px, 16 px y capturas de referencia | metagross | M |
| Visor 3D bajo demanda y DPR máximo 1,5 | charizard | M |
| Paginar el historial cuando crezca | charizard | M |
| Instalar el APK y mirar el WebView real (no solo Playwright) | rotom | S |
| Un solo dueño del espacio de la barra superior (había espaciador + `pt-[56px]` duplicado) | alakazam | S |
| Formalizar variantes de tarjeta y quitar degradados hex locales de Estadísticas | alakazam | M |
| Reutilizar una sola estructura de estado vacío entre Historial y Peso | alakazam | M |

Nadie pidió más animaciones ni un rediseño global; dos bots dijeron explícitamente
que no tocarían los tokens ni la navegación. Alakazam respondió más tarde y puso el
dedo en tres incoherencias reales: el espacio de la barra superior estaba duplicado
(espaciador + `pt-[56px]`), Estadísticas mezcla `fx-card` con degradados propios, y
los estados vacíos de Historial y Peso no comparten estructura. También señaló lo que
el resto no vio: `globals.css` hundía **todo** lo pulsable con `scale(0.975)` y
`haptics` vibraba con `navigator.vibrate`, las dos cosas rechazadas por el dueño.

**Añadidos al plan por esta revisión**: V2.0 (3D bajo demanda), V4.5 (contratos de
CI visual) y V0 (mirar el APK real antes de cada fase).

## Fase V0 — Ver el APK, no solo el navegador

- **V0.1 · Capturas del APK instalado** (rotom): instalar el asset de la release en
  `medium_phone` y guardar home, estadísticas, historial y peso a 390×844 antes de
  tocar nada. *Por qué*: fuentes, áreas seguras y viewport difieren del navegador.
  Coste S.

---

## Fase V1 — La home en una pantalla (lo que más se nota)

**Problema medido**: la home mide 1.344 px a 390×844. Hay dos formas seguidas de
elegir entrenamiento (tarjeta "Hoy" + carrusel de 18 días) y el final son tres
filas sueltas con un hueco vacío grande.

- **V1.1 · Una sola decisión**: la tarjeta "Hoy" es el único CTA grande. El
  carrusel de 18 días se pliega en un selector compacto ("Cambiar de día").
  *Por qué*: dos maneras de empezar compiten y ninguna gana. Coste M.
- **V1.2 · El día, no el número**: el selector agrupa por semana del plan
  (Empuje/Tirón/Descanso) en lugar de 18 fichas equivalentes. *Por qué*: el
  usuario piensa "hoy toca tirón", no "día 7 de 18". Coste M.
- **V1.3 · Los tres accesos finales, con jerarquía**: Calentamiento, Crear y Ver
  todas pasan a una fila de tres accesos secundarios con peso visual menor
  (icono + etiqueta), no tres tarjetas grandes. *Por qué*: hoy parecen acciones
  principales después del CTA. Coste S.
- **V1.4 · Cabecera que informa, no que decora**: saludo + nivel + racha en una
  sola banda compacta; el progreso de nivel deja de ocupar una tarjeta entera.
  Coste S.

**Criterio de cierre**: la home cabe en 844 px (una pantalla) con el CTA y el
selector, sin scroll para empezar a entrenar.

## Fase V2 — Estadísticas legibles

**Problema medido**: `/stats` mide 4.819 px a 390 px (5,7 pantallas), once
tarjetas sin jerarquía.

- **V2.1 · Dos niveles**: 3 métricas principales (racha, volumen, sesiones) y el
  resto detrás de "Ver más análisis". Coste M.
- **V2.2 · Un orden con sentido**: constancia → carga → récords → comparativas,
  con títulos de sección que agrupen. Coste S.
- **V2.3 · Gráficas con una sola escala visual**: mismas alturas, mismos
  grosores, mismos colores semánticos en todas. Coste S.

**Criterio de cierre**: `/stats` por debajo de 2.500 px y las tres cifras
principales visibles sin scroll.

## Fase V3 — Estados vacíos y formularios

- **V3.1 · Un solo mensaje de vacío por pantalla**: Peso tiene hoy dos ("Aún no
  hay pesajes" y "Sin registros de peso") y tres CTA verdes. Queda un mensaje y
  una acción. Coste S.
- **V3.2 · Historial vacío**: el resumen y los filtros no deben ocupar la
  primera pantalla cuando no hay nada que filtrar. Coste S.
- **V3.3 · Formularios de una columna**: peso, altura y objetivo con la misma
  anchura, etiqueta arriba y error debajo; sin filas de dos campos a 390 px.
  Coste M.

## Fase V4 — Acabado y sistema

- **V4.0 · Lenguaje «Aurora»** (hecho): fondo **WebGL** con un shader propio
  (tres focos de color deformados por ruido fbm, desplazamiento por scroll,
  render a 0.65× y DPR ≤1.25, pausa al ocultar la pestaña, fotograma fijo con
  `prefers-reduced-motion`); héroe cinematográfico con la foto del primer
  ejercicio fundida bajo un velo y chips de datos; **GSAP** para la entrada
  escalonada del héroe; **NumberFlow** para las cifras de racha y nivel; semana
  con letras y cápsulas; barra inferior flotante con velo de desvanecido;
  control segmentado de 44 px. Nuevas dependencias: `gsap`, `@gsap/react`,
  `@number-flow/react`. Nada se agranda al pulsar y todo el movimiento se apaga
  con `prefers-reduced-motion`.
- **V6.5 · Barra de estado y cancelar entreno** (hecho): la app lee los insets
  de Capacitor 8 (`--safe-area-inset-*`, con `env()` como respaldo) en lugar de
  solo `env()`. La cabecera, el espaciador, la pantalla de entreno, Ajustes,
  modales y el pie de página respetan la barra de estado y la de gestos; se
  elimina el doble espaciador de la home. El banner de entreno activo gana un
  botón de cancelar con confirmación, y el modal del calentamiento cancela de
  verdad (antes «Cancelar entreno» arrancaba el entreno). Los iconos de la barra
  de estado siguen al tema claro/oscuro (`SystemBars`).
- **V6.4 · Botones y pestañas a tamaño táctil** (hecho): auditoría de todos
  los controles a 390 px. El calentamiento sube sus botones a 48 px con texto
  de 13–15 px; el visor 3D de Estadísticas separa vista, herramientas y periodo
  en filas con «Semana / Mes / Total» completos; Logros envuelve sus filtros en
  vez de cortarlos; Historial, Ejercicios, Planes y Crear envuelven sus chips y
  los suben a 44 px; cabecera, ajustes y entreno llevan sus iconos a 44×44. Nueva
  guarda `e2e/controles-tamano.spec.js`: ningún botón/pestaña por debajo de 44 px,
  recortado ni fuera de pantalla (salvo carruseles declarados).
- **V6.3 · Ficha de usuario y últimos flecos** (hecho): el avatar deja de ser
  una inicial blanca sobre el color de cuenta y pasa a ser una ficha volt con
  la inicial en Anton y canto, en la barra superior, Ajustes y las pastillas de
  Estadísticas/Historial/Peso (componente `UserAvatar`). Los iconos de tema de
  la barra pasan a neutro, la racha de Estadísticas deja de partir «Días
  consecutivos» y «esta semana», «Cerrar Sesión» cabe en una línea y
  desaparecen los últimos `scale` de pulsación/hover en controles.
- **V6.2 · Días claros** (hecho): el selector de sesión se centra al abrirse
  para no quedar bajo el dock; la ficha activa dice «Elegido» y lleva canto,
  las hechas dicen «Hecho» con borde volt, y la sesión libre se presenta como
  «Sesión / Libre» en vez de un «18» suelto. El día elegido se repite en una
  pastilla volt en la fila plegada, los días entrenados de la semana se
  rellenan de volt suave y el título del héroe baja de tamaño para no tocar el
  borde.
- **V6.1 · Sin restos del tema viejo** (hecho): barrido completo de `cyan-*`,
  `emerald-*` decorativos y degradados azul marino (`#141828`/`#111422`) en
  componentes y modales. Las superficies que conservan su propio borde pasan a
  `.fx-surface`; el visor 3D, los anillos de temporizador, el gráfico de Peso,
  los logros, el confeti y el constructor de rutinas usan la familia volt. El
  verde esmeralda queda solo en estados de éxito y avatares.
- **V6.0 · Piel transversal** (hecho): el lenguaje de la home se aplica a toda
  la app. `--primary-rgb` pasa a volt, así que todos los botones de acción,
  barras y pestañas activas son lima con tinta negra; el esmeralda queda para
  datos y estados. Radios 14/10 px en todas las superficies, tarjetas con canto
  inferior, botones rellenos con brillo, base y hundido de 1 px al pulsar (sin
  escalar), entrada de página con haz volt y secciones escalonadas. Los
  acentos cian de Estadísticas/Historial/Peso y los planes semanales pasan a
  volt; las cifras grandes se componen en Anton. Movimiento apagado con
  `prefers-reduced-motion`.
- **V5.0 · Cartel deportivo** (hecho): la home deja de ser una pila de tarjetas
  de cristal y pasa a ser un cartel a sangre: tipografía **Anton** para
  titulares y cifras, número de día, foto a pantalla completa, cinta de datos
  en **volt** y un único CTA cuadrado. La paleta de acción pasa de esmeralda a
  volt (`--volt`), la barra inferior se cuadra (12 px) con la pestaña activa en
  bloque volt, la semana se convierte en siete bloques y los títulos de página
  usan Anton. Se mantiene el esmeralda para estados y datos. El calentamiento y
  todos los avisos de voz usan las locuciones Phonon; los descansos y segundos
  restantes se grabaron de 1 a 120 para no volver nunca al TTS del sistema.
- **V4.5 · Material y voz** (hecho): reflejos de cristal en CTA y controles
  (banda especular, destello diagonal al pulsar, canto inferior sólido y anillo
  de luz giratorio), reflejo radial que sigue al dedo y parallax mínimo de la
  foto en el héroe. Se probó inclinar la tarjeta 2,5° y **se descartó**: el
  WebView de Android dejaba de pintar las miniaturas de ejercicios dentro de un
  ancestro con transform 3D. Locuciones **Phonon** (`phonon:40m-es`, voz Alba)
  para frases de entrenamiento y 156 ejercicios, generadas en local con
  `npm run voice:generate`; el TTS del sistema queda solo como respaldo. Se
  corrigió de paso que `--fx-font-ui` se invalidaba al referenciar una variable
  de fuente ausente y los botones caían en Times.
- **V4.1 · Escala tipográfica única**: titulares serif y cuerpo sans ya existen;
  falta una tabla de tamaños/line-height usada en todas las pantallas. Coste M.
- **V4.2 · Motion sobrio**: transición de ruta por crossfade y cambio de color al
  pulsar (~160 ms). Sin ripple ni escala. Coste S.
- **V4.3 · Iconografía coherente**: un solo grosor y tamaño óptico; hoy conviven
  lucide con emojis en el cuestionario. Coste S.
- **V4.4 · Pruebas visuales que sujeten el cambio**: capturas de referencia a 390
  px de las 4 pantallas clave en claro y oscuro, comparadas en CI con umbral.
  Coste M.

---

## Qué NO se toca ahora

- **No se reescribe la app ni el sistema de temas**: los tokens de color ya están
  probados (contraste a pie de píxel) y son la mejor pieza del proyecto.
- **No se añaden funciones nuevas** en esta ronda: el problema es de forma, no de
  fondo.
- **No se mete una librería de animación**: framer-motion ya está y sobra.

## Cómo se mide

| Métrica | Antes | Ahora | Objetivo |
|---|---|---|---|
| Alto total de la home a 390 px | 1.344 px | **1.165 px** | ≤ 900 px |
| Alto del contenido (`main`) | 1.018 px | **957 px** | ≤ 844 px |
| Fichas de día visibles al abrir | 18 | 0 (1 fila «Cambiar de día») | 0 |
| CTA verdes en Peso vacío | 3 | 3 | 1 |
| Mensajes de vacío en Peso | 2 | 2 | 1 |
| Objetivos táctiles < 44 px | 4 pestañas a 36 px | **0** (44 px) | 0 |
| Desbordamiento horizontal | 0 | 0 | 0 |
| Reglas de `scale` al pulsar | 1 global + 114 clases | **0** | 0 |
| Referencias a `navigator.vibrate` | 1 | **0** | 0 |

Hecho ya en esta ronda: V1.1 (selector plegado), V1.3 (Crear y Todas las rutinas
en una fila de dos), V1.4 parcial (fuera el padding superior duplicado) y la
limpieza táctil: **la app ya no vibra ni hunde nada al pulsar**, solo cambia de
color. El alto total baja 179 px y la primera pantalla queda con un solo CTA:
«Empezar».

## Orden de entrega

V1.1 → V1.2 → V1.3 → V3.1 → V2.1 → V1.4 → V3.2 → V2.2 → V4.1 → V4.3 → V2.3 →
V3.3 → V4.2 → V4.4.

Cada punto es una publicación verificada con captura a 390 px en claro y oscuro.
