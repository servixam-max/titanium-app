# FORTIXAM — Plan de mejora diaria

> Un cambio pequeño y verificado cada día. Nada entra en `main` si los tests o el
> build del APK fallan.
>
> **Regla de oro:** cada día se marca **una sola** casilla (`- [x]`) y se rellena
> la entrada de bitácora al final. Si un día no hay hueco para marcar nada, se
> añade una tarea nueva al final de la fase con el formato existente.

## Protocolo del día (no negociable)

1. `git pull` / comprobar que `main` está limpio y al día.
2. Elegir **la primera** casilla sin marcar de la fase activa (ver `Prioridad`).
3. Implementar el cambio con el alcance mínimo que cumpla el criterio.
4. `npm run verify` — las tres puertas de calidad en un solo comando: lint,
   `npm test -- --run` y `BUILD_MODE=apk npm run build`.
5. `scripts/daily-improve.sh "tipo(area): resumen" "cuerpo con motivo y alcance"`.
   Ese script valida, commitea, sube versión patch, empuja `main` y crea el tag
   `vX.Y.Z`, que dispara GitHub Actions → APK nuevo en GitHub Releases (canal OTA).
6. Marcar la casilla aquí con la versión publicada y anotar en la bitácora.
7. Commitear el plan (`docs: plan diario — <tarea> vX.Y.Z`).

Si un paso falla: **no se publica**. Se arregla, o se deja la casilla sin marcar y
se reporta el motivo. Nunca se marca una casilla sin release publicado.

---

## Fase 0 — Higiene del repositorio

- [x] **F0.1** Cerrar el desfase de versiones (`package.json`, `version.json`,
  `ota_server/version.json`, `src/lib/ota-sync.ts`, `android/app/build.gradle`)
  con una única fuente de verdad vía `scripts/release.mjs`. *(v8.5.9)*
- [x] **F0.2** Unificar el build del APK en una sola ruta (`BUILD_MODE=apk`) y
  retirar la copia manual de `next.config.apk.mjs`. *(v8.5.9)*
- [x] **F0.3** Añadir al README la sección de automatización diaria (script,
  cron, tag → CI → release) para que cualquiera entienda el circuito. *(v8.5.10)*
- [x] **F0.4** Añadir `npm run verify` (lint + test + build apk) para tener las
  tres puertas de calidad en un solo comando. *(v8.5.11)*
- [x] **F0.5** Documentar el keystore de firma (`ANDROID_KEYSTORE_BASE64`) y qué
  hacer si CI genera un APK con firma distinta (la app no instalaría encima).
  *(v8.5.13 · `docs/firma-apk.md`)*

## Fase 1 — Novedades dentro de la app (visibilidad del avance)

- [x] **F1.1** Changelog en la app: leer las notas de las últimas releases desde
  la API de GitHub (ya se consulta en `ota-sync.ts`) y mostrarlas en Ajustes bajo
  "Novedades", con la versión instalada marcada. *(v8.5.14 · `src/lib/changelog.ts`
  + `ChangelogList.tsx`; cuando una release no trae notas, se rellenan con los
  mensajes de commit del rango vía la API de compare)*
- [x] **F1.2** Badge "Novedades" cuando la versión instalada es más nueva que la
  última leída (guardar en `localStorage`) y pantalla de bienvenida corta tras
  actualizar. *(v8.5.17 · `src/lib/whats-new.ts` + `WhatsNewModal.tsx`; el aviso
  no aparece en instalación nueva ni con un entreno en curso, y se retira solo al
  leer la sección de Novedades)*
- [x] **F1.3** En `UpdateChecker`, mostrar el resumen de la nueva versión antes de
  descargar (hoy solo dice "mejoras y correcciones"). *(v8.5.24 ·
  `UpdateNotes` dentro de `UpdateChecker.tsx`; reutiliza `src/lib/changelog.ts`
  con los ayudantes nuevos `sameVersion`/`findEntryByVersion`, recorta a 5
  cambios con "Ver los N restantes" y mantiene el texto corto si aún no hay
  notas o no hay red)*

## Fase 2 — Entrenamiento

- [x] **F2.1** Notas rápidas por ejercicio durante el entreno (se guardan con la
  sesión y se ven en el historial). *(v8.5.27 · `ExerciseLog.note` +
  `src/lib/workout-notes.ts` + `ExerciseNoteButton.tsx`; píldora discreta en el
  registro de serie —individual y guiado—, se guarda al salir del campo o con
  Enter, y se relee al desplegar la sesión en el Historial. 13 pruebas de la
  lógica y 7 del componente, más 2 e2e del recorrido completo)*
- [x] **F2.2** Temporizador de descanso flotante en modo individual.
  *(v8.5.28 · `src/lib/rest-timer.ts` + `src/components/workout/RestBar.tsx`;
  el descanso deja de tapar la pantalla completa y pasa a ser una tarjeta
  pegada bajo la cabecera que descuenta sin bloquear — se puede ajustar
  peso/reps, revisar el ejercicio o registrar ya la serie siguiente. Mantiene
  los avisos de voz (mitad, 30 s, 10 s, 3-2-1) y añade el toque de fin de
  descanso; +15/−15 s y Saltar siguen. 7 pruebas de la lógica, 9 del
  componente y 2 e2e del recorrido; el modo guiado conserva su pantalla
  completa. Verificado en emulador Android 16: el reloj desciende de 1:14 a
  1:02 con el resto del entreno usable detrás)*
- [x] **F2.3** Supersets (`supersetGroup` en el tipo `Exercise`): encadenar dos
  ejercicios sin descanso intermedio y etiquetarlo en la UI. *(v8.5.30 ·
  `src/lib/supersets.ts` (`decideSupersetAdvance`, 25 pruebas) + `SupersetBadge`
  (3 pruebas); integrado en `completeSet` del store — modelo de vueltas
  alternadas A→B→[descanso]→A→B… con encadenado a 0 s, descanso al cerrar la
  vuelta y salida con descanso normal. Badge "Superserie" en el escenario del
  entreno, las tarjetas y el descanso; aviso de voz consciente de la cadena.
  Activado en el Día 7 (Brazos & Hombros 3D), que ya prometía superseries en su
  texto: pares Curl de Bíceps↔Extensión de Tríceps y Curl Martillo↔Patada de
  Tríceps)*
- [x] **F2.4** Recordatorio de calentamiento si la última sesión de fuerza fue
  hace más de X días. *(v8.5.29 · `src/lib/warmup-reminder.ts` +
  `WarmupReminderBanner.tsx`; umbral de 5 días sin una sesión de fuerza
  completada — el modelo no guarda tipo de sesión, así que la fuerza se infiere
  de las series anotadas con reps/peso. Aviso discreto y descartable en la home,
  oculto si hay un entreno en curso y ausente sin historial. 22 pruebas de la
  lógica y 3 del componente)*
- [x] **F2.5** Compartir resumen del entrenamiento (Web Share API, fallback a
  portapapeles). *(v8.5.33 · `src/lib/share-summary.ts` +
  `ShareWorkoutButton.tsx`; botón "Compartir resumen" en la pantalla de fin de
  entreno: usa la hoja nativa cuando existe y, en el WebView del APK donde no
  está implementada, copia el resumen al portapapeles con aviso honesto
  ("Resumen copiado"); cancelar la hoja no se anuncia como error. El texto
  incluye duración, series, reps y volumen, con cifras deterministas —punto de
  miles, sin depender del ICU del dispositivo—. 18 pruebas de la lógica y 6
  del componente, más 3 e2e del recorrido completo; verificado en Pixel 7 a
  375 y 412 px, claro y oscuro, con contraste 6,9:1 y 7,4:1)*

## Fase 3 — Progreso y datos

- [x] **F3.1** Exportar/importar datos (JSON) desde Ajustes para no perder
  historial al reinstalar. *(v8.5.34 · la exportación usaba `Blob`+descarga, que
  el WebView del APK no sabe hacer: decía «copia guardada» y no se guardaba nada
  —`ActivityNotFoundException` sobre `blob:` en logcat, Download vacía—. Ahora
  escribe el .json con el plugin Filesystem y lo entrega al sistema con la hoja
  de compartir (Guardar en Archivos, Drive, WhatsApp…); en navegador sigue la
  descarga clásica. La restauración recupera también la última marca por
  ejercicio sin pisar la más reciente del dispositivo, y los avisos dejan de
  mentir: cancelar la hoja no es error y un archivo ajeno se rechaza con aviso
  claro. Verificado en emulador con el APK real: archivo `fortixam-backup-xam-
  2026-10-04.json` (5.240 B, JSON válido) escrito y hoja del sistema abierta;
  cancelarla muestra el aviso honesto. De paso, `minSdkVersion` 22→24: Capacitor
  8 y el plugin Filesystem exigen API 24 y el build de CI fallaba en el
  manifest merger)*
- [x] **F3.2** Heatmap de constancia de las últimas 4 semanas en Estadísticas.
  *(v8.5.35 · cuadrícula lunes-domingo de las últimas 4 semanas: cada día se
  pinta con intensidad relativa a la jornada más fuerte de la ventana (estilo
  mapa de contribuciones de GitHub, el patrón de las apps de fitness actuales),
  hoy con anillo y días futuros atenuados sin contarlos como entrenados. Resumen
  honesto: «X días entrenados» y % de constancia sobre los días ya transcurridos
  (sin historial lo dice en claro en vez de fingir una cuadrícula viva). Lógica
  pura en `src/lib/consistency.ts` (18 pruebas) y componente
  `ConsistencyHeatmap.tsx` (7 pruebas), más 4 e2e (escritorio y móvil) que
  restauran una copia y comprueban la cuadrícula día a día)*
- [x] **F3.3** Estimar 1RM por ejercicio en la gráfica de récords y marcar la
  semana en que se batió. *(v8.5.36 · tarjeta «Récords» en Estadísticas: la
  evolución del 1RM estimado (Epley, la definición única de la app) del
  ejercicio elegido, jornada a jornada; la semana del récord vigente queda
  marcada sobre la línea (banda vertical + punto con anillo), con resumen claro
  («Récord el 23 sep · semana del 21 sep»). Selector de ejercicio cuando hay
  varios (los más recientes primero) y matiz honesto cuando el récord salió de
  una serie de más de 12 repeticiones. Sin marcas con peso deja de fingir una
  gráfica y lo dice en claro. Lógica pura en `src/lib/records-chart.ts` (14
  pruebas) y componente `RecordsChart.tsx` (9 pruebas), más 4 e2e —incluido el
  recorrido real de restaurar una copia y cambiar de ejercicio— en escritorio y
  móvil)*
- [x] **F3.4** Comparativa mensual de volumen por grupo muscular. *(v8.5.41 ·
  tarjeta «Comparativa Mensual» en Estadísticas: el volumen efectivo del mes en
  curso frente al **mismo tramo** del mes pasado (día 1 → hoy contra día 1 →
  mismo día, acotado si el mes es más corto), grupo a grupo — Pecho, Espalda,
  Hombros, Brazos, Piernas, Core — con las dos barras juntas y chips de
  variación («+47 %», «-50 %», «nuevo», acotado a «>999 %»). El volumen lo
  define una sola vez el motor biomecánico: se extraen `accumulateMuscleStats`
  y `aggregateMajorGroups` (primarios 100 %, sinergistas 45 %) y
  `computeMuscleBreakdown` pasa a reutilizarlos. Lógica pura en
  `src/lib/monthly-comparison.ts` (22 pruebas) y componente
  `MonthlyComparison.tsx` (9 pruebas), más 4 e2e (escritorio y móvil) que
  restauran una copia con entrenos de ambos tramos)*

## Fase 4 — Rendimiento y calidad

- [x] **F4.1** Auditar imágenes de ejercicios (`public/images/exercises`) y bajar
  el peso total del APK sin pérdida visible. *(v8.5.32 · auditoría medida y
  compresión aplicada: `screen.webp` 1024→800 px q80 y `screen-sm.webp` 512→384,
  más 13 `screen.jpg` legacy sin referencias eliminados. **9,5 MB → 4,8 MB
  (−53 %)**; 0 archivos por encima de 800 px; calidad verificada a ojo
  (SSIM 0,998 en la muestra medida). El APK debug pasa de ~17 MB a ~12 MB)*
- [x] **F4.2** Ampliar Playwright a los flujos críticos: entreno guiado completo,
  registro de peso, cambio de tema. *(v8.5.42 · `e2e/flujos-criticos.spec.js`:
  completar un entreno guiado entero —las 6 series de la rutina de prueba, con
  descanso a pantalla completa entre series— hasta el resumen, con la sesión
  guardada con todas sus series; y registrar un pesaje comprobando que sigue ahí
  tras recargar la app. El cambio de tema y la navegación ya estaban cubiertos)*
- [x] **F4.3** Revisar `cleartext: true` y `allowNavigation` amplio en
  `capacitor.config.json`: acotar dominios sin romper el puente LAN/Tailscale.
  *(v8.5.19 · resuelto por otra vía: el fallo real era el gesto ATRÁS cerrando la
  app — `@capacitor/app` + `src/lib/back-navigation.ts` — y los 63 px que el
  WebView no cubría: `viewport-fit=cover`. Verificado en emulador Android 16 con
  navegación por gestos. Queda pendiente acotar dominios en sí.)*
- [x] **F4.4** Revisar rendimiento del WebView: re-renderizados en entreno activo
  y tiempo de arranque en frío. *(v8.5.43 · medido con una sonda de renders
  (`src/lib/perf-probe.ts` + `useRenderProbe`): cada tic de 1 Hz del descanso
  repintaba la pantalla completa del entreno —6 renders de la página en 6 s—;
  ahora las pantallas de entreno, el registrador de series, el hook de última
  marca y AuthModal se suscriben por campo y el tic repinta solo el reloj
  (**6 → 1**). Nuevo `e2e/rendimiento-webview.spec.js` (3 pruebas × escritorio y
  móvil) que vigila la regla y pone tope al arranque en frío. WebView real:
  arranque en frío ~0,4 s de mediana (adb `am start -W`); export de la home:
  FCP 48–140 ms)*

## Fase 5 — Robustez de la publicación

- [x] **F5.1** Notas y novedades inmunes al límite de la API de GitHub: el canal
  raw (`ota_server/changelog.json`, regenerado en cada publicación) sirve de
  respaldo cuando la API responde 403 o deja versiones sin notas, en Ajustes →
  Novedades, el aviso pre-descarga y la bienvenida tras actualizar. *(v8.5.44 ·
  `scripts/update-changelog.mjs` regenera el archivo en cada publicación dentro
  del commit de versión; `fetchChangelog` fusiona API + canal raw y los dos
  consumidores fuerzan una consulta nueva si la copia venía sin notas; 8
  pruebas nuevas y 1 e2e con la API simulada en 403)*
- [x] **F5.2** Arreglar los 4 e2e preexistentes del sistema de diseño (textos de
  11 px en /stats y /routine/1) y dejar la suite e2e 100 % en verde. *(v8.5.45 ·
  los chips de músculos de las tarjetas de ejercicio (`ExerciseCard`) y la
  telemetría del visor 3D (`ThreeMuscleViewer`) bajaban a 11 px; el plan semanal,
  el distintivo «Nuevas» de Ajustes y el «Instalada» de Novedades tenían el mismo
  caso latente. Todo sube al suelo tipográfico de 12 px (`text-xs`) y el token
  `label-caps` de Tailwind pasa a 12 px: `design-system.spec.js` queda **20/20**
  y la suite e2e completa **170/170 en verde** (antes 165 + 4 rojos + 1 flaky);
  verificado además en el emulador con el APK de CI)*
- [x] **F5.3** Acotar `cleartext` y `allowNavigation` en `capacitor.config.json`
  sin romper el puente LAN/Tailscale (cola de F4.3). *(v8.5.46 · el APK pedía
  HTTP sin cifrar «a todo»; ahora la política vive en
  `android/app/src/main/res/xml/network_security_config.xml` — HTTP prohibido
  por defecto y permitido solo al Mac del puente (WiFi y Tailscale) y al host
  del emulador; `allowNavigation` queda vacío y el service worker deja pasar
  las peticiones de otros orígenes, que antes devolvían su respuesta de reserva
  y enmascaraban el puente. Medido en el emulador: 200 real por 10.0.2.2,
  192.168.2.107 y 100.126.164.101; example.com bloqueado con
  ERR_CLEARTEXT_NOT_PERMITTED, también en la descarga nativa. Tests:
  `seguridad-red` (manifiesto + NSC + CANDIDATE_IPS) y `service-worker`)*

## Fase 6 — Siguientes (cola)

- [x] **F6.1** Decidir el destino de la pantalla `/routine/[day]`: enlazarla
  desde algún flujo o retirarla con su test. Hoy ningún botón lleva a ella
  (el detalle de rutina abre en modal) pero los e2e la auditan. *(v8.5.47 ·
  **retirada**: ningún flujo la necesitaba — el modal la supera — así que se
  borra con su `ModeSelector` huérfano y los e2e del flujo de entreno pasan a
  recorrer el camino real home → modal; la auditoría de diseño/contraste del
  detalle se hace ahora sobre el modal abierto —que gana `role=dialog` y se
  cierra con ATRÁS de Android—, y al medirlo apareció el título del héroe
  ilegible en claro (1,01:1): corregido con `fx-on-media`)*
- [x] **F6.2** Texto corto para el HUD del visor 3D en móvil estrecho: «SIN
  MÚSCULOS TRABAJADOS AÚN» parte en dos líneas dentro de su píldora; «Sin
  músculos aún» lo deja en una. *(v8.5.48 · al medirlo, el contador activo
  «12/16 MÚSCULOS TRABAJADOS» también partía en dos líneas a 375 y 412 px, y
  al no caber el flex encogía de rebote la píldora izquierda, así que
  «360° APAGADO» se partía también: quedan «Sin músculos aún» y
  «N/16 músculos», y un e2e nuevo mide las líneas reales a 360/375/412, sin
  datos y con un entreno restaurado)*
- [x] **F6.3** Revisar `android.allowMixedContent` (sigue en `true` para que el
  puente http funcione desde la página https): documentar por qué es necesario
  o acotarlo, p. ej. sirviendo el puente por HTTPS local. *(v8.5.49 · acotado y
  no solo documentado: `allowMixedContent` pasa a `false` —el WebView ya no
  acepta contenido mixto— y el puente (:8082) y la API local (:3001), que
  también es http, salen por **petición nativa** con `CapacitorHttp` a través
  de `fetchLocal` (src/lib/http-local.ts); el network-security-config queda
  como única puerta al texto claro. 10 pruebas del helper y guardas
  anti-regresión en `seguridad-red`. Verificado en emulador: `fetch` directo
  a http bloqueado, la petición nativa responde por ambos puertos y el
  fallback OTA completo —GitHub simulado caído → puente local— pinta el
  aviso; el APK de CI se instala encima conservando datos y muestra «Tu
  aplicación está al día (v8.5.49)»)*
- [x] **F6.4** El nombre del ejercicio en hover (modo claro) queda en 3,6:1:
  `group-hover:text-primary` lo pinta en verde `#059669` sobre tarjeta
  `slate-50`. Buscar un verde del tema con 4,5:1 sobre claro sin perder el
  acento de hover. *(v8.5.50 · token nuevo `--primary-strong-rgb`: en claro
  usa el mismo verde que el texto primario del tema, `#036B4B` —6,26:1 sobre
  la tarjeta en hover y 6,55:1 sobre blanca—; en oscuro conserva el acento
  `#10B981` (6,60:1), así que el tema oscuro no cambia. Aplicado a
  ExerciseCard, ExerciseGridCard y RoutineCard. El e2e de contraste audita
  desde hoy también el estado hover —medido en Pixel 7: `rgb(3,107,75)` sobre
  `rgb(248,250,252)`— y con la clase antigua ese caso falla con 3,60:1)*

## Fase 7 — Estados y accesibilidad

- [x] **F7.1** Auditar los estados que aún nadie mide: pulsado, foco de teclado
  y hover de botones/chips (hoy solo reposo y el nombre de las tarjetas).
  *(v8.5.51 · nueva suite `e2e/estados-interactivos.spec.js`: recorre hover,
  pulsado y foco en los dos temas y mide el color real contra su fondo. Al
  medirlo aparecieron tres fallos reales: el nombre del ejercicio dentro de la
  lista de una rutina usaba `group-hover/item:text-primary` y quedaba en
  **3,77:1** en claro —pasa al token `text-primary-strong`—; el anillo de foco
  emerald-600 se quedaba en **2,96:1** sobre las superficies hundidas
  (`#DFE4EA`), así que en claro baja a `#036B4B` con el token nuevo
  `--focus-ring` (6,5:1 sobre blanco, 5,1:1 sobre la hundida); y los campos de
  peso/reps/notas apagaban el contorno con `focus:outline-none` (2 px
  transparentes) sin pintar alternativa —el color vuelve a pintarse solo con
  teclado—. 5 pruebas nuevas en `foco-teclado.test.ts` y la guarda de hover
  ampliada a los grupos con nombre)*
- [x] **F7.2** Las tarjetas del tema oscuro se saltan en la auditoría porque
  llevan degradado de fondo y el script no lo calcula: medir el píxel real bajo
  el texto (captura + lectura del color) en vez de descartarlas.
  *(v8.5.52 · nuevo `e2e/helpers/contraste-pixel.js`: oculta la tinta del texto
  con una hoja de estilo inyectada —los estilos en línea los borra React—,
  fotografía la caja del texto y lee el píxel que queda debajo, tomando la
  mediana de la muestra. Solo cuenta el fondo que de verdad se ve: se sube por
  los ancestros y se para en el primer fondo opaco, que era lo que falseaba las
  insignias `#N` (píldora `bg-primary` opaca sobre la tarjeta con degradado).
  Guardas nuevas: si algo tapa el texto —un diálogo abierto a mitad, una barra
  fija— la medición falla con el motivo en vez de medir otra cosa, y el e2e
  corta la consulta de actualizaciones a GitHub (saltaba a los 3 s y tapaba la
  pantalla), con el service worker desactivado en esa suite porque se salta
  `page.route`. Medidos **39** textos sobre degradado en `/stats` y **41** en el
  detalle de rutina; destapó cuatro fallos reales: el gris secundario del visor
  (`Motor WebGL 3D`, `Inactivo`, equilibrio postural, nombre científico) pasa de
  `zinc-500` a `zinc-400` en oscuro —**3,39-4,15:1 → 6,4-7,8:1**— y `Hipertrofia`
  de la leyenda pasa de emerald-600 a emerald-700 en claro —**3,44:1 → 5,01:1**—)*
- [x] **F7.3a** (primera mitad de F7.3) Las familias de color de TEXTO que la
  capa `html.light … !important` no cubría, porque se escribió clase a clase:
  el rojo de aviso, el ámbar, el verde de estado y los grises con `dark:`.
  *(v8.5.53 · token `--danger-text-rgb` —red-400 en oscuro, red-700 en claro—
  expuesto como `text-danger`; el verde de estado pasa a `text-primary-strong`
  (3,32:1 → 6,5:1); los 23 `dark:text-zinc-500` a `dark:text-zinc-400`
  (3,76:1 → 6,0:1, el `dark:` ganaba en especificidad a la regla global que
  elevaba el zinc-500) y el ámbar de texto a 700 (3,19:1 → 5,0:1). La inicial
  del avatar deja de estar fijada en blanco —sobre el menta por defecto daba
  **1,91:1**—: `src/lib/avatar-ink.ts` elige tinta oscura o clara por la
  luminancia del color elegido. El panel de Ajustes entra en la auditoría de
  contraste (`e2e/contrast.spec.js`) porque era la única pantalla importante
  que nadie medía, y de ahí salieron todos estos fallos. Guardas: 7 pruebas en
  `contraste-tema.test.ts` (token declarado, mínimos en los dos temas y que
  nadie vuelva a las clases que fallaban) y 5 en `avatar-ink.test.ts`)*
- [x] **F7.3b** (resto de F7.3) Sustituir las ~150 reglas `html.light …
  !important` que reescriben colores por nombre de clase por tokens de tema: el
  fallo de F6.4 nació justo de ahí (`group-hover:text-primary` no pasaba por la
  regla de `.text-primary`). F7.3a quitó de en medio las familias de texto que
  ya tienen token; queda la sustitución estructural del resto (superficies,
  bordes, estados), que toca casi toda la hoja de estilos y por eso se publica
  aparte. *(v8.5.54 · las superficies dejan de reescribirse clase a clase:
  tokens `--surface-card/panel/app/inset(-soft|-strong)`, `--hairline*`, rampas
  `--card-*`, `--skeleton-*` y `--stage-*` en `globals.css`, expuestos en
  Tailwind como `bg-card`, `bg-panel`, `bg-inset`, `border-hairline`,
  `from-card-hi`…, con **55 sustituciones en 18 componentes**; se borraron del
  tema claro los bloques de superficies, botones hundidos, degradados de
  tarjeta, hairlines y esqueletos. Destapó dos fallos reales: el `!important`
  fijaba el fondo del botón hundido y su `hover:bg-white/10` era blanco
  translúcido sobre blanco, así que pulsar «Reintentar» en Ajustes o las
  opciones del onboarding no cambiaba nada —medido: `rgba(0,0,0,0)` →
  `rgb(226,232,240)` en claro—; y el esqueleto de carga parpadeaba oscuro sobre
  la tarjeta blanca porque la lista clara era #131726/#1a2236/#161c28 y el
  degradado real #131626/#1a2238/#131626, un dígito de diferencia. El escenario
  del visor 3D se declara superficie de imagen y no tiene versión clara a
  propósito, para que el HUD no se quede sin fondo legible. Guardas: 8 pruebas
  en `superficies-tema.test.ts` (tokens en los dos temas, escenario sin claro,
  esqueleto claro, paso visible al pulsar y que ni las clases antiguas ni la
  capa `html.light` vuelvan). Queda para F7.3c el resto de familias —texto
  neutro y tonos de estado, ~500 usos con variante—)*
- [x] **F7.3c** (cierre de F7.3) Las **107 reglas `html.light … !important`**
  que siguen en `globals.css`, ahora ya sin superficies ni bordes de tema:
  tonos de estado (`amber`, `emerald`, `red`, `orange`, `blue` en sus usos con
  `hover:`/`group-hover:`/`focus:`), los grises de texto que aún se reescriben
  por clase, los oscurecedores de foto (`bg-black/*`) y los botones primarios
  hundidos. Se sustituyen por tokens igual que F7.3b —cada familia con su valor
  en los dos temas y su clase semántica— y se añade una guarda que impida que
  vuelva a crecer una capa por nombre de clase. Es el último tramo de F7.3
  antes de cerrar la Fase 7. *(v8.5.55 · la capa de 107 selectores
  `html.light … !important` desaparece: ahora hay tres niveles de tinta
  (`--ink-1/2/3-rgb` → `text-ink`, `text-ink-soft`, `text-ink-faint`), seis
  estados con su tono y su píldora (`--warning/success/info/danger/violet/
  flame-text-rgb` + `--soft-*` → `bg-warning-soft`…), un velo de imagen que
  es negro en los dos temas (`--scrim-rgb` → `bg-scrim/*`), degradado y tinta
  del botón primario, campos, cristal, elevación `shadow-md/lg/2xl` y pastilla
  del control segmentado. Los nombres antiguos (`text-white`, `text-zinc-400`,
  `text-emerald-400`…) siguen compilando porque Tailwind los resuelve contra
  esos mismos tokens: ninguna de las ~1.300 clases existentes se queda fuera
  del tema y vuelven los estados `hover:` que el `!important` anulaba. Nuevo
  ámbito `.fx-media` para el subárbol que se pinta sobre foto o sobre el
  escenario 3D —usa la tinta y los acentos oscuros en ambos temas—, que
  arregla el HUD del visor con texto oscuro sobre escenario oscuro en claro.
  **55 píldoras** pasan a clases semánticas y los velos `bg-black/*` a
  `bg-scrim/*`. La auditoría de contraste a pie de píxel destapó un fallo real
  del propio cambio: los tres paneles de métricas del visor se habían quedado
  con velo negro sobre la tarjeta blanca (**2,42:1**); pasan a `bg-inset`.
  Guardas: 8 pruebas en `tema-tokens.test.ts` (tokens en los dos temas, 4,5:1
  sobre tarjeta/fondo/píldora para los seis estados, velo y escenario sin
  versión clara, **cero reglas `html.light` por clase**, máximo 2 colores
  forzados y que ni `bg-amber-500/10` ni `bg-black/` vuelvan). Suite completa:
  **475 pruebas en Vitest** y **195 e2e en verde**)*

## Fase 8 — Historia y progreso consultable

- [x] **F8.1** El historial se puede filtrar **por grupo muscular** (pecho,
  espalda, hombros, brazos, piernas, core), combinado con el periodo y el modo
  que ya existían. Cada sesión dice qué grupos trabajó y, con un grupo elegido,
  una tira resume cuántas sesiones y cuánto volumen efectivo lleva. El grupo
  sale del motor biomecánico por músculos **primarios** —un press de banca es
  pecho, aunque el tríceps ayude—, con las mismas cifras que Estadísticas.
  Criterio: filtrar «Piernas» + «Este Mes» deja exactamente las sesiones de
  pierna del mes, el resumen coincide con el motor y «Todos» lo deshace; claro
  y oscuro medidos. *(v8.5.56 · `src/lib/history-filters.ts` con **28 pruebas**;
  barra de siete chips bajo el filtro de modo, tira de resumen y etiquetas de
  grupo en cada tarjeta; e2e nuevo `history-group-filter.spec.js`, **9 en
  verde** en escritorio y móvil —incluida la auditoría de contraste a pie de
  píxel en los dos temas— y capturas reales a 412 px)*
- [x] **F8.2** Control de Peso con **tendencia y objetivo**: además del punto
  del día, una media móvil de 7 días que no se asuste con la oscilación diaria
  (±1 kg) y una línea de objetivo con lo que falta y a qué ritmo se va. Sin
  objetivo elegido, la tarjeta invita a fijarlo; sin pesajes suficientes, dice
  cuántos faltan en vez de fingir una línea. *(v8.5.57 · media de **ventana de
  calendario** `[fecha−6 d, fecha]` y cambio semanal por regresión de las
  medias de 28 días en `src/lib/weight-trend.ts` (**28 pruebas**); objetivo
  por usuario en `src/lib/weight-goal.ts` (**10 pruebas**); tarjeta bajo el
  botón de registrar —para no sacar la acción principal de la primera
  pantalla—, formulario de 16 px y objetivo dibujado en la gráfica con su
  etiqueta; e2e `weight-trend.spec.js`, **6 en verde** en escritorio y móvil
  con contraste a pie de píxel de la tarjeta en los dos temas)*
- [x] **F8.3** **Recordatorio diario de entreno** con notificación local:
  hora elegida por el usuario, permiso pedido en el momento de activarlo y
  ningún aviso si ya se entrenó ese día. Si el permiso se deniega, se explica
  en claro y el interruptor vuelve a apagado (nada de promesas falsas).
  *(v8.5.58 · `@capacitor/local-notifications` 8.3.1; lógica pura en
  `src/lib/training-reminder.ts` (**25 pruebas**) y puente nativo en
  `src/lib/local-notifications.ts` (**12**), más **6** del componente. Se
  programan **7 avisos de una vez** —una semana— con identificadores fijos
  (7301–7307), y se reprograman al abrir la app, al terminar un entreno y al
  volver del segundo plano: así el aviso de hoy desaparece en cuanto hay una
  sesión terminada y los días siguientes sobreviven a reinicios y a días sin
  abrir la app. Las sesiones a medias no cuentan. El permiso se pide solo al
  encender el interruptor; si se deniega, vuelve a apagado con el motivo. En
  el navegador la sección no finge: avisa de que los avisos con la app cerrada
  necesitan la app instalada y el interruptor no se puede encender. e2e
  `training-reminder.spec.js` (**4 en verde** en escritorio y móvil, con
  contraste a pie de píxel en los dos temas); verificado en emulador Android
  16 con el APK real —el plugin recibió y programó las 7 notificaciones, una
  por día a las 19:00—)*

## Fase 9 — Interrupciones y continuidad

Con la Fase 8 cerrada, lo que queda por pulir es lo que la app hace **mientras
se usa**: cuándo interrumpe con un diálogo, qué abre al tocar un aviso y qué
recuerda entre arranques. Son cambios pequeños, pero se notan a diario.

- [x] **F9.1** **El aviso de actualización no interrumpe un entreno**: hoy,
  si hay una versión nueva, el diálogo salta a los 3 s del arranque aunque la
  sesión esté en marcha, justo cuando el usuario está entre series. Debe
  esperar a que el entreno termine (o se abandone) y entonces mostrarse; la
  comprobación manual desde Ajustes → Comprobar Actualizaciones responde
  siempre al momento.
  *(v8.5.59 · el aviso se **guarda** mientras haya una sesión sin terminar y
  sale **2,5 s después** de terminarla o abandonarla —el respiro deja ver el
  resumen—, sin volver a preguntar a GitHub. La condición vive en
  `src/lib/update-gate.ts` (**7 pruebas**: rutina con sesión a medias, sin
  rutina, resumen recién abierto, sesión ya completada y sin estado) y la
  espera en `UpdateChecker` (**5 pruebas de componente**, con temporizadores
  falsos: no sale entre series, sale al abandonar, al terminar y al forzar a
  mano). e2e nuevo `update-during-workout.spec.js` (**4 en verde**, escritorio
  y móvil), que además comprueba que el diálogo aparece en el resumen al
  guardar y salir. El chunk del APK publicado es idéntico al export probado.)*
- [x] **F9.2** **Tocar el recordatorio abre la app en la sesión de hoy**: la
  notificación ya lleva `extra.route`, pero nadie la escucha, así que al
  tocarla la app se abre donde quedara. Escuchar
  `localNotificationActionPerformed` y llevar a la sesión que toca hoy (la
  misma que resuelve `sesionDeHoy()`), no a la home a ciegas.
  *(v8.5.60 · el aviso ahora apunta a `/workout/hoy`, una pantalla que resuelve
  el día **al tocarlo** con `sesionDeHoy()` —el mismo criterio que la home—, así
  que un aviso del lunes tocado el martes abre la sesión del martes. Si hay un
  entreno a medias vuelve a él sin pisarlo; en descanso o sin plan, a la home.
  Los avisos ya programados con `route: "/"` se tratan igual, sin esperar siete
  días a que caduquen. Decisión pura en `src/lib/notification-route.ts`
  (**15 pruebas**), escucha en `NotificationOpenHandler` y `e2e` nuevo
  `notificacion-sesion-hoy.spec.js` (**6 en verde**, escritorio y móvil).
  Verificado en emulador Android 13 con el APK real: aviso en la barra, app
  cerrada, toque → abre **Día 2** en guiado; segundo toque con la sesión
  abierta → vuelve a ella sin reiniciar el cronómetro.)*
- [x] **F9.3** **«Ahora no» en el aviso de actualización se recuerda**: el
  diálogo no guarda nada, así que vuelve a saltar a los 3 s del siguiente
  arranque, y del otro. Recordar el descarte hasta el día siguiente (o hasta
  que haya otra versión) sin dejar de poder actualizar a mano.
  *(v8.5.61 · el «no» se guarda por versión y día local: no vuelve a saltar
  hasta la medianoche ni mientras sea la misma versión; en cuanto se publica
  otra, avisa, y la comprobación manual de Ajustes responde siempre. El aviso
  gana un botón explícito «Ahora no» —la X hace lo mismo— con el recordatorio
  de que no volverá hasta mañana. Decisión pura en
  `src/lib/update-dismissal.ts` (**16 pruebas**), **4 de componente** y `e2e`
  nuevo `aviso-actualizacion-ahora-no.spec.js` (**8 en verde**, escritorio y
  móvil) que reabre la app, cambia el día, publica otra versión y audita el
  contraste del diálogo en los dos temas.)*

## Fase 10 — El APK que se publica

La Fase 9 cerró el ciclo de interrupciones. Lo que queda por vigilar es lo
que ocurre **después de compilar**: el APK de release pasa por R8 y por el
empaquetado, y lo que se prueba en desarrollo puede no cumplirse en el móvil.
Estas tareas miran el artefacto, no el código fuente.

- [x] **F10.1** **La app deja de cerrarse al comprobar permisos**: con
  `minifyEnabled true`, R8 en modo completo borra los tipos de anotación de
  Capacitor (`@CapacitorPlugin`, `@Permission`…) porque ninguna regla los
  conserva; `PluginHandle.pluginAnnotation` queda en null y
  `Bridge.getPermissionStates()` se compila como un `throw null`, así que el
  primer `checkPermissions()` de un plugin mata el proceso en el hilo
  CapacitorPlugins. Está medido en el DEX del APK v8.5.61. Hoy FORTIXAM se
  cierra al abrir Ajustes con el recordatorio encendido (la sección consulta
  el permiso al montar) y al intentar encenderlo. Deben conservarse el handle
  y las anotaciones en `proguard-rules.pro`, con guarda que impida perderlas,
  y verificarse en el APK de release real.
  *(v8.5.62 · dos reglas en `proguard-rules.pro` —`-keep class
  com.getcapacitor.PluginHandle { *; }` y `-keep @interface
  com.getcapacitor.** { *; }`— y **4 pruebas** en `r8-capacitor.test.ts` que
  vigilan el build de release, el keep del handle y el de las anotaciones. El
  DEX del APK de release deja de acabar en `throw null` y vuelve a iterar
  `CapacitorPlugin.permissions()`. Verificado en emulador Android 16 con el
  APK minificado: Ajustes abre con el recordatorio encendido sin cerrarse, el
  interruptor enciende, pide permiso y programa los 7 avisos.)*
- [x] **F10.2** **La tarjeta de tendencia de Peso pierde el borde**: el bloque
  del objetivo en `/weight` usa `border-t` sobre un contenedor de más de
  240 × 90 px, que el sistema visual prohíbe (las superficies no llevan
  borde). Deja en rojo `design-system` y `flujos-criticos` en escritorio y
  móvil desde F8.2. Debe ser una línea de 1 px (`h-px bg-[var(--fx-hairline)]`)
  y la suite e2e completa debe volver a verde.
  *(v8.5.63 · el `border-t` del contenedor de 340 × 117 px pasa a una línea
  real de 1 px —`h-px bg-[var(--fx-hairline)]`— con el mismo espaciado, y las
  tres aserciones del e2e de registro de peso se alinean con la coma decimal
  española que la app muestra desde F8.2. `design-system` y `flujos-criticos`
  vuelven a verde en escritorio y móvil; suite e2e completa: 231 pasan, 0
  fallan, 3 saltadas.)*
- [x] **F10.3** **La CI mira el APK que publica**: el job de release hoy solo
  comprueba que el APK existe. Debe desensamblar el DEX y fallar si
  `Plugin.getPermissionStates()` vuelve a contener un `throw null`, que es el
  defecto que se coló en v8.5.58–v8.5.61 sin que ninguna puerta lo viera.
  *(v8.5.64 · `scripts/verify-apk-dex.mjs` —con la lógica pura en
  `scripts/lib/apk-dex.mjs`— abre el APK recién compilado, extrae sus
  `classes*.dex` y los desensambla con `dexdump` para mirar el bytecode: falla
  si el método contiene un `throw` de un valor cero, si queda por debajo de
  10 instrucciones o si desaparece. El workflow lo ejecuta **antes** de subir
  la release, así que un APK roto ya no se publica. **11 pruebas** en
  `apk-dex-guard.test.ts`, entre ellas las dos mitades reales: el DEX de
  v8.5.61 falla (`const/4 v0, #0 · throw v0`) y el de v8.5.63 pasa
  (94 instrucciones, invoca `permissions()`). En local: `npm run verify:apk`.)*

## Fase 11 — La app con datos reales

> Fase 10 cerró el plan original. Esta fase recoge lo que solo se ve cuando la
> app tiene historial: estados que ninguna auditoría visitaba y que, al
> medirlos, destapan defectos reales.

- [x] **F11.1** **La auditoría de diseño entra en Peso con pesajes**: el e2e
  auditaba `/weight` solo en su estado vacío, así que la tarjeta del último
  pesaje —su gráfica, sus etiquetas y su separador— no se medía nunca. Debe
  restaurar una copia con pesajes y un objetivo, auditar ese estado real y
  corregir lo que destape: las etiquetas de mínimo, máximo y objetivo se
  pintaban a 8 px, el número grande metía 51 px de tinta en una caja de 48 y
  el bloque de la gráfica usaba `border-t`.
  *(v8.5.65 · las tres etiquetas de la gráfica suben a 12 px —el suelo
  tipográfico del sistema— con sus desplazamientos ajustados para que no
  choquen entre sí ni se salgan del lienzo; el número de 48 px pasa a
  `leading-[1.15]` (55,2 px de caja para 51 de tinta); el `border-t` del
  bloque se sustituye por una hairline de 1 px; y `design-system` gana una
  prueba que restaura una copia con pesajes y objetivo y audita ese estado,
  con los helpers `openSettings`/`restoreBackup` extraídos a
  `e2e/helpers/backup.js` para no duplicarlos. Los dos specs afectados:
  **28/28 en verde** en escritorio y móvil; **646 pruebas** de Vitest.)*
- [x] **F11.2** **La auditoría de contraste entra en Peso con pesajes**: hoy
  `/weight` solo se mide vacío, así que la tarjeta del último pesaje —la cifra
  grande, la diferencia, IMC/mínimo/máximo y las etiquetas de la gráfica—
  queda fuera de la medición a pie de píxel. Debe restaurar una copia con
  pesajes y objetivo, auditar ese estado en los dos temas y corregir lo que
  destape. Las etiquetas de la gráfica usan cian (`#00E1FF`) y ámbar
  (`#F59E0B`) crudos: en oscuro dan 11,9:1 y 8,8:1, pero sobre tarjeta blanca
  se quedan en **1,6:1 y 2,1:1** por cálculo, por debajo del mínimo de 4,5:1.
  *(v8.5.66 · `contrast.spec.js` gana la prueba «/weight con pesajes y
  objetivo» en los dos temas: restaura 10 pesajes y un objetivo de 75 kg y
  exige que las tres etiquetas de la gráfica estén pintadas antes de medir.
  En claro destapó las dos previstas —«76,0» a **1,59:1** y «80,1» a
  **2,15:1**—; el resto de la tarjeta ya pasaba. Las etiquetas, los dos
  marcadores y la media 7d dejan los colores crudos y usan `--chart-min` /
  `--chart-max`, que salen de los tonos de estado como texto: cian y ámbar en
  oscuro, **cyan-700 (5,4:1)** y **amber-800 (7,1:1)** sobre blanco. La copia
  con pesajes vive en `e2e/helpers/peso-datos.js`, compartida con la auditoría
  de diseño. Los tres specs afectados: **40/40 en escritorio y 40/40 en
  móvil**; Vitest **646**.)*

## Fase 12 — Tus datos, tus cifras

> Fase 11 cerró el plan original. Esta fase corrige datos que la app da por
> supuestos: el primero, la altura con la que calcula el IMC.

- [x] **F12.1** **La altura del IMC se puede ajustar**: Control de Peso calcula
  el IMC con una altura fija de 1,75 m, así que una persona de 1,60 m ve una
  cifra que no es la suya y la etiqueta «IMC Est.» no se puede quitar nunca.
  Debe poder fijarse la altura real en Ajustes (en cm), guardarse por usuario
  en el dispositivo, aplicarse al instante en el cálculo y decir en la pantalla
  de Peso qué altura se está usando; sin altura guardada se mantiene 1,75 m,
  pero marcada como estimada.
  *(v8.5.67 · `src/lib/body-height.ts` guarda la altura por usuario en el
  dispositivo (120–230 cm; 1,75 m estimada si no hay) y calcula el IMC con las
  categorías OMS. Ajustes gana `BodyHeightSection`, con campo de 16 px y
  botones de 48 px; Control de Peso muestra la altura usada bajo el IMC y
  escucha el evento `fortixam:body-height-changed`, así que el cambio se aplica
  al cerrar Ajustes sin recargar. 14 pruebas de lógica y 4 de componente
  (**664** en Vitest); `altura-imc.spec.js` **6/6** en escritorio y móvil
  (cambio al instante, persistencia, rechazo de 300 cm y contraste en los dos
  temas). La auditoría de diseño destapó que, al crecer la celda, la fila
  IMC/Mínimo/Máximo llevaba un `border-t`: pasa a hairline de 1 px.
  `design-system`, `contrast` y `weight-trend`: **78 pasan** —las dos de
  contraste de Estadísticas en oscuro necesitaron reintento, como ya pasaba—.)*

## Fase 13 — Del móvil al día a día

> Fase 12 cerró el plan anterior el 11 de noviembre y el cron se quedó dormido
> 29 días porque el monitor no tenía nada nuevo que leer. Esta fase existe para
> que la app deje de ser algo que abres y pase a ser algo que está: en la
> pantalla de inicio, en la notificación, en tu reloj y en tu historial de salud.
> Dos de las ideas originales ya estaban hechas y no se repiten: la pantalla se
> mantiene encendida durante el entreno (`useWakeLock`) y los recordatorios
> diarios son la v8.5.58.

- [x] **F13.1** **La sesión de hoy, en la pantalla de inicio del móvil**: abrir
  la app para saber qué toca es fricción innecesaria. Debe existir un widget de
  Android (AppWidget + Glance o RemoteViews) que muestre el nombre de la sesión
  de hoy, su duración y la racha, resuelto con `sesionDeHoy()` para que coincida
  con la home; en día de descanso lo dice, y sin plan invita a elegirlo. Al
  tocarlo abre `/workout/hoy`. Se actualiza al terminar un entreno, al cambiar
  de plan y cada medianoche.
  *(v8.5.69 · `src/lib/home-widget.ts` resume la semana entera en un snapshot
  usando la misma `sesionDeHoy()` que la home, así que el widget no puede
  contradecirla; `HomeWidgetSync` lo empuja al nativo, que lo guarda en
  SharedPreferences y pinta con `HomeWidgetProvider` (AppWidgetProvider +
  RemoteViews, sin dependencias nuevas). A medianoche cambia de día con una
  alarma, sin abrir la app. Estados de entreno, descanso, descanso opcional, sin
  plan y HECHO HOY; el toque lanza `fortixam://workout/hoy`, que
  `NotificationOpenHandler` resuelve. Se actualiza al terminar un entreno, al
  cambiar de plan y cada medianoche. 18 pruebas nuevas (**682** en Vitest),
  `assembleDebug` en verde y verificado en emulador Android 16: el snapshot
  aparece en `shared_prefs/fortixam_home_widget.xml`, el widget se coloca y
  pinta «Descanso opcional · Empuje · Tirón (recomendado)».)*

- [x] **F13.2** **Las calorías del entreno llegan a Health Connect**: hoy el
  gasto se calcula pero se queda dentro de la app. Debe escribirse una sesión de
  ejercicio en Health Connect al terminar un entreno (tipo, inicio, fin y
  calorías estimadas), pidiendo el permiso en ese momento y explicando en claro
  si se deniega; sin permiso la app sigue funcionando igual. La escritura va
  detrás de un interruptor en Ajustes, apagado por defecto.
  *(Criterio: una sesión terminada aparece en Health Connect con datos
  coherentes; desactivado no escribe nada; sin permiso no falla.)*
  *(v8.5.70 · interruptor «Salud» en Ajustes que pide el permiso al encenderse y
  lo apaga solo si se revoca; `src/lib/calorias.ts` estima con MET (fuerza 5,
  HIIT 8, cardio 7), acota el peso a 30–250 kg y la duración a 5 h, y
  `src/lib/health-connect.ts` escribe por el plugin nativo
  `HealthConnectPlugin` → `HealthConnectBridge` (ExerciseSessionRecord +
  TotalCaloriesBurnedRecord, idempotente por el id de la sesión). Alias
  `ViewPermissionUsageActivity` para Android 14+ y pantalla de privacidad.
  **702 pruebas** en Vitest (20 nuevas) y `assembleDebug` en verde. Verificado
  en emulador Android 16: tras terminar «Día 1: Empuje» el plugin responde
  `ok:true` con dos `recordIds` y Health Connect lo lista como «9:05–9:06 ·
  FORTIXAM · Strength training · Día 1: Empuje» con 3 kcal.)*

- [x] **F13.3** **El historial se puede abrir en una hoja de cálculo**: la copia
  de seguridad es un JSON que no se puede leer en Excel. Debe poder exportarse
  el historial a CSV —una fila por serie, con fecha, rutina, ejercicio, peso,
  reps, RPE y volumen— respetando el filtro activo, con coma decimal española y
  codificación que Excel abra sin romper acentos. Usa el mismo camino nativo de
  `backup-save.ts` para guardarlo y compartirlo.
  *(Criterio: el CSV se abre en Excel y en Numbers, los acentos salen bien y las
  filas cuadran con lo que muestra el Historial.)*
  *(v8.5.71 · botón «Exportar a CSV» en el Historial con el número de series que
  se van a exportar; una fila por serie con fecha, rutina, ejercicio, serie,
  peso, reps, RPE, volumen y completada, en el mismo orden y con los mismos
  filtros que la lista. `src/lib/history-csv.ts` es puro: separador `;`, coma
  decimal, BOM UTF-8 y CRLF (RFC 4180), neutraliza fórmulas y cae a las reps
  prescritas del catálogo. Reutiliza el camino nativo de `backup-save.ts`
  (`saveTextFileViaShare`) y la descarga clásica en web. **19 pruebas** nuevas y
  e2e `history-csv.spec.js` que descarga el archivo real y comprueba BOM,
  cabecera, decimales y filas filtradas; **721** en Vitest. El archivo
  descargado se validó además con un lector CSV: UTF-8 con BOM, CRLF y 11
  columnas por fila.)*

- [x] **F13.4** **Fotos de progreso con comparador**: el peso dice una parte y
  el espejo la otra. Debe poder adjuntarse una foto por fecha (cámara o galería),
  guardada en el dispositivo, con una vista que ponga dos fechas lado a lado y
  su diferencia de peso. Sin subida a servidor. La foto se comprime antes de
  guardarla y se puede borrar desde la propia ficha.
  *(Criterio: dos fotos de fechas distintas se ven a la vez, la app no pide
  permiso de cámara hasta que se usa y borrar una foto libera el espacio.)*
  *(v8.5.72 · tarjeta «Fotos de progreso» en Control de Peso, debajo de la
  tendencia: una foto por fecha con `input type="file" capture` —la cámara del
  sistema se abre solo al tocar «Hacer foto», sin permiso de cámara en el
  manifiesto ni `getUserMedia`—, comprimida en el móvil a 1280 px de lado y JPEG
  al 72 % antes de guardarla. El comparador pone la más antigua y la más
  reciente lado a lado (o las fechas que se elijan) con la diferencia de peso y
  los días; el peso de cada fecha se rellena solo desde los pesajes. Las fotos
  viven en su propia base IndexedDB (`fortixam-progress-photos`), fuera de la
  sincronización y de la copia de seguridad; borrar una foto la elimina de
  verdad (sin lápida) y el contador de espacio baja. **19 pruebas** nuevas
  (**740** en Vitest) y `e2e/progress-photos.spec.js` **4/4** en escritorio y
  móvil: 1500×2000 → 960×1280, bytes menores que el original, comprobado contra
  IndexedDB, −4,1 kg en 27 días, persistencia tras recargar, borrado con el
  espacio liberado y 0 peticiones de cámara. `design-system` y `contrast` de
  `/weight` en verde en los dos temas.)*

- [x] **F13.5** **Un objetivo semanal de volumen, no solo diario**: ahora se ve
  el volumen por sesión y por mes, pero no si la semana va como debía. Nueva
  tarjeta en Estadísticas con el volumen efectivo de la semana en curso frente a
  la media de las cuatro anteriores, con el mismo reparto por grupo muscular y
  un aviso cuando la semana va por debajo del 60 % a falta de dos días. Reutiliza
  `accumulateMuscleStats` para no duplicar el cálculo.
  *(Criterio: las cifras coinciden con la comparativa mensual y el aviso no sale
  los días de descanso ni en semanas sin historial.)*
  *(v8.5.73 · tarjeta «Objetivo Semanal» en Estadísticas, entre el mapa de
  constancia y la gráfica de récords: volumen efectivo de la semana en curso
  (lunes-domingo en hora local) frente a la media de las cuatro semanas
  anteriores, dos barras por grupo muscular (pecho, espalda, hombros, brazos,
  piernas y core) y aviso ámbar cuando la semana va por debajo del 60 % en los
  dos últimos días. No avisa en descanso obligatorio (sí en el opcional del
  sábado) y las semanas sin entreno no cuentan como cero en la media; sin
  historial no hay media ni aviso. Lógica pura en `src/lib/weekly-goal.ts`
  (26 pruebas) y `src/components/ui/WeeklyGoal.tsx` (9), **35 pruebas** nuevas
  (**775** en Vitest) y `e2e/weekly-goal.spec.js` **10/10** en escritorio y móvil
  con auditoría de contraste a pie de píxel en los dos temas.)*

- [x] **F13.6** **El entreno se controla sin sacar el móvil del bolsillo**: con
  la pantalla bloqueada no hay forma de pasar de serie ni de saltar el descanso.
  Debe añadirse una notificación persistente durante la sesión con acciones
  (completar serie, saltar descanso, terminar) que funcione con el móvil
  bloqueado, y controles por los botones de volumen cuando la app está en primer
  plano. Se retira sola al terminar o abandonar el entreno.
  *(Criterio: con la pantalla apagada se completa una serie y se salta el
  descanso; la notificación desaparece al terminar; sin sesión activa no hay
  notificación.)*

---

## Fase 14 — Pulir lo que ya se usa

> La Fase 13 cerró el 15 de diciembre con la notificación del entreno (v8.5.85) y
> dejó la app con widget, Health Connect, CSV, fotos de progreso, objetivo
> semanal y control desde la pantalla bloqueada. Esta fase no añade otra capa:
> vuelve sobre lo que ya existe para que se sienta terminado — repetir, avisar,
> unificar iconos, vigilar la estética en CI y dar a la notificación su último
> detalle.

- [x] **F14.1** **Repetir un entreno del historial**: cuando un entreno se repite
  cada semana, buscarlo en la rutina otra vez es trabajo de más. Debe haber un
  «Repetir» en la ficha de una sesión pasada que abra la misma rutina o rutina
  personalizada, con los mismos ejercicios en el mismo orden y, si se quiere, con
  los pesos de aquel día precargados; si la rutina ya no existe, avisa en claro
  y ofrece abrir el historial sin romperse.
  *(Criterio: repetir una sesión de ayer deja la sesión lista para empezar con
  los mismos ejercicios; una rutina borrada no da error.)*
  *(v8.5.86 · botón «Repetir entrenamiento» en la ficha expandida del historial:
  busca la rutina por su título —propias y de fábrica— o por día si la sesión
  antigua no guardó nombre, arranca en el mismo modo con los pesos de aquella
  sesión precargados y, si la rutina se borró, muestra un aviso claro sin salir
  del historial. 4 pruebas de lógica, 2 e2e y capturas reales.)*

- [x] **F14.2** **Aviso de estancamiento**: si un ejercicio lleva tres sesiones
  seguidas con el mismo peso y las mismas repeticiones, la app debe decirlo en
  la ficha del ejercicio con una sugerencia concreta (subir una serie, bajar
  peso y subir reps, cambiar el rango). Se calcula con el historial local, sin
  red, y no debe saltar en ejercicios con menos de tres registros.
  *(Criterio: tres sesiones idénticas muestran el aviso; añadir una serie lo
  quita; no sale con menos de tres datos.)*
  *(v8.5.89 · `src/lib/stagnation.ts` compara la marca completa de cada sesión
  —peso, repeticiones y número de series— desde la más reciente hacia atrás; la
  ficha del ejercicio del catálogo muestra la marca repetida y una sugerencia
  concreta: subir una serie si está en el tope del rango, bajar peso y subir
  repeticiones si está dentro y cambiar el rango a la cuarta sesión igual.
  Reconoce el ejercicio por id o nombre, ignora sesiones a medias y no avisa
  con menos de tres registros. 14 pruebas de lógica, 4 de componente y 3 e2e en
  escritorio y móvil.)*

- [x] **F14.3** **Iconografía coherente**: el cuestionario del coach sigue
  mezclando emojis con iconos de lucide. Debe quedarse un solo grosor y tamaño
  óptico en toda la app; los emojis decorativos del cuestionario pasan a iconos
  con el mismo trazo, y las pruebas que cuentan iconos siguen en verde.
  *(Criterio: no queda ningún emoji en la UI salvo avatares y estados de éxito,
  y las pantallas no cambian de retícula.)*
  *(v8.5.90 · `src/lib/iconografia.ts` define el mapa único de iconos por
  objetivo, compartido por el cuestionario del coach y el modal de planes; los
  emojis decorativos de planes, logros, historial, peso, detalle de rutina,
  constructor, ajustes de voz, día de descanso y resumen del entreno pasan a
  iconos de lucide con el trazo por defecto (2), y los logros guardan el
  componente de icono en vez de una cadena. Guard de fuentes en
  `src/lib/iconografia.test.tsx` (4 pruebas), 843 pruebas en Vitest y
  `e2e/iconografia.spec.js` 4/4 en escritorio y móvil.)*

- [x] **F14.4** **Pruebas visuales que sujeten el rediseño**: las capturas de
  referencia a 390 px de las cuatro pantallas clave —Inicio, Hoy, Estadísticas y
  Peso— en claro y oscuro deben compararse en CI con un umbral de diferencia.
  Tienen que generar la referencia los tests, no ir a mano, y el umbral debe
  permitir cambios de datos pero no de layout; si falta el navegador del CI se
  salta con un aviso visible, nunca en silencio.
  *(Criterio: un cambio de color de un botón hace fallar la comparativa; mover
  un párrafo no; el job dura menos de dos minutos.)*
  *(v8.5.91 · `e2e-visual/` captura Inicio, Hoy, Estadísticas y Peso a 390 × 844
  con reloj fijado y datos de ejemplo, en claro y oscuro: 8 referencias PNG que
  solo escribe el propio test con `npm run test:visual:update`. El comparador
  `scripts/lib/visual-diff.mjs` reduce al 25 %, desenfoca 4 px y mide distancia
  YIQ por píxel: falla si más del 0,3 % de la imagen reducida cambia de color,
  así que un botón que cambia de color o un bloque que se desplaza rompen la
  prueba mientras que un número distinto o un párrafo movido no. 7 pruebas en
  `src/lib/visual-diff.test.ts`, 850 pruebas en Vitest (80 archivos) y
  `npm run test:visual` 8/8 en 6,8 s. `.github/workflows/visual.yml` lo corre en
  cada push a `main` y en cada pull request; si falta Chromium deja aviso en
  anotación, resumen del job y `test-results/visual-skip.txt`, nunca en
  silencio.)*

- [x] **F14.5** **Cuenta atrás del descanso en la notificación**: la notificación
  del entreno ya permite completar serie y saltar descanso, pero durante el
  descanso no dice cuánto queda. Debe mostrar los segundos restantes
  actualizados cada segundo y, al acabar el descanso, avisar con el texto en vez
  de quedarse en 0; al cambiar de serie se reinicia sin recrear la notificación.
  *(Criterio: el contador baja mientras corre el descanso y desaparece al
  completar la serie; sin sesión activa no hay notificación.)*
  *(v8.5.92 · durante el descanso la notificación muestra los segundos restantes
  en formato `m:ss` y se actualiza cada segundo; al acabar pasa al texto de la
  serie —nunca «0:00»— y al cambiar de serie el contador se reinicia con
  `update` sobre la misma notificación, sin volver a crearla. La lógica vive en
  `textoDescansoNotificacion` de `src/lib/workout-control.ts` y el puente en
  `WorkoutControlsSync.tsx`; 7 pruebas nuevas de lógica, 3 de componente y 860
  pruebas en Vitest.)*

- [x] **F14.6** **Exportar e importar tus rutinas**: una rutina propia del
  constructor no se puede pasar a otro móvil ni recuperar si se pierde. Debe
  poder exportarse en JSON legible (nombre, ejercicios, series, repeticiones o
  segundos) y volver a importarse, con validación del contenido y un aviso claro
  si el archivo no es válido; las rutinas importadas conviven con las de
  fábrica y se pueden borrar.
  *(Criterio: exportar, borrar y reimportar deja la rutina igual; un JSON roto o
  de otra app no rompe la importación.)*
  *(v8.5.93 · `src/lib/routine-transfer.ts` escribe la rutina en un JSON legible
  con claves en español —`nombre`, `ejercicios`, `series`, `repeticiones` o
  `segundos`, `descanso`— y la valida al importar: JSON roto, archivo de otra
  app, copia de seguridad de FORTIXAM, rutina sin nombre o sin ejercicios y
  ejercicios sin series, repeticiones o segundos se rechazan con un mensaje
  concreto sin romper la pantalla. `saveRoutine` completa `ownerUserId` y
  `createdAt`, así que las rutinas guardadas o importadas aparecen por fin en
  «Mis Rutinas»; cada tarjeta de la lista gana su botón de exportar (compartir
  nativo en el APK, descarga en web) e «Importar rutina» está siempre visible.
  22 pruebas nuevas de lógica llevan Vitest a 882; `e2e/routine-export-import.spec.js`
  3/3 en escritorio y móvil: ida y vuelta con descarga real, HIIT con segundos y
  rechazo de archivos inválidos.)*

---

## Fase 15 — Tus rutinas y tu copia, a salvo

> La Fase 14 se cerró el 22 de diciembre con la exportación de rutinas
> (v8.5.93). Esta fase remata lo que rodea a los datos propios: que la copia de
> seguridad no se olvide de las rutinas, que se puedan duplicar, que un borrado
> se pueda deshacer, que viajen todas juntas y que se encuentren cuando se
> acumulan.

- [x] **F15.1** **La copia de seguridad se lleva también tus rutinas**: hoy
  «Exportar Copia de Seguridad» guarda entrenamientos, pesajes y marcas por
  ejercicio, pero una rutina propia del constructor se pierde al restaurar en
  otro móvil. El archivo debe incluir las rutinas propias y al restaurarlo
  volver a «Mis Rutinas» sin duplicar las que ya estén, con el resumen de
  restauración diciendo cuántas rutinas entraron. Las copias antiguas sin
  rutinas deben seguir restaurándose igual.
  *(Criterio: crear una rutina, exportar la copia, borrarla y restaurar la copia
  la deja en «Mis Rutinas» igual y lista para empezar; una copia sin rutinas no
  rompe la restauración.)*
  *(v8.5.94 · `src/lib/backup.ts` añade `routines` al archivo —las rutinas
  propias del constructor y las importadas— y las valida al leer: las copias
  antiguas sin `routines` siguen restaurándose igual, una copia solo con
  rutinas ya no se rechaza como vacía y una rutina con ejercicios incompletos
  se sanea o se descarta sin romper el resto. Al restaurar,
  `planRoutineRestore` las guarda con el dueño de este dispositivo para que
  vuelvan a «Mis Rutinas» sin duplicar las que ya estén (mismo id o mismo
  contenido), el resumen dice cuántas rutinas entraron («1 rutina», «2
  rutinas») y la lista se recarga sola con `ROUTINES_CHANGED_EVENT`. 8 pruebas
  nuevas de lógica llevan Vitest a 916; `e2e/backup-json.spec.js` 5/5 en
  escritorio y móvil: crear la rutina, exportar la copia, borrarla, restaurarla
  y verla igual y lista para iniciar, y una segunda restauración no la
  duplica.)*

- [ ] **F15.2** **Duplicar una rutina guardada**: para variar un día sin
  estropear el original, cada rutina de «Mis Rutinas» debe poder duplicarse en
  un toque. La copia se llama «Título (copia)», tiene identidad propia y se
  abre en el constructor para retocarla; el original queda intacto.
  *(Criterio: duplicar y cambiar una serie deja la original igual; la copia
  aparece en la lista, se puede iniciar y se puede borrar.)*

- [ ] **F15.3** **Deshacer al borrar una rutina**: el borrado pide confirmación,
  pero un toque equivocado se lleva la rutina para siempre. Tras borrar debe
  quedar un aviso de unos 5 segundos con «Deshacer» que la devuelva a «Mis
  Rutinas» tal y como estaba; si no se pulsa, desaparece y el borrado persiste.
  *(Criterio: borrar y pulsar «Deshacer» recupera la rutina y se puede iniciar;
  no pulsar o recargar mantiene el borrado.)*

- [ ] **F15.4** **Todas tus rutinas en un solo archivo**: además de exportar de
  una en una, «Mis Rutinas» debe ofrecer «Exportar todas» en un único JSON
  legible con la lista de rutinas, e importar un archivo que traiga varias de
  golpe. La importación valida todas antes de guardar ninguna: si una no es
  válida, no entra ninguna y se dice cuál falla. Los archivos de una sola rutina
  de F14.6 deben seguir funcionando.
  *(Criterio: exportar tres rutinas, borrarlas e importar el archivo devuelve
  las tres iguales; un lote con una rota no guarda ninguna y avisa.)*

- [ ] **F15.5** **Encontrar tu rutina en «Mis Rutinas»**: cuando la lista
  crece, hay que poder buscar por nombre de rutina o de ejercicio, con un campo
  de 16 px que filtre al escribir y diga «Sin resultados» si no hay
  coincidencias; con la lista corta (menos de 5) el buscador puede estar oculto
  para no meter ruido. La lista debe mostrar las más recientes primero.
  *(Criterio: con seis rutinas, escribir el nombre de un ejercicio deja solo
  las que lo usan; borrar el texto devuelve la lista completa y la más reciente
  arriba.)*

---

## Prioridad

Fase 0 → Fase 1 → Fase 2 → Fase 3 → Fase 4 → Fase 5 → Fase 6 → Fase 7 → Fase 8 → Fase 9 → Fase 10 → Fase 11 → Fase 12 → Fase 13 → Fase 14 → Fase 15. Dentro de cada fase, de arriba abajo.

**Fase activa: 15.** Las fases 0 a 14 están cerradas (última v8.5.93).
Si al terminar la fase activa no hay fase siguiente, el cron debe avisar en vez
de quedarse dormido: ver la nota de mantenimiento del monitor.
Si una tarea resulta inviable o demasiado grande, se divide en una tarea nueva
justo debajo y se documenta el motivo.

---

## Bitácora

| Versión | Tarea | Qué cambió |
|---|---|---|
| v8.5.9 | — | Punto de partida: CI de APK, modo claro/oscuro, progresión de cargas. |
| v8.5.10 | F0.3 | Circuito de mejora diaria: `daily-improve.sh`, `next-improvement.sh`, plan con fases y bitácora, y sección en el README. |
| v8.5.11 | F0.4 | `npm run verify` (scripts/verify.mjs): lint + tests + build del APK en un solo comando, parando en la primera puerta que falle; `daily-improve.sh` y la documentación usan esa única ruta. |
| v8.5.12 | — | Sistema visual limpio (estilo Apple) en todas las pantallas, tests e2e del sistema de diseño y de la pantalla de acceso; descansos de los días a los 75 s prescritos. |
| v8.5.13 | F0.5 | `docs/firma-apk.md`: cómo firma la CI (certificado del secreto, estable → OTA sin desinstalar), qué pasa si se borra el secreto y por qué un APK compilado a mano no instala encima. |
| v8.5.14 | F1.1 | Changelog dentro de la app: Ajustes → Novedades lista las últimas versiones con sus cambios y marca la instalada. `src/lib/changelog.ts` (lectura de la API de GitHub, relleno con los commits del rango cuando la release no trae notas, caché de 6 h en localStorage) y `src/components/ui/ChangelogList.tsx`. |
| v8.5.15–v8.5.16 | — | Correcciones de interfaz y tema: el color primario vuelve a renderizarse con buen contraste en claro, el selector de días deja de solaparse y recargar un entreno ya no expulsa a la home. |
| v8.5.17 | F1.2 | Aviso de novedades al actualizar: pantalla corta la primera apertura con lo que trae la versión instalada, punto de aviso en Ajustes hasta leerlas y distintivo "Nuevas" en la sección Novedades. `src/lib/whats-new.ts` + `src/components/ui/WhatsNewModal.tsx`; no aparece en instalación nueva ni interrumpe un entreno en curso. |
| v8.5.18 | — | Los números grandes de la pantalla de entreno dejan de recortarse: el texto de 30 px usaba interlineado `none` (caja de 30 px) y la fuente medía 33 px, así que "10-12", el número de serie y "75s" se cortaban por abajo. Arreglados los 2 fallos preexistentes de los e2e de diseño: **suite móvil 60/60 en verde**. También se reforzó el monitor diario para que no vuelva a quedarse dormido si un día falla la publicación. |
| v8.5.19 | F4.3 | **El gesto ATRÁS de Android ya no cierra la app**: en un móvil con navegación por gestos, deslizar desde el borde salía de FORTIXAM de golpe. Se añade `@capacitor/app` y `src/components/system/AndroidBackButton.tsx` (cierra el modal abierto → retrocede → home → salir solo en la raíz), con la decisión aislada en `src/lib/back-navigation.ts` y 6 pruebas. Además el WebView no cubría la barra de gestos (63 px muertos): `viewport-fit=cover` y `touchAction: pan-x` en el carrusel de días. Verificado en emulador Android 16. |
| v8.5.20 | — | **Fuera el aviso de instalar la PWA dentro de la app**: el cartel "Instalar FORTIXAM · añade la app a tu pantalla de inicio" aparecía dentro del APK ya instalado (resto de cuando FORTIXAM era una PWA) porque el WebView no encaja ni con `display-mode: standalone` ni con `navigator.standalone`. Se elimina `InstallPrompt`. Verificado en emulador. |
| v8.5.21 | — | **El músculo entrenado ya se ilumina en el mapa 3D**: tras un entreno de pecho el visor seguía diciendo "0/16 músculos activos" porque los ejercicios con peso externo tienen `bodyweightEqKg: 0` y, sin kilos anotados, el volumen quedaba en cero. Ahora el músculo trabajado siempre cuenta (carga de referencia), con 2 pruebas de regresión. Además el visor se ve entero (antes la barra inferior tapaba las piernas) y el HUD deja de mentir: decía "ROTACIÓN 360° ACTIVA" con el giro apagado. Verificado en emulador. |
| v8.5.22 | — | **Cada ejercicio dice qué músculos trabaja**: las tarjetas listan primarios (verde) y sinergistas (gris) con el mismo motor que alimenta el mapa 3D, así se sabe de antemano qué se va a iluminar en Estadísticas. Se evita el badge duplicado (Curl de Bíceps ya no repetía "Bíceps"). La home gana **barra de progreso de nivel** con porcentaje. |
| v8.5.23 | — | **La barra superior ya no tapa el contenido**: la TopAppBar es `fixed` (48 px) pero las pantallas solo reservaban 16 px, así que el saludo, el nombre, el nivel y la racha quedaban por debajo. Nuevo `TopAppBarSpacer` en las 6 pantallas que usan la barra. Medido con CDP en el WebView del emulador: el saludo pasó de y=23-45 (dentro de la barra 0-48) a y=112-135. |
| v8.5.24 | F1.3 | **El aviso de actualización enseña qué trae la versión nueva**: antes de descargar, el diálogo dice ahora los cambios reales de la release (los mismos que Ajustes → Novedades), con recorte a 5 y "Ver los N cambios restantes". Reutiliza `src/lib/changelog.ts` con los ayudantes nuevos `sameVersion`/`findEntryByVersion` (WhatsNewModal deja de tener su copia local). Si la release aún no trae notas o no hay red, se mantiene el texto corto "Mejoras y correcciones de mantenimiento"; el diálogo gana desplazamiento (`max-h 88dvh`) para que siga cabiendo en móvil. Verificado en Pixel 7 (claro y oscuro) y con 2 e2e que simulan la API de GitHub. |
| v8.5.25 | — | **Depuración del WebView en builds de desarrollo**: al auditar en el emulador el socket de Chrome DevTools desaparecía entre sesiones y no había forma fiable de medir el layout real. Se activa `setWebContentsDebuggingEnabled` cuando el APK es depurable (flag `FLAG_DEBUGGABLE`, no `BuildConfig`: este proyecto no lo genera) y queda apagado en release. Es la herramienta que permite medir posiciones en píxeles en vez de suponerlas. |
| v8.5.26 | — | **Control de Peso deja de ser un hueco vacío**: al entrar por primera vez solo había un cartel "sin registros" rodeado de espacio muerto, sin nada que hacer ni aprender. Ahora, cuando no hay pesajes, se muestran tres consejos prácticos (pesarse siempre igual; mirar la tendencia y no el día, porque el peso oscila ±1 kg; y cruzar el peso con el volumen para distinguir músculo de grasa) más un botón "Registrar mi primer pesaje" que abre el formulario. Verificado en emulador. |
| v8.5.27 | F2.1 | **Notas rápidas por ejercicio durante el entreno**: durante la sesión se puede apuntar lo que no cabe en un número —"el codo me molestó", "subir a 42,5 la próxima"— desde una píldora discreta junto al registro de serie, en modo individual y guiado; se guarda sola al salir del campo (o con Enter) y queda dentro de la sesión, así que se relee al desplegar el entreno en el Historial. La lógica vive en `src/lib/workout-notes.ts` (normaliza, recorta a 280 caracteres y borra la nota si se vacía) con 13 pruebas, y el componente `ExerciseNoteButton` con 7; 2 e2e recorren el camino completo (escribir → guardar → terminar el entreno → ver la nota en el historial). De paso, el Historial ya muestra el nombre real del ejercicio guardado en la sesión cuando la rutina no está en el catálogo (antes decía "Ejercicio N"). Verificado en Pixel 7, claro y oscuro: zona táctil de 44 px, campos de 16 px (sin zoom en iOS) y contraste 6,9:1 / 5,0:1 en la nota guardada. |
| v8.5.28 | F2.2 | **El descanso ya no tapa la pantalla en el modo individual**: en vez de un overlay a pantalla completa, ahora es una tarjeta flotante pegada bajo la cabecera que descuenta sin bloquear — durante el reloj se puede ajustar peso/reps, revisar el ejercicio o registrar ya la serie siguiente. Conserva los avisos de voz (mitad, 30 s, 10 s y cuenta atrás 3-2-1) y añade el toque de fin de descanso; −15 s / +15 s / Saltar siguen a un toque. La lógica pura vive en `src/lib/rest-timer.ts` (7 pruebas) y el componente en `src/components/workout/RestBar.tsx` (9 pruebas), más 2 e2e: el reloj cuenta, ajusta, no bloquea el botón de completar y se puede saltar; el modo guiado conserva su pantalla completa de descanso. Verificado en emulador Android 16 (navegación por gestos): el reloj descendió de 1:14 a 1:02 con todo el entreno usable detrás. |
| v8.5.29 | F2.4 | **Aviso de calentamiento tras días sin fuerza**: si la última sesión de fuerza completada fue hace 5 días o más, la home muestra un aviso discreto y descartable que recuerda calentar — movilidad y 2 series de aproximación con carga ligera —; no aparece con un entreno en curso ni sin historial, y se retira en la visita con su X. La lógica pura vive en `src/lib/warmup-reminder.ts` (umbral exportado de 5 días; el modelo no guarda "tipo de sesión", así que la fuerza se infiere de las series anotadas con reps/peso; fechas inválidas o futuras no generan aviso) con 22 pruebas, y el componente `WarmupReminderBanner.tsx` con 3. |
| v8.5.30 | F2.3 | **Superseries de verdad en el entreno**: dos ejercicios del mismo grupo se encadenan alternando series — completas una serie del primero y pasas directo al segundo sin descanso; el descanso prescrito llega al cerrar la vuelta completa (una serie de cada uno). El encadenado se etiqueta con un badge "Superserie" en las tarjetas, durante el entreno y en el descanso, y el aviso de voz anuncia el cambio sin decir "descansa" en falso. La decisión de negocio vive en `src/lib/supersets.ts` (`decideSupersetAdvance`) con 25 pruebas y el badge con 3. Activado en el Día 7 (Brazos & Hombros 3D), que ya lo prometía: Curl de Bíceps ↔ Extensión de Tríceps y Curl Martillo ↔ Patada de Tríceps. |
| v8.5.31 | — | **Las superseries ya tienen datos reales**: la activación del Día 7 (pares Curl de Bíceps ↔ Extensión de Tríceps y Curl Martillo ↔ Patada de Tríceps con `supersetGroup`) entró después del tag de v8.5.30, así que se publica aquí. Verificado en vivo: completar la primera serie pasa directo al compañero sin descanso (0 tarjetas), y al cerrar la vuelta llega el descanso con el badge también en la tarjeta. |
| v8.5.32 | F4.1 | **El catálogo de ejercicios pesa la mitad**: auditoría medida (153 archivos, 9,5 MB) y compresión aplicada — `screen.webp` 1024→800 px q80, `screen-sm.webp` 512→384 y 13 `screen.jpg` legacy sin referencias fuera. Total **9,5 MB → 4,8 MB (−53 %)** sin pérdida visible; el APK debug baja de ~17 MB a ~12 MB. Incluye la bitácora y el cierre de F4.1. |
| v8.5.33 | F2.5 | **Comparte tu entrenamiento al terminarlo**: la pantalla de resumen gana un botón "Compartir resumen" que envía un texto con lo hecho —duración, series, reps y volumen— a donde se quiera. Usa la hoja nativa del sistema (WhatsApp, Telegram, lo que haya) y, como el WebView del APK no la implementa, copia el resumen al portapapeles avisando en claro ("Resumen copiado"); cancelar la hoja nativa no se trata como error. La lógica pura vive en `src/lib/share-summary.ts` (18 pruebas) y el componente en `ShareWorkoutButton.tsx` (6), más 3 e2e que recorren el camino completo en ambos escenarios. Verificado en Pixel 7 a 375 y 412 px: zona táctil de 48 px y contraste 6,9:1 (oscuro) / 7,4:1 (claro). |
| v8.5.34 | F3.1 | **La copia de seguridad por fin se guarda de verdad en el móvil**: la exportación de Ajustes usaba `Blob`+descarga, que el WebView del APK no sabe hacer — decía "¡Copia de seguridad guardada!" y no se guardaba nada (el `Intent` moría sobre `blob:` y la carpeta Download quedaba vacía). Ahora el .json se escribe en el dispositivo con el plugin Filesystem y se entrega al sistema con la hoja de compartir (Guardar en Archivos, Drive, WhatsApp…), manteniendo la descarga clásica en navegador. La restauración recupera también la última marca por ejercicio sin pisar la más reciente del dispositivo, y los avisos dejan de mentir: cancelar la hoja no es error y un archivo ajeno se rechaza en claro. La lógica pura vive en `src/lib/backup.ts` y `src/lib/backup-save.ts` (26 pruebas) y 4 e2e. Verificado en emulador con el APK real: `fortixam-backup-xam-2026-10-04.json` (5.240 B, JSON válido con sesiones) escrito y hoja del sistema abierta; cancelarla muestra "Cerraste la hoja: la copia no se ha guardado fuera de la app". Incluye `minSdkVersion` 22→24 (Capacitor 8 y el plugin Filesystem exigen API 24; el primer build de CI falló en el manifest merger). |
| v8.5.35 | F3.2 | **Constancia de las últimas 4 semanas de un vistazo**: nueva tarjeta en Estadísticas con una cuadrícula lunes-domingo de 28 días; cada día entrenado se pinta con intensidad relativa a la jornada más fuerte de la ventana (mismo patrón que el mapa de contribuciones de GitHub), hoy lleva un anillo y los días futuros salen atenuados sin contarlos como entrenados. Resumen honesto: «X días entrenados» y % de constancia sobre los días ya transcurridos; sin historial lo dice en claro en vez de fingir una cuadrícula viva. Lógica pura en `src/lib/consistency.ts` (18 pruebas) y componente `ConsistencyHeatmap.tsx` (7 pruebas), más 4 e2e (escritorio y móvil). |
| v8.5.36 | F3.3 | **Tu récord de cada ejercicio, en una gráfica**: nueva tarjeta «Récords» en Estadísticas con la evolución del 1RM estimado (Epley, la definición única de la app) del ejercicio elegido, jornada a jornada. La semana exacta del récord vigente queda marcada sobre la línea —banda vertical y punto con anillo— y el resumen lo dice con su fecha («Récord el 23 sep · semana del 21 sep»). Con varios ejercicios hay selector (los más recientes primero); el matiz de fiabilidad aparece cuando el récord salió de más de 12 repeticiones, y sin marcas con peso lo dice en claro en vez de fingir una gráfica. Lógica pura en `src/lib/records-chart.ts` (14 pruebas) y componente `RecordsChart.tsx` (9 pruebas), más 4 e2e (escritorio y móvil) que restauran una copia y recorren el cambio de ejercicio. |
| v8.5.37 | — | **Descansos con criterio y días sin repetir ejercicios**: 239 de 247 ejercicios usaban 75 s sin importar el músculo (y 20 s en los HIIT), así que una sentadilla pesada y un curl de bíceps descansaban igual. Ahora el descanso depende del tipo: pierna pesada 120 s, multiarticular de torso 90 s, aislamiento e isométricos 60 s, metabólico/HIIT 30 s, movilidad 30 s (`src/lib/rest-guide.ts`, 7 pruebas, más `scripts/aplicar-descansos.mjs` para aplicarlo a todo el catálogo). El **Día 3 era literalmente los Días 1 y 2 pegados** —9 de sus 10 ejercicios repetidos— y duraba 48 min: se rediseña como "Full Body Equilibrado" con 8 ejercicios distintos (Press Inclinado, Remo Serrucho, Peso Muerto Rumano, Sentadilla Búlgara, Press Arnold, Pájaro, Curl Martillo Cruzado, Extensiones Tumbado) en 35 min. El Día 1 pasa a 2 ejercicios por músculo y los Días 11 y 16 bajan a 3 series para entrar en rango. `src/lib/dias-calidad.test.ts` (7 pruebas) vigila de aquí en adelante: sin duplicados por día, sin repetir entre días 1/2/3, duración 25-45 min, 6-10 ejercicios y reparto muscular. Verificado en emulador: el Día 3 muestra 35 MIN · 8 ejercicios · 24 series y el Peso Muerto Rumano descansa 120 s. |
| v8.5.38 | — | **Remates opcionales, duraciones que no mienten y músculos sin repetir**: el remate final (Burpees al Fallo del Día 2) se marca `optional` y **no cuenta para la duración** del día, con etiqueta propia en la tarjeta. **15 días declaraban una duración falsa** (el Día 3 decía 35 y duraba 41; el Día 8 decía 22 y duraba 31; el Día 17 decía 22 y duraba 15): `src/lib/duration.ts` pasa a ser la única fuente de verdad del cálculo y los scripts `ajustar-duraciones.mjs` / `ajustar-subtitulos.mjs` sincronizan carteles y subtítulos con la realidad. Los **HIIT anunciaban intervalos que no cumplían**: los Días 4, 9, 13, 15 y 17 prometen 40s/20s, 20s/10s o 30s/20s en su subtítulo pero sus ejercicios tenían descansos de fuerza de 120 s y 90 s porque el pase genérico los trató como levantamiento — 58 descansos alineados con lo que dice su propio texto. Y el motor contaba el **trapecio como primario del Pájaro**, haciendo que un día de hombros pareciera repetir trapecio cuando solo era apoyo: pasa a sinergista. Nuevo test que vigila la repetición muscular: en días full body ningún primario puede aparecer más de la mitad de las veces, mientras que los días específicos (pierna, brazos) sí repiten a propósito. Verificado en emulador: el Día 2 muestra 33 MIN · 21 series con descansos de 2m / 1m / 1m30 según el músculo. |
| v8.5.39 | — | **Planes semanales por día y la home que dice qué toca hoy**: el plan repartía las sesiones con un contador (`completados % schedule`), así que la sesión de hoy dependía de cuántos entrenos llevabas hechos, no de qué día es — si el plan dice lunes Día 1 y martes Día 2, un jueves podía salir cualquier cosa. Ahora `src/lib/weekly-plan.ts` define el plan por día de la semana (lunes…domingo) y `sesionDeHoy()` resuelve qué toca con su motivo explícito. `src/lib/weekly-plans.ts` trae **7 planes**, incluido el recomendado **«Empuje · Tirón»**: lunes Día 1, martes Día 2, **miércoles Día 1 otra vez**, jueves Día 2, con viernes y sábado como **descanso opcional** (se puede entrenar) y domingo de descanso fijo. Los demás: Full Body 3 días, Empezando 3 días, Fuerza 4 días, Fuerza + Cardio 5 días, Cardio 3 días y Sin plan. La home muestra «Hoy toca X» con el motivo, o la tarjeta de descanso con botón «Entrenar igualmente» si es opcional; **sin plan dice «Elige un plan» en vez de inventarse una sesión**. Nuevo `WeeklyPlanPicker` con la semana entera de un vistazo (L M X J V S D) y la razón de cada plan; la elección se recuerda en el dispositivo. 14 pruebas (mismo día de la semana → siempre la misma sesión, planes coherentes, un solo recomendado). Verificado en emulador: la tarjeta muestra L=1 M=2 X=1 J=2 V=· S=· D=— y la home dice «Elige un plan» sin plan activo. |
| v8.5.40 | — | **Elegir un plan ahora se ve y se aplica entero**: al pulsar un plan semanal solo se guardaba el id en silencio, así que parecía que el toque no había hecho nada. Ahora al elegir un plan (1) se guarda, (2) la app vuelve sola a la pantalla de inicio para que se vea el efecto, (3) aparece un aviso de confirmación con el nombre del plan que se retira a los 5 s, (4) la tarjeta «Hoy» dice qué toca con su motivo («Jueves toca Día 2 en «Empuje · Tirón»»), y (5) el día seleccionado se sincroniza con lo que marca el plan en vez de quedarse el que hubiera pinchado a mano. La pantalla de Planes añade un bloque con el **plan activo** (o «Sin plan elegido») para que siempre se sepa en qué estado está. Verificado con CDP dentro del WebView del emulador: el flujo Planes → pulsar plan → guardado → vuelta a Inicio funciona y `localStorage` queda en `push-pull-4`; la home pasa a decir «Jueves toca Día 2». |
| v8.5.41 | F3.4 | **Comparativa mensual por grupo muscular**: nueva tarjeta «Comparativa Mensual» en Estadísticas que compara el volumen efectivo del mes en curso con el **mismo tramo** del mes pasado (día 1 → hoy contra día 1 → el mismo día, acotado si el mes es más corto — «1–9 oct vs 1–9 sep · mismo tramo»), grupo a grupo con las dos barras juntas y chips de variación («+47 %», «-50 %», «nuevo»; acotado a «>999 %» cuando el número deja de informar). El volumen lo define una sola vez el motor biomecánico: se extraen `accumulateMuscleStats` y `aggregateMajorGroups` (primarios 100 %, sinergistas 45 %) y `computeMuscleBreakdown` pasa a reutilizarlos, así las cifras de ambas tarjetas no pueden discrepar. 22 pruebas de la lógica, 9 del componente y 4 e2e (escritorio y móvil) que restauran una copia con entrenos de ambos tramos; verificado en Pixel 7 a 375 px, claro y oscuro. |
| v8.5.42 | F4.2 | **La suite e2e cubre ya los dos flujos críticos que faltaban** (el cambio de tema y la navegación ya lo estaban): completar un entreno guiado entero —las 6 series de la rutina de prueba, con su descanso a pantalla completa entre series, hasta el resumen y con la sesión guardada con todas sus series— y registrar un pesaje en Control de Peso que sigue ahí tras recargar la app. Nuevo `e2e/flujos-criticos.spec.js`, verde en escritorio y móvil (Pixel 7); la suite queda en 162 e2e entre los dos proyectos. Se documenta además el requisito que explicaba la suite en rojo al correrla tras publicar: `dist-apk` debe ser un export fresco de `main` — con uno viejo, el aviso «Actualización Lista» de la app tapa los clics. |
| v8.5.43 | F4.4 | **El reloj del descanso deja de repintar toda la pantalla del entreno**: descanso, preparación e intervalo de trabajo hacen tic cada segundo, y como el reloj vive dentro de `activeWorkout`, cada tic re-renderizaba la pantalla completa —justo mientras sigue siendo interactiva (F2.2)—. Medido con una sonda de renders nueva (`src/lib/perf-probe.ts` + `useRenderProbe`, apagada salvo que alguien la encienda desde fuera): **6 renders de la pantalla por cada 6 s de descanso → 1**. Ahora las pantallas de entreno (individual y guiado), el registrador de series, la ficha del ejercicio, el hook de última marca y AuthModal se suscriben solo a los campos que pintan; el tic repinta únicamente el reloj (RestBar/RestTimer). Nuevo `e2e/rendimiento-webview.spec.js` (3 pruebas × escritorio y móvil) que vigila la regla y pone tope holgado al arranque en frío. WebView Android: arranque en frío ~0,4 s de mediana (adb `am start -W`); export de la home: FCP 48–140 ms. |
| v8.5.44 | F5.1 | **Las notas de «Novedades» ya no dependen del límite de la API de GitHub**: la API pública solo permite 60 peticiones/hora por IP y, al agotarse (pasó el día anterior), la app caía al texto genérico «Mejoras y correcciones de mantenimiento». Ahora cada publicación genera `ota_server/changelog.json` —las 12 últimas versiones con sus cambios reales— servido por el CDN raw, que no tiene ese límite; `fetchChangelog` fusiona API + canal raw, completa las versiones sin notas (403 incluido) para Ajustes → Novedades, el aviso pre-descarga y la bienvenida tras actualizar, y fuerza una consulta nueva si la copia guardada venía sin notas. 8 pruebas nuevas y 1 e2e con la API simulada en 403. Verificado en emulador Android 16 con el cupo realmente agotado (0/60 y 403): aviso de la v8.5.44 → descarga → instalación conservando datos → modal con los 2 cambios reales. |
| v8.5.45 | F5.2 | **Ningún texto de la aplicación vuelve a quedar por debajo de 12 px**: los chips de músculos de las tarjetas de ejercicio (`ExerciseCard`) y la telemetría del visor 3D (`ThreeMuscleViewer`: «360° APAGADO», «SIN MÚSCULOS TRABAJADOS») se pintaban a 11 px, y el plan semanal, el distintivo «Nuevas» de Ajustes y el «Instalada» de Novedades tenían el mismo caso latente. Todo sube al suelo tipográfico del sistema (12 px, `text-xs`) y el token `label-caps` de Tailwind pasa también a 12 px. Con esto `e2e/design-system.spec.js` queda **20/20** y la **suite e2e completa 170/170 en verde** (antes 165 + 4 rojos + 1 intermitente). Verificado también con el APK de CI en el emulador Android 16: los chips del «Día 1: Empuje» y el HUD de Estadísticas se ven correctos y sin cortes (el salto de línea del HUD ya existía a 11 px; se comprobó midiendo). |
| v8.5.46 | F5.3 | **El APK ya solo permite HTTP sin cifrar hacia el puente LAN/Tailscale**: declaraba tráfico en claro «a todo» (`usesCleartextTraffic=true` y un `allowNavigation` amplio cuyas entradas, además, ni casaban con el formato que usa Capacitor 8). Ahora la política vive en `network_security_config.xml`: HTTP prohibido por defecto y permitido solo a 10.0.2.2 (emulador), 192.168.2.107 (WiFi de casa) y 100.126.164.101 (Tailscale); GitHub sigue por HTTPS. `allowNavigation` queda vacío (las URLs externas se abren en el navegador del sistema) y `cleartext:false` en `capacitor.config.json`. De paso, el service worker deja pasar las peticiones de otros orígenes: su fetch interno de http desde el contexto https fallaba (mixed content) y devolvía su respuesta de reserva, así que el puente nunca llegaba a la red desde la app. Verificado en emulador Android 16 con el APK: el fetch de la página y la descarga nativa del actualizador (8.389.401 B por 10.0.2.2) responden por los tres candidatos; example.com bloqueado con `net::ERR_CLEARTEXT_NOT_PERMITTED` y «Cleartext HTTP traffic not permitted» en la ruta nativa. Tests nuevos: `seguridad-red` (manifiesto + NSC + CANDIDATE_IPS en sync) y `service-worker` (guarda de origen cruzado). |
| v8.5.47 | F6.1 | **El detalle de rutina se queda solo con el modal — y por fin se audita**: la pantalla `/routine/[day]` no tenía ningún enlace (el detalle real es el modal que abre «Empezar»), así que se retira junto a su `ModeSelector`, que solo ella usaba. Los e2e del flujo de entreno dejan de entrar por esa ruta y recorren el camino real (home → modal → calentamiento → entreno), y la auditoría de sistema de diseño y contraste del detalle pasa a hacerse sobre el modal abierto con el análisis acotado a él. El modal gana semántica de diálogo (`role=dialog`, `aria-modal`, `aria-label`), lo que además hace que el gesto ATRÁS de Android lo cierre como al resto de diálogos. Y al medirlo apareció un fallo real de modo claro: el título «Día 1: Empuje» quedaba en **1,01:1** —prácticamente invisible— porque la remezcla del tema claro convierte `.text-white` en tinta oscura y la foto del héroe sigue siendo oscura en ambos temas; nueva utilidad `fx-on-media` para texto sobre imagen. También se corrigió la flaqueza de los e2e al medir con el cursor encima: las auditorías esperan al estado en reposo. |
| v8.5.48 | F6.2 | **El HUD del visor 3D cabe en una línea en móvil**: «SIN MÚSCULOS TRABAJADOS AÚN» y «12/16 MÚSCULOS TRABAJADOS» partían en dos líneas dentro de su píldora a 375 y 412 px —medido con los rectángulos de línea reales del navegador— y, al no caber, el flex encogía también la píldora izquierda, así que «360° APAGADO» se partía de rebote. Ahora el HUD dice «Sin músculos aún» y «N/16 músculos», y ambos estados caben en una línea de 360 a 412 px. Nuevo `e2e/hud-visor-3d.spec.js` (4 pruebas, escritorio y móvil): mide las líneas a 360/375/412 en el estado vacío y con un entreno restaurado por el camino real (Ajustes → Restaurar), y vigila que el texto no desborde su píldora. Verificado en el emulador Android 16 con el APK de CI (v8.5.48): «Sin músculos aún» sin datos y, al cambiar a «Total», «5/16 músculos» — ambos en una línea dentro de su píldora. A 320 px (por debajo de la base de 375) el ancho del HUD queda justo y las dos píldoras se parten — caso de borde documentado. |
| v8.5.49 | F6.3 | **El APK deja de aceptar contenido mixto: el http local sale del WebView**: la app vive en `https://localhost` y hablaba con el puente OTA (:8082) y la API local (:3001) por `http`, así que el WebView tenía que permitir contenido mixto (`allowMixedContent: true`). Ahora esas peticiones las hace el sistema operativo con `CapacitorHttp` —fuera del WebView, donde la restricción no existe y donde sigue aplicando la política de red del APK— mediante `fetchLocal` (src/lib/http-local.ts), y `allowMixedContent` pasa a `false`: el WebView rechaza cualquier https→http. En web y para https todo sigue con `fetch` normal. 10 pruebas del helper (nativo vs web, cabeceras, cuerpos JSON, 204, abort, fallback) y guardas anti-regresión en `seguridad-red`: el flag no puede volver a `true` y ninguna URL http local puede salir por `fetch` directo. Verificado en el WebView real del emulador: `fetch` a http bloqueado («Failed to fetch»), petición nativa 200 por el puente y por la API, y el fallback OTA completo con GitHub simulado caído pinta «Actualización Lista v9.9.9» (fixture local). El APK de CI se instala encima conservando datos y muestra «Tu aplicación está al día (v8.5.49)». De paso, el compose gana un servicio renombrado (`titanium-db` + alias `db`) para que no pueda confundirse con el servicio homónimo del compose de Nextcloud que convive en la carpeta. |
| v8.5.50 | F6.4 | **El nombre del ejercicio se lee al tocarlo**: al pasar el dedo por una tarjeta, el nombre se pintaba en el verde de acento (emerald-600, `#059669`) sobre la tarjeta clara, que da **3,60:1** — por debajo del mínimo de 4,5:1, así que el nombre se desvanecía justo en el gesto de tocarlo. Ahora el hover usa un verde propio para texto (`--primary-strong-rgb`): en claro, el mismo verde que ya emplea el texto primario del tema (`#036B4B`, **6,26:1** sobre la tarjeta en hover y 6,55:1 sobre blanca); en oscuro, el acento de siempre (`#10B981`, 6,60:1), sin cambiar nada de lo que se ve. Aplica a las tres tarjetas (detalle de rutina, catálogo y home). El e2e de contraste audita ya también el estado hover: con la clase antigua falla con 3,60:1 medidos (`rgb(5,150,105)` sobre `rgb(248,250,252)`), así que no puede volver sin que la suite lo diga. |
| v8.5.51 | F7.1 | **Los estados también se leen: hover de la lista, foco de teclado y campos con contorno**: la auditoría nueva de estados interactivos —hover, pulsado y foco, en los dos temas— encontró tres fallos que nadie medía. El nombre del ejercicio dentro de la lista de una rutina se pintaba con `group-hover/item:text-primary` y quedaba en **3,77:1** sobre la tarjeta blanca (el mismo acento crudo que F6.4, pero en el `group/item` que la guarda anterior no miraba): pasa a `text-primary-strong` (**6,5:1**). El anillo de foco global usaba emerald-600 y sobre las superficies hundidas (`#DFE4EA`) daba **2,96:1** —por debajo del 3:1 de WCAG para indicadores—: token nuevo `--focus-ring`, `#036B4B` en claro (**5,1:1** sobre la hundida, 6,5:1 sobre blanco) y el acento de siempre en oscuro (7,6:1). Y los campos de peso/reps/notas apagaban el contorno con `focus:outline-none` (2 px transparentes) sin pintar alternativa, así que al tabular no se veía el foco: el color del anillo se repinta solo con teclado. Nuevo `e2e/estados-interactivos.spec.js` (4 casos × 2 temas; 14 pasan y 2 se saltan en móvil porque el hover no existe en táctil) y 5 pruebas en `foco-teclado.test.ts`; suite completa **189 pasan** (5 intermitentes que pasaron al reintentar). |
| v8.5.52 | F7.2 | **La auditoría de contraste ya mide el fondo real de las tarjetas**: el tema oscuro se salvaba de medirse porque casi todas sus tarjetas llevan degradado de fondo y el script solo miraba `backgroundColor`, así que las descartaba. Ahora `e2e/helpers/contraste-pixel.js` oculta la tinta del texto con una hoja inyectada —los estilos en línea los borra React—, fotografía la caja del texto y lee el píxel que queda debajo, tomando la mediana; se sube por los ancestros y para en el primer fondo opaco, que era lo que falseaba las insignias `#N`. Si algo tapa el texto (un diálogo a mitad, una barra fija) la medición falla con el motivo en vez de medir otra cosa, y el e2e corta la consulta a GitHub con el service worker desactivado porque se salta `page.route`. Medidos **39** textos sobre degradado en `/stats` y **41** en el detalle de rutina, y destapó cuatro fallos reales: el gris secundario del visor (`Motor WebGL 3D`, `Inactivo`, equilibrio postural, nombre científico) pasa de `zinc-500` a `zinc-400` en oscuro —**3,39-4,15:1 → 6,4-7,8:1**— y `Hipertrofia` de la leyenda pasa de emerald-600 a emerald-700 en claro —**3,44:1 → 5,01:1**—. |
| v8.5.53 | F7.3a | **Los avisos y el estado de la cuenta por fin se leen**: el panel de Ajustes no se medía nunca y ahí vivían cuatro textos por debajo de 4,5:1 en claro —«CONECTADO» en verde (3,32:1), «Exportar Copia de Seguridad», «Restablecer Historial» y «Borrar todos los datos locales» en rojo (3,60-3,76:1) y «No se pudieron cargar las novedades» en ámbar (3,19:1)—. La causa de fondo es que la capa del tema claro se escribió clase a clase y esas familias no estaban. Ahora hay token de tema: `--danger-text-rgb` (red-400 en oscuro, red-700 en claro) expuesto como `text-danger`, el verde de estado pasa a `text-primary-strong` (**6,5:1**), los 23 `dark:text-zinc-500` a `dark:text-zinc-400` —el `dark:` ganaba en especificidad a la regla global que elevaba el zinc-500, y quedaba en **3,76:1**— y el ámbar de texto sube a 700 (**5,0:1**). Además la inicial del avatar deja de estar fijada en blanco: sobre el menta por defecto daba **1,91:1**; `src/lib/avatar-ink.ts` (5 pruebas) elige tinta oscura o clara por la luminancia del color elegido. Es la primera mitad de F7.3; la sustitución estructural de las ~150 reglas queda como F7.3b. Guardas: 7 pruebas en `contraste-tema.test.ts` y Ajustes dentro de `e2e/contrast.spec.js` en los dos temas. |
| v8.5.54 | F7.3b | **Las superficies del tema claro salen de tokens y dejan de reescribirse clase a clase**: la capa `html.light … !important` tenía una regla por cada color oscuro y se quedaba corta con cada clase nueva (de ahí nacieron F6.4 y F7.3a). Ahora cada superficie tiene su valor en los dos temas —`--surface-card/panel/app/inset(-soft|-strong)`, `--hairline*`, `--card-*`, `--skeleton-*`, `--stage-*`— y los componentes piden `bg-card`, `bg-panel`, `bg-inset`, `border-hairline`, `from-card-hi`…: **55 sustituciones en 18 componentes** y fuera los bloques de superficies, botones hundidos, degradados de tarjeta, hairlines y esqueletos. Destapó dos fallos reales en claro: pulsar «Reintentar» en Ajustes o las opciones del onboarding no cambiaba de color —el `!important` fijaba el fondo hundido y el `hover:bg-white/10` era blanco translúcido sobre blanco; medido `rgba(0,0,0,0)` → `rgb(226,232,240)`— y el esqueleto de carga parpadeaba oscuro sobre la tarjeta blanca porque la lista clara era #131726/#1a2236/#161c28 y el degradado real #131626/#1a2238/#131626, un dígito de diferencia. El escenario 3D queda declarado superficie de imagen, sin versión clara a propósito. Guardas: 8 pruebas en `superficies-tema.test.ts` (tokens en ambos temas, escenario sin claro, esqueleto claro, paso visible al pulsar y que ni las clases antiguas ni la capa vuelvan). |
| v8.5.55 | F7.3c | **El modo claro deja de ser una capa de parches y pasa a ser un tema de verdad**: había **107 reglas** que reescribían colores uno a uno con `!important` al cambiar a claro —una por cada clase oscura—, así que cada pantalla nueva se quedaba fuera del tema (de ahí los fallos de F6.4 y F7.3a) y el `!important` se comía el cambio de color al pulsar. Ahora cada familia tiene su valor en los dos temas y la clase dice qué es: tres niveles de tinta para el texto, seis tonos de estado con su píldora (aviso, logro, información, peligro, violeta y naranja), velo de foto que ya no se vuelve gris en claro, degradado del botón primario, campos de texto, cristal y sombras. Ninguna de las ~1.300 clases que ya hay en la app se queda fuera del tema —los nombres antiguos siguen compilando contra los mismos tokens— y vuelven los estados al pasar el dedo o pulsar. El visor 3D y las fotos declaran además su propio ámbito oscuro (`.fx-media`), así que su texto se lee igual en los dos temas: en claro el HUD del visor tenía tinta oscura sobre escenario oscuro. La auditoría de contraste a pie de píxel destapó un fallo del propio cambio —los tres paneles de métricas del visor quedaban en **2,42:1** en claro, con velo negro sobre la tarjeta blanca— y ya está corregido (`bg-inset`). Guarda nueva `tema-tokens.test.ts` (8 pruebas): tokens en los dos temas, 4,5:1 en los seis estados, velo y escenario sin versión clara, **cero reglas `html.light` por clase** y que no vuelvan ni las píldoras crudas ni `bg-black/`. **475 pruebas de Vitest y 195 e2e en verde**; capturas reales a 412 px en claro y oscuro de Inicio, Estadísticas, Peso, Historial, entreno y Ajustes. |
| v8.5.56 | F8.1 | **El historial se puede filtrar por grupo muscular**: hasta ahora solo se podía acotar por semana/mes y por modo, así que responder «¿cuántas veces he entrenado pierna este mes?» obligaba a abrir las sesiones una a una. Ahora hay una barra de siete chips —Pecho, Espalda, Hombros, Brazos, Piernas, Core y «Todos»— que se combina con el periodo y el modo; cada tarjeta dice qué grupos trabajó (máx. 3 + «+N»), y con un grupo elegido aparece una tira con **«1 sesión · 2.205 kg»**. El grupo sale del **motor biomecánico por músculos primarios** (`muscle-engine.ts`), no por sinergistas: un press de banca cuenta como pecho y no como brazos, y las cifras son las mismas que Estadísticas (primarios 100 %, sinergistas 45 %). Solo cuentan ejercicios con al menos una serie registrada, y el nombre guardado en la sesión manda sobre el catálogo para que una rutina retirada siga contando. La lógica vive en `src/lib/history-filters.ts`, sin React, con **28 pruebas**; nuevo `e2e/history-group-filter.spec.js` (**9 en verde** en escritorio y móvil) que restaura una copia con pecho/piernas/brazos y comprueba la combinación con periodo y modo, «Todos» y el contraste a pie de píxel de la tira y las etiquetas en los dos temas. Capturas reales a 412 px en oscuro (filtro Pecho) y claro (filtro Piernas). |
| v8.5.57 | F8.2 | **El peso ya dice hacia dónde va y cuánto falta**: la pantalla de Peso enseñaba el punto del día y una línea de media, pero no traducía nada a números ni permitía fijar una meta. Ahora una tarjeta muestra la **media de 7 días** —ventana de calendario, no «los últimos siete registros»—, cuánto cambió respecto a la semana anterior y el ritmo en kg/semana por regresión de las medias de las últimas cuatro semanas. Con objetivo fijado, dice **«Faltan 1,5 kg»** y estima las semanas al ritmo actual; si el peso va en dirección contraria, lo dice en vez de inventar una fecha. Sin objetivo, invita a fijarlo en el momento; sin pesajes suficientes, explica **«Faltan 2 pesajes y 7 días para ver la tendencia»** y no dibuja la media. El objetivo se guarda por usuario en el dispositivo (30–250 kg, editable y borrable) y se pinta como línea discontinua en la gráfica, con toda la pantalla unificada en coma decimal. La acción de registrar sigue en la primera pantalla: la tarjeta va debajo del botón. Lógica pura en `src/lib/weight-trend.ts` (**28 pruebas**) y `src/lib/weight-goal.ts` (**10**); e2e `weight-trend.spec.js` (**6 en verde** en escritorio y móvil) que restaura una copia real, fija el objetivo, recarga para comprobar que persiste, audita contraste a pie de píxel de la tarjeta en los dos temas y verifica que con un solo pesaje no aparece ni media ni ETA. Verificado con capturas reales a 412 px en claro y oscuro. |
| v8.5.58 | F8.3 | **La app te recuerda entrenar, a la hora que elijas**: en Ajustes hay un interruptor nuevo —«Recordatorio de Entreno»— con hora propia (19:00 por defecto). Al encenderlo se pide el permiso de notificaciones **en ese momento**; si se deniega, el interruptor vuelve a apagado y se explica por qué, en vez de dejar un aviso que nunca llegará. Si ese día ya hay un entreno terminado **no se avisa**: el siguiente aviso pasa a mañana (las sesiones a medias no cuentan). Se programan **7 avisos de golpe** —una semana— con identificadores fijos y se recalculan al abrir la app, al terminar un entreno y al volver del segundo plano, así aguantan reinicios y días sin abrir la app. El aviso dice «¿Ya has entrenado hoy? Un entreno corto también cuenta.», que también vale para un día de descanso. En el navegador la sección **no finge**: explica que los avisos con la app cerrada necesitan la app instalada y el interruptor no se puede encender. Lógica pura en `src/lib/training-reminder.ts` (**25 pruebas**) y puente nativo en `src/lib/local-notifications.ts` (**12**), más **6** del componente y `e2e/training-reminder.spec.js` (**4 en verde** en escritorio y móvil, con auditoría de contraste a pie de píxel en los dos temas). Verificado en emulador Android 16 con el APK real: el plugin recibió y programó las 7 notificaciones (ids 7301–7307), una por día a las 19:00, y la sección muestra «Próximo aviso: hoy a las 19:00». |
| v8.5.59 | F9.1 | **El aviso de actualización ya no te interrumpe entre series**: si había una versión nueva, el diálogo saltaba a los 3 s del arranque aunque el entreno estuviera en marcha —justo en el peor momento, con el móvil en la mano y la serie a medias—. Ahora el aviso **se guarda** mientras haya una sesión sin terminar y sale **2,5 s después** de que el entreno termine o se abandone; ese respiro deja ver antes el resumen, y no se vuelve a preguntar a GitHub: se muestra lo que ya se había encontrado. Una sesión **completada** o el **resumen recién abierto** no cuentan como entreno en marcha (la app conserva la rutina para no expulsar de la pantalla), así que el aviso no se queda atrapado. La comprobación manual de Ajustes sigue respondiendo al momento, tenga o no un entreno abierto. La condición vive en `src/lib/update-gate.ts` (**7 pruebas**) y la espera en `UpdateChecker` (**5 pruebas de componente** con temporizadores falsos); e2e nuevo `update-during-workout.spec.js` (**4 en verde** en escritorio y móvil) que comprueba que a los 6 s de entreno el diálogo no está, que sale al cancelar y que al guardar y salir aparece ya en el resumen. Capturas reales a 412 px del entreno sin aviso y del aviso tras abandonarlo. El chunk de JavaScript del APK publicado es **idéntico** al export con el que se corrieron los e2e (solo cambia el número de versión). |
| v8.5.60 | F9.2 | **Tocar el recordatorio abre la sesión de hoy, no donde te quedaste**: la notificación viajaba con `extra.route`, pero nadie la escuchaba, así que al tocarla la app aparecía en la última pantalla —Estadísticas, un formulario o la home— y el recordatorio no servía para entrenar. Ahora se escucha `localNotificationActionPerformed` y se navega a `/workout/hoy`, una pantalla que resuelve el día **en el momento del toque** con `sesionDeHoy()` —el mismo criterio que la home—, así que un aviso programado el lunes y tocado el martes abre la sesión del martes. Si hay un entreno a medias **vuelve a él sin pisarlo** (no reinicia el cronómetro ni borra series) y en día de descanso o sin plan manda a la home, que explica qué toca, en vez de inventarse una sesión. Los avisos ya programados con `route: "/"` se tratan igual, así que el arreglo funciona sin esperar a que caduquen los siete días. La decisión vive en `src/lib/notification-route.ts` (**15 pruebas**: lunes/martes/miércoles, descanso, sin plan, plan borrado, entreno a medias y rutas viejas), la escucha en `src/components/system/NotificationOpenHandler.tsx` y el e2e nuevo `notificacion-sesion-hoy.spec.js` (**6 en verde** en escritorio y móvil). Verificado en emulador Android 13 con el APK real: aviso en la barra, app cerrada del todo, toque → abre **Día 2: Tirón + Pierna** en guiado; segundo toque con la sesión ya abierta → vuelve a ella conservando la hora de inicio. |
| v8.5.61 | F9.3 | **El «ahora no» del aviso de actualización se recuerda**: el diálogo se cerraba sin guardar nada y volvía a saltar a los 3 s del siguiente arranque, y al otro. Ahora el descarte se guarda por versión y día local (`fortixam:update-dismissed`): no interrumpe otra vez hasta la medianoche, en cuanto se publica otra versión vuelve a avisar, y la comprobación manual de Ajustes responde siempre. El aviso gana un botón explícito «Ahora no» —la X hace lo mismo— con el aviso «No te avisaré de esta versión hasta mañana»; si el almacenamiento falla, el diálogo se cierra igual. Lógica pura en `src/lib/update-dismissal.ts` (**16 pruebas**), **4 de componente** y e2e nuevo `aviso-actualizacion-ahora-no.spec.js` (**8 en verde** en escritorio y móvil) que reabre la app el mismo día, salta al día siguiente, cambia la versión y audita el contraste a pie de píxel del diálogo en los dos temas. Verificado a 412 px en claro y oscuro: el botón mide 48 px de alto y ocupa el ancho del diálogo. |
| v8.5.62 | F10.1 | **La app deja de cerrarse al comprobar permisos**: el APK de release se compila con R8 en modo completo y ninguna regla conservaba los tipos de anotación de Capacitor, así que `PluginHandle.pluginAnnotation` se quedaba en null y `Bridge.getPermissionStates()` acababa compilado como un `throw null` literal — medido en el DEX de la v8.5.61. El primer `checkPermissions()` de un plugin mataba el proceso en el hilo CapacitorPlugins: FORTIXAM se cerraba al abrir Ajustes con el recordatorio de entreno encendido y al intentar encenderlo, en Android 13 o superior. `proguard-rules.pro` gana dos reglas (`-keep class com.getcapacitor.PluginHandle { *; }` y `-keep @interface com.getcapacitor.** { *; }`) y `src/lib/r8-capacitor.test.ts` (**4 pruebas**) vigila que el release siga minificando y que los dos keep no se pierdan. Verificado en el APK de release real: `getPermissionStates()` vuelve a leer `getPluginAnnotation()` y a iterar `CapacitorPlugin.permissions()`, y en emulador Android 16 con ese APK minificado Ajustes abre con el recordatorio encendido sin cerrarse (PID estable), el interruptor enciende, pide permiso de alarmas y programa los **7 avisos** del 6 al 12 de noviembre a las 19:00 (ids 7301-7307). |
| v8.5.63 | F10.2 | **La tarjeta de «Tendencia y objetivo» deja de llevar borde**: el bloque del objetivo se separaba con un `border-t` sobre un contenedor de 340 × 117 px —justo lo que el sistema visual prohíbe—, y eso mantenía en rojo la auditoría de diseño de Peso desde que existe la tarjeta. Ahora el separador es una línea real de 1 px con el token de hairline (blanco al 7 % en oscuro, tinta al 8 % en claro) y el contenido conserva los mismos 16 px de aire arriba y abajo. El e2e del registro de peso se alinea con la coma decimal que la app muestra desde F8.2 (`78,0` en vez de `78.0`). Suite e2e completa: **231 pasan, 0 fallan, 3 saltadas** en escritorio y móvil (las dos de contraste de Estadísticas en oscuro necesitaron reintento, como ya pasaba). Capturas reales a 375 px en claro y oscuro con objetivo fijado. |
| v8.5.64 | F10.3 | **La CI ya abre el APK que publica y lo audita**: el job de release solo comprobaba que el archivo existía, así que el `throw null` de permisos (v8.5.58–v8.5.61) pasó tres publicaciones sin que ninguna puerta lo viera. Ahora `scripts/verify-apk-dex.mjs` extrae los `classes*.dex` del APK recién compilado y los desensambla con `dexdump`; si `getPermissionStates()` vuelve a tener un `throw` de cero, menos de 10 instrucciones o desaparece, el workflow falla **antes** de subir la release. La lógica pura vive en `scripts/lib/apk-dex.mjs` y `src/lib/apk-dex-guard.test.ts` la fija con **11 pruebas**, incluidos los dos volcados reales: el DEX de v8.5.61 se rechaza (`const/4 v0, #0 · throw v0`) y el de v8.5.63 pasa con 94 instrucciones. En local: `npm run verify:apk` (0 sano, 1 defecto, 2 no se pudo verificar). |
| v8.5.65 | F11.1 | **La auditoría de diseño ya entra en Peso con pesajes**: la suite visitaba `/weight` solo vacío, así que la tarjeta del último pesaje no se medía nunca. Al restaurar una copia real (10 pesajes y objetivo 75 kg) destapó tres defectos: las etiquetas de mínimo, máximo y objetivo de la gráfica se pintaban a **8 px**; el número grande de 48 px metía **51 px de tinta en una caja de 48**; y el bloque de la gráfica llevaba el `border-t` que el sistema prohíbe. Ahora las tres etiquetas miden **12 px** con los desplazamientos ajustados (medido a 375 y 412 px: sin solapes y dentro del lienzo), el número usa `leading-[1.15]` (**55,2 px** de caja) y el separador es una hairline de 1 px. `design-system` gana la prueba «Peso con datos», con `openSettings`/`restoreBackup` extraídos a `e2e/helpers/backup.js`; los dos specs afectados quedan **28/28** en escritorio y móvil y Vitest en **646**. Capturas a 375 y 412 px en claro y oscuro. |
| v8.5.66 | F11.2 | **La auditoría de contraste ya entra en Peso con pesajes**: `/weight` solo se medía vacío, así que la tarjeta del último pesaje quedaba fuera. Nueva prueba en `contrast.spec.js` que restaura 10 pesajes y objetivo de 75 kg, exige las tres etiquetas de la gráfica pintadas y audita la pantalla en los dos temas. En claro destapó las dos previstas: «76,0» en cian crudo a **1,59:1** y «80,1» en ámbar crudo a **2,15:1** sobre la tarjeta blanca. Ahora etiquetas, marcadores y media 7d usan `--chart-min`/`--chart-max`, que salen de los tonos de estado como texto: cian y ámbar en oscuro, **cyan-700 (5,4:1)** y **amber-800 (7,1:1)** en claro. La copia con pesajes vive en `e2e/helpers/peso-datos.js`, compartida con la auditoría de diseño. Los tres specs afectados: **40/40 en escritorio y 40/40 en móvil**; Vitest **646**. |
| v8.5.67 | F12.1 | **La altura del IMC se configura en Ajustes**: Control de Peso calculaba el IMC con 1,75 m fijos, así que el dato no era el de nadie. Ahora la altura real (120–230 cm) se guarda por usuario en el dispositivo, se aplica al instante en la tarjeta del último pesaje y la pantalla dice qué altura usa —«1,75 m · est.» si no hay ninguna—. Ajustes gana una sección con campo de 16 px y botones de 48 px; el cambio viaja por evento, así que al cerrar Ajustes el IMC ya está recalculado. 14 pruebas de lógica y 4 de componente (**664** en Vitest); `altura-imc.spec.js` **6/6** en escritorio y móvil. La auditoría de diseño destapó que, al crecer la celda, la fila IMC/Mínimo/Máximo llevaba un `border-t`: pasa a hairline de 1 px. |
| v8.5.70 | F13.2 | **Las calorías del entreno llegan a Health Connect, detrás de un interruptor**: Ajustes → Salud, apagado por defecto; al encenderlo se pide el permiso de escritura y, si se deniega o se revoca después, vuelve a apagado con un aviso claro sin tocar el entreno. Al terminar una sesión se escribe el ejercicio (tipo, inicio, fin y título) y las calorías estimadas con MET y el último peso del usuario, de forma idempotente por el id de la sesión. Puente nativo propio (`HealthConnectPlugin` → `HealthConnectBridge`) con alias de Android 14+ y pantalla de privacidad. 10 pruebas de `calorias.ts` y 10 de `health-connect.ts` (**702** en Vitest), `assembleDebug` en verde y verificado en emulador Android 16: tras «Día 1: Empuje» el plugin responde `ok:true` con dos `recordIds` y Health Connect lo lista como «9:05–9:06 · FORTIXAM · Strength training · Día 1: Empuje» con 3 kcal. |
| v8.5.71 | F13.3 | **El historial se abre en una hoja de cálculo**: nuevo «Exportar a CSV» en el Historial, con el número de series que se van a exportar. Una fila por serie —fecha, hora, rutina, modo, ejercicio, número de serie, peso, reps, RPE, volumen y si se completó—, en el mismo orden y con los mismos filtros que la lista (modo, periodo, grupo y búsqueda). `src/lib/history-csv.ts` decide el archivo sin React: separador `;` y coma decimal española (lo que espera Excel en español), BOM UTF-8 para que los acentos no se rompan, CRLF y escapado RFC 4180, con neutralización de fórmulas; si una serie no guardó las reps, usa las prescritas del catálogo. Se guarda y comparte por la misma ruta nativa que la copia de seguridad (`saveTextFileViaShare`, extraído de `backup-save.ts`) y en web descarga con `Blob`. **19 pruebas** nuevas (**721** en Vitest) y e2e `history-csv.spec.js` **4/4** en escritorio y móvil: descarga real, BOM comprobado byte a byte, cabecera de 11 columnas, `62,5` y `500` en su fila, y filtro Pecho que deja solo sus 2 series. El archivo descargado se validó con un lector CSV (UTF-8 con BOM, CRLF, 11 columnas, acentos intactos). `design-system` **22/22** y `contrast` **52/52**, `/history` incluida en ambos temas. |
| v8.5.72 | F13.4 | **Fotos de progreso con comparador**: Control de Peso gana una tarjeta con una foto por fecha, tomada con la cámara o elegida de la galería. La cámara solo se abre al tocar «Hacer foto» (`input[type=file][capture]` → app de cámara del sistema; FORTIXAM no declara permiso de cámara ni llama a `getUserMedia`), y la foto se comprime en el móvil antes de guardarla —1280 px de lado, JPEG al 72 %—: en el e2e, 1500×2000 queda en 960×1280 y ocupa menos que el original. El comparador pone la fecha más antigua y la más reciente lado a lado (o las que se elijan con los selectores) con la diferencia de peso y los días —«−4,1 kg en 27 días», 80,1 → 76,0 kg—, rellenando el peso de cada fecha desde los pesajes. Las fotos viven en su propia base IndexedDB (`fortixam-progress-photos`), separadas de la base sincronizada: no se suben, no entran en la copia de seguridad y borrar una la elimina de verdad, con el contador de espacio bajando. `src/lib/progress-photos.ts` (helpers puros + almacén) y `src/lib/photo-compress.ts`; **19 pruebas** nuevas (**740** en Vitest) y `e2e/progress-photos.spec.js` **4/4** en escritorio y móvil, con `design-system` y `contrast` de `/weight` en verde en los dos temas. |
| v8.5.73 | F13.5 | **Objetivo semanal de volumen**: nueva tarjeta «Objetivo Semanal» en Estadísticas que compara el volumen efectivo de la semana en curso con la media de las cuatro semanas anteriores, con dos barras por grupo muscular y aviso ámbar cuando la semana va por debajo del 60 % a falta de dos días (nunca en descanso obligatorio). Las semanas sin entreno no cuentan como cero. `src/lib/weekly-goal.ts` + `WeeklyGoal.tsx`, **35 pruebas** nuevas (775 en Vitest) y `e2e/weekly-goal.spec.js`. |
| v8.5.74–v8.5.84 | — | Rediseño visual completo fuera del plan diario («Cartel deportivo», Aurora/WebGL, piel transversal, ficha de usuario): ver `docs/roadmap-visual.md`. |
| v8.5.85 | F13.6 | **Control del entreno desde fuera**: notificación persistente (servicio en primer plano) con botones Completar serie, Saltar descanso y Terminar; botones de volumen con la app en primer plano; se retira sola al terminar o cancelar. En Android 16 el canal pasa a IMPORTANCE_DEFAULT para verse en la pantalla de bloqueo. 817 pruebas en verde y verificado en emulador. |
| v8.5.86 | F14.1 | **Repetir un entreno del historial**: la ficha de una sesión pasada gana «Repetir entrenamiento». Encuentra la rutina por título (también las propias, que comparten el día 18) o por día en sesiones antiguas, arranca en el mismo modo con los mismos ejercicios en el mismo orden y precarga los pesos de aquel día por encima de los recordados; si la rutina se borró, avisa en claro y deja el historial abierto. Las tarjetas dejan de repetir «Día 1 • Día 1: Empuje». `src/lib/repeat-workout.ts` con 4 pruebas y `e2e/repeat-workout.spec.js` 2/2 en móvil; 821 pruebas en Vitest, 13 e2e de diseño/historial y 26 de contraste. |
| v8.5.87 | — | **Botones y pestañas a tamaño táctil**: auditoría de controles a 390 px y arreglo de todos los que quedaban por debajo de 44 px, recortados o fuera de pantalla. Calentamiento con botones de 48 px y textos 13–15 px; visor 3D de Estadísticas con filas separadas y pestañas «Semana/Mes/Total» completas; Logros envuelve sus filtros; Historial, Ejercicios, Planes y Crear envuelven chips y suben a 44 px; cabecera, Ajustes, entreno y acceso con objetivos de 44×44. Nueva guarda `e2e/controles-tamano.spec.js` (1 prueba, 28 s) que recorre rutas, pestañas, Ajustes, entrenos y acceso. 821 pruebas en Vitest, 15 e2e de diseño/historial/repetición y 26 de contraste. |
| v8.5.88 | — | **Barra de estado y cancelar entrenamiento**: la web lee los insets de Capacitor 8 (`--safe-area-inset-*`) y no solo `env()`, y la cabecera/espaciador/entreno/Ajustes/modales/pies respetan la barra de estado y la de gestos (se elimina el doble espaciador de la home). El banner de entreno activo añade botón de cancelar con confirmación; el modal del calentamiento cancela de verdad y vuelve al inicio; los iconos de la barra de estado siguen al tema (`SystemBars`). Guarda `e2e/area-segura-y-cancelar.spec.js` (2 pruebas) con inset superior simulado de 28 px. 821 Vitest, 18 e2e de área segura/controles/diseño/historial/repetición y 26 de contraste. |
| v8.5.89 | F14.2 | **Aviso de estancamiento**: la ficha del ejercicio del catálogo avisa cuando lleva tres sesiones seguidas con la misma marca (mismo peso, mismas repeticiones y mismo número de series) y propone un ajuste concreto — subir una serie si está en el tope del rango, bajar peso y subir repeticiones si está dentro, o cambiar el rango a la cuarta sesión igual. Se calcula con el historial local (sin red), reconoce el ejercicio por id o nombre aunque cambie el día de la rutina, ignora sesiones a medias, no avisa con menos de tres registros y añadir una serie lo retira. `src/lib/stagnation.ts` (14 pruebas), 4 de componente y `e2e/stagnation-exercise.spec.js` 3/3 en escritorio y móvil; 839 pruebas en Vitest. Capturas reales a 375 px en claro y oscuro. |
| v8.5.90 | F14.3 | **Iconografía coherente**: toda la app usa ya iconos de lucide con el mismo trazo (2) y deja de mezclarlos con emojis del sistema. El cuestionario del coach y el modal de planes comparten un mapa único por objetivo (`src/lib/iconografia.ts`: fuerza, hipertrofia, pérdida de grasa, resistencia y movilidad); los logros guardan el componente de icono en vez de un emoji y pasan a lucide en la lista y en el detalle; también cambian los emojis decorativos del día de descanso, historial, peso, detalle de rutina, constructor, ajustes de voz y consejo del resumen. El texto que se comparte por WhatsApp conserva sus emojis porque no es pantalla de la app. Guard de fuentes (4 pruebas), 843 pruebas en Vitest y `e2e/iconografia.spec.js` 4/4 en escritorio y móvil; capturas reales a 375 px en claro y oscuro. |
| v8.5.91 | F14.4 | **Pruebas visuales que sujeten el rediseño**: Inicio, Hoy, Estadísticas y Peso se capturan a 390 × 844 con reloj fijado y datos de ejemplo, en claro y oscuro, y se comparan contra 8 referencias PNG que solo escribe el propio test (`npm run test:visual:update`), nunca a mano. El comparador (`scripts/lib/visual-diff.mjs`) reduce al 25 %, desenfoca 4 px y mide distancia YIQ por píxel, así que un botón que cambia de color o un bloque que se desplaza rompen la prueba mientras que un número distinto o un párrafo movido no pasan el umbral; las 7 pruebas de `src/lib/visual-diff.test.ts` fijan ese comportamiento. `.github/workflows/visual.yml` lo corre en cada push a `main` y pull request y, si falta Chromium, avisa en anotación, resumen del job y `test-results/visual-skip.txt` en vez de saltarse en silencio. `npm run verify` 3/3 en verde con 850 pruebas en Vitest (80 archivos) y `npm run test:visual` 8/8 en 6,8 s. |
| v8.5.92 | F14.5 | **Cuenta atrás del descanso en la notificación**: durante el descanso la notificación del entreno muestra los segundos restantes en formato `m:ss` actualizados cada segundo y, al acabar, pasa al texto de la serie en vez de quedarse en «0:00»; al cambiar de serie el contador se reinicia con `update` sobre la misma notificación, sin volver a crearla. `textoDescansoNotificacion` en `src/lib/workout-control.ts`, suscripción mínima en `WorkoutControlsSync.tsx`; 7 pruebas nuevas de lógica, 3 de componente y 860 en Vitest. |
| v8.5.93 | F14.6 | **Exportar e importar tus rutinas**: una rutina propia se exporta a un JSON legible —`nombre`, `ejercicios`, `series`, `repeticiones` o `segundos`, `descanso`— y se reimporta con validación (JSON roto, archivo de otra app, copia de seguridad, sin ejercicios o con series/reps inválidas se rechazan con aviso claro). `src/lib/routine-transfer.ts` (22 pruebas), botón de exportar en cada rutina (compartir nativo en el APK, descarga en web) e «Importar rutina» siempre visible; `saveRoutine` completa `ownerUserId` y `createdAt`, así que las rutinas guardadas e importadas aparecen por fin en «Mis Rutinas» y se pueden borrar. 882 pruebas en Vitest y `e2e/routine-export-import.spec.js` 3/3 en escritorio y móvil. |
| v8.5.94 | F15.1 | **La copia de seguridad se lleva tus rutinas propias**: «Exportar Copia de Seguridad» incluye ya las rutinas del constructor y las importadas en el JSON (`routines`), validadas al leer; las copias antiguas sin rutinas se restauran igual y una copia solo con rutinas deja de rechazarse como vacía. Al restaurar vuelven a «Mis Rutinas» con el dueño de este dispositivo, sin duplicar las que ya estén (mismo id o mismo contenido), el resumen dice cuántas rutinas entraron y la lista se recarga sola. 8 pruebas nuevas (916 en Vitest) y `e2e/backup-json.spec.js` 5/5 en escritorio y móvil. |
