# Juegos cooperativos de reflejos — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Añadir una sesión de juego simultánea (dos niños a la vez, en una tableta, sin turnos) y tres juegos cooperativos sobre ella: Globo al aire, Torre a dos y Leñadores.

**Architecture:** Motores puros y deterministas (`paso(estado, dt, entradas)`) detrás de una interfaz común `MotorSimultaneo`. Una sesión nueva (`sesionSimultanea.ts`, hermana de `gameSession`, que no se toca) une bucle de paso fijo, entrada por mitades de pantalla (Pointer Events), fases y récord compartido en `localStorage`. Los juegos entran al catálogo con `tipo: cooperar` y la página `[slug].astro` salta los modales de modo/solitario/remoto para ellos.

**Tech Stack:** Astro 7, TypeScript, vitest (`npm test`), Playwright (`npm run test:e2e`), canvas 2D, `npm` (no pnpm).

**Spec:** `docs/superpowers/specs/2026-12-12-juegos-cooperativos-design.md`

## Global Constraints

- Motores puros con tests en `src/games/<slug>/engine.ts` + `Board.astro`; slug = nombre de carpeta = nombre del `.md` del catálogo (el selector e2e depende de ello). Slugs: `globo-al-aire`, `torre-a-dos`, `lenadores`.
- Catálogo de cada juego: `minJugadores: 2`, `maxJugadores: 2`, `duracion: rapido`, `edad: 5`, `tipo: cooperar`. Nuevo valor en `TIPOS`: `cooperar` con icono 🤝 y texto «Cooperar».
- Sin modal de solitario ni de juego remoto para `tipo: cooperar`. Remoto fuera de alcance.
- `src/lib/gameSession.ts` y el worker **no se modifican**; los 27 juegos por turnos no cambian de comportamiento.
- Pasan los tests transversales: `sinColoresFijos` (en `.astro` no hay `#ddd`, `#b00020`, `#666`, `#bbb`, ni `fill|color: #fff`), `contraste`, `paleta`, `catalogo`, `manifiesto`. Colores del canvas leídos con `getComputedStyle(document.documentElement)` de `--color-player-1`, `--color-player-2`, `--color-accent`, `--color-text`, `--color-line`, `--color-surface` (`--a/--b/--c` NO sirven: solo existen dentro del SVG de `IconoJuego`), y releídos al cambiar el tema (`MutationObserver` sobre `data-tema` y `prefers-color-scheme`); nunca hex fijos.
- Sin fuentes ni recursos externos (PWA sin conexión). No se copia HTML, arte ni fuentes de goofyfish.
- Reutilizar lo existente: `solicitarWakeLock`/`liberarWakeLock` (`src/lib/wakeLock.ts`), `lanzarConfeti` (`src/lib/confeti.ts`), `emitirSenal` (`src/lib/feedback.ts`).
- Vitest corre en entorno `node` sin jsdom: los tests de DOM usan `vi.stubGlobal` y objetos falsos (patrón de `src/lib/gameSession.test.ts`); no se añade jsdom.
- Horizontal y vertical; multitoque imprescindible. Cada mitad de pantalla = un niño (izquierda = zona 1, derecha = zona 2, también en vertical).
- Tono: sin «game over» humillante ni cuenta atrás estresante. Texto de cierre con récord: «¡Nuevo récord de los dos!»; sin récord: «¡Lo hicieron genial juntos!» (decisión del plan).
- Convenciones: textos de UI y mensajes de commit en español, commits convencionales; los commits terminan con la línea de atribución que indique el sistema en la sesión de ejecución. Trabajar en una rama `feat/juegos-cooperativos` (worktree vía `superpowers:using-git-worktrees`). El PR exige el chequeo `e2e / e2e`.

## Review Focus

1. Un dedo que empieza en una mitad y se arrastra a la otra no cambia de zona; dos dedos en la misma mitad no rompen el estado (Task 3).
2. Pestaña oculta, cambio de app (`pagehide`/`blur`) o rotación a mitad de partida: el juego se pausa, el mapa de punteros se limpia y al volver no hay un salto de tiempo gigante (Tasks 2, 3 y 4).
3. `localStorage` no disponible o con un récord corrupto (`"abc"`, negativo, `NaN`): no rompe, el récord vale 0 (Task 1).
4. Ráfagas de toques y ambos niños tocando en el mismo fotograma: resultado determinista, sin doble conteo (Tasks 5, 7, 8).
5. «Jugar otra vez» con doble toque, o reinicio durante la pantalla de fin: no crea dos bucles ni registra el récord dos veces (Task 4).

---

### Task 1: Récord compartido

**Files:**
- Create: `src/lib/record.ts`
- Test: `src/lib/record.test.ts`

**Interfaces:**
- Produces: `obtenerRecord(slug: string): number` · `registrarPuntaje(slug: string, puntaje: number): { record: number; esNuevo: boolean }`. Clave `pencilgames:record:<slug>`.

- [ ] **Step 1: Write the failing tests** (`record.test.ts`, mismo patrón de stubs de `localStorage` que `marcador.test.ts`): `obtenerRecord` sin dato → `0`; tras `registrarPuntaje('x', 5)` → `{record:5, esNuevo:true}` y `obtenerRecord('x') === 5`; un puntaje menor (`3`) → `{record:5, esNuevo:false}`; igual (`5`) → `esNuevo:false`; puntaje `0` nunca es récord; valores corruptos (`"abc"`, `"-4"`, `"NaN"`) leen como `0`; si `localStorage` lanza al leer o escribir, no lanza y devuelve el récord calculado en memoria; slugs distintos no se pisan.
- [ ] **Step 2: Run** `npx vitest run src/lib/record.test.ts` → FAIL (módulo no existe).
- [ ] **Step 3: Implement** ambas funciones con `try/catch` silencioso como `marcador.ts`; el récord solo sube con puntaje entero `> récord anterior`.
- [ ] **Step 4: Run** el mismo comando → PASS.
- [ ] **Step 5: Commit** `feat(record): récord compartido por juego en localStorage`.

---

### Task 2: Bucle de paso fijo

**Files:**
- Create: `src/lib/bucle.ts`
- Test: `src/lib/bucle.test.ts`

**Interfaces:**
- Produces: `crearBucle(opts: { paso: (dtMs: number) => void; pintar: () => void; pasoFijoMs?: number; maxDtMs?: number; raf?: (cb: (t: number) => void) => number; caf?: (id: number) => void }): { iniciar(): void; pausar(): void; activo(): boolean }`. Por defecto `pasoFijoMs = 1000/60`, `maxDtMs = 100`; `raf/caf` inyectables para tests; los valores por defecto (`requestAnimationFrame`) se resuelven de forma perezosa dentro de `iniciar()`, nunca al importar el módulo (en `node` no existen).

- [ ] **Step 1: Write the failing tests** con `raf` falso controlado a mano: con 50 ms transcurridos llama a `paso` el número entero de pasos fijos que caben y `pintar` una vez por fotograma; el resto de tiempo se acumula al siguiente fotograma; un fotograma de 5000 ms se recorta a `maxDtMs` (nunca más de `maxDtMs/pasoFijoMs` pasos); `pausar()` cancela el `raf` pendiente y `activo()` pasa a `false`; tras `pausar()` y `iniciar()` el primer fotograma **no** acumula el tiempo en pausa (sin salto); `iniciar()` dos veces seguidas no crea dos bucles.
- [ ] **Step 2: Run** `npx vitest run src/lib/bucle.test.ts` → FAIL.
- [ ] **Step 3: Implement** `crearBucle` con acumulador; al iniciar se descarta el último timestamp conocido.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(bucle): bucle de paso fijo con pausa y recorte de tiempo`.

---

### Task 3: Entrada por zonas (mitades de pantalla)

**Files:**
- Create: `src/lib/zonas.ts`
- Test: `src/lib/zonas.test.ts`

**Interfaces:**
- Produces:
  - `type Zona = 1 | 2`
  - `interface EntradaZona { zona: Zona; tipo: 'abajo' | 'mueve' | 'arriba'; x: number; y: number }` (x, y normalizados 0..1 **dentro de la mitad**).
  - `zonaDeX(xRelativa: number): Zona` (`< 0.5` → 1, si no 2).
  - `normalizarEnZona(zona: Zona, xRel: number, yRel: number): { x: number; y: number }` (recorta a 0..1).
  - `enlazarZonas(el: HTMLElement, alEntrada: (e: EntradaZona) => void): { desenlazar(): void; limpiarPunteros(): void }`.
- Decisiones adicionales: se ignoran `pointermove`/`pointerup` de punteros no registrados (el ratón no mueve nada sin pulsar) y eventos con `button !== 0`; `setPointerCapture` va en `try/catch` (lanza `NotFoundError` si el puntero ya terminó); `lostpointercapture` equivale a `arriba`; `getBoundingClientRect()` se recalcula en cada `pointerdown`; `contextmenu` hace `preventDefault`; se expone `limpiarPunteros(): void` en el objeto devuelto para vaciar el mapa `pointerId → zona` al pausar (al cambiar de app nunca llega el `pointerup`). CSS de `#zonas` (lo aplica T6): `touch-action:none; user-select:none; -webkit-user-select:none; -webkit-touch-callout:none; overscroll-behavior:none`.
- Decisión: al hacer `abajo`, el puntero queda asignado a la zona de origen (por `pointerId`) hasta `arriba`/`cancel`; los `mueve`/`arriba` de ese puntero usan siempre esa zona aunque el dedo cruce la mitad. `el.style.touchAction = 'none'`; se usa `setPointerCapture`.

- [ ] **Step 1: Write the failing tests**: `zonaDeX(0.49)===1`, `zonaDeX(0.5)===2`; `normalizarEnZona(2, 0.75, 0.5)` → `{x:0.5,y:0.5}`; recorte de valores fuera de rango. Entorno `node`: `el` es un `EventTarget` con `style`, `getBoundingClientRect` (ancho 1000) y `setPointerCapture` falsos, y los eventos son `Object.assign(new Event('pointerdown'), { pointerId, clientX, clientY, button: 0 })`: dos punteros distintos (id 1 en x=100, id 2 en x=900) emiten `abajo` en zonas 1 y 2; un `mueve` del puntero 1 con x=900 sigue emitiendo `zona:1`; dos punteros con la misma zona emiten ambos sin lanzar; `pointercancel` y `lostpointercapture` emiten `arriba`; `pointermove` sin `pointerdown` previo no emite nada; `button: 2` se ignora; si `setPointerCapture` lanza, la entrada se emite igual; `limpiarPunteros()` hace que un `pointermove` posterior no emita; tras `desenlazar()` no se emite nada.
- [ ] **Step 2: Run** `npx vitest run src/lib/zonas.test.ts` → FAIL.
- [ ] **Step 3: Implement** las cuatro exportaciones.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(zonas): entrada multitáctil por mitades de pantalla`.

---

### Task 4: Sesión simultánea

**Files:**
- Create: `src/lib/sesionSimultanea.ts`
- Test: `src/lib/sesionSimultanea.test.ts`

**Interfaces:**
- Consumes: `crearBucle` (T2), `enlazarZonas`/`EntradaZona` (T3), `registrarPuntaje`/`obtenerRecord` (T1).
- Produces:
  - `interface MotorSimultaneo<E> { crear(semilla: number): E; paso(e: E, dtMs: number, entradas: readonly EntradaZona[]): E; terminado(e: E): boolean; puntaje(e: E): number }` — `paso` no muta `e`.
  - `type Fase = 'inicio' | 'jugando' | 'pausa' | 'fin'`
  - `interface ConfigSesionSimultanea<E> { slug: string; motor: MotorSimultaneo<E>; zonasEl: HTMLElement; pintar(e: E, info: { fase: Fase; record: number }): void; alCambiarFase?(fase: Fase): void; alTerminar?(r: { puntaje: number; record: number; esNuevo: boolean }): void; semilla?: () => number; fabricaBucle?: typeof crearBucle }` (`fabricaBucle` permite inyectar un bucle falso en tests).
  - `interface SesionSimultanea { fase(): Fase; pausar(): void; reiniciar(): void; destruir(): void }`
  - `iniciarSesionSimultanea<E>(config: ConfigSesionSimultanea<E>): SesionSimultanea`
- Reglas: fase inicial `inicio` (estado `crear(semilla)` pintado, bucle parado); el primer `abajo` de cualquier zona la pasa a `jugando` y arranca el bucle; ese mismo toque **sí** se entrega al motor; `visibilitychange` con `document.hidden`, `pagehide`, `blur` de la ventana o `pausar()` → `pausa` (bucle parado, `limpiarPunteros()`), pero **solo desde `jugando`** (en `inicio` y `fin` se ignora); un `abajo` en `pausa` vuelve a `jugando` y no se entrega al motor; cuando `terminado(estado)` → bucle parado, fase `fin`, **una sola** llamada a `registrarPuntaje` + `alTerminar`; `reiniciar()` vuelve a `inicio` con estado nuevo y es idempotente (dos llamadas seguidas = un solo estado/bucle); `destruir()` quita listeners y para el bucle. Las entradas llegadas entre pasos se acumulan y se entregan en el siguiente `paso`. `solicitarWakeLock()` al entrar en `jugando`; `liberarWakeLock()` en `pausa`, `fin` y `destruir()`.

- [ ] **Step 1: Write the failing tests** con un motor falso (estado = contador de pasos y de toques; termina al llegar a N toques) y `fabricaBucle` falsa que avanza a mano (entorno `node`: `vi.stubGlobal('document', …)` con `hidden` y `addEventListener` para `visibilitychange`, `vi.stubGlobal('window', …)` para `pagehide`/`blur`, `vi.stubGlobal('localStorage', …)`; `zonasEl` es el falso de T3; `vi.mock` de `wakeLock`): fase inicial `inicio` y bucle sin arrancar; primer toque → `jugando` y el motor lo recibe; `visibilitychange` con `hidden` → `pausa`; `pagehide` y `blur` también; en `inicio` y `fin` se ignoran; `pausar()` explícito pausa; toque en `pausa` → `jugando` sin entregar entrada; al terminar `alTerminar` se llama exactamente una vez con `{puntaje, record, esNuevo:true}` y el récord queda guardado; `reiniciar()` dos veces seguidas deja una sola instancia de bucle; después de `fin`, los toques no llegan al motor hasta `reiniciar()`; `destruir()` desenlaza.
- [ ] **Step 2: Run** `npx vitest run src/lib/sesionSimultanea.test.ts` → FAIL.
- [ ] **Step 3: Implement** `iniciarSesionSimultanea` (la máquina de fases; la semilla por defecto `Date.now()`).
- [ ] **Step 4: Run** `npx vitest run src/lib/sesionSimultanea.test.ts` → PASS.
- [ ] **Step 5: Commit** `feat(sesion): sesión simultánea con fases, pausa y récord`.

---

### Task 5: Motor de Globo al aire

**Files:**
- Create: `src/games/globo-al-aire/engine.ts`
- Test: `src/games/globo-al-aire/engine.test.ts`

**Interfaces:**
- Consumes: `MotorSimultaneo`, `EntradaZona` (T3/T4).
- Produces: `interface EstadoGlobo { x: number; y: number; vx: number; vy: number; botes: number; tocoSuelo: boolean; tiempoMs: number }` (mundo normalizado: x e y en 0..1, y=1 es el suelo) y `motorGlobo: MotorSimultaneo<EstadoGlobo>`. Constantes exportadas (`GRAVEDAD`, `IMPULSO_BOTE`, `RADIO`) para que Board y tests las compartan; valores iniciales a tuning (un niño de 5 años debe poder sostenerlo varios botes).
- Reglas: el globo cae por gravedad; un `abajo` de la zona N cuando el globo está en la mitad N (`x < 0.5` ↔ zona 1) le da impulso hacia arriba y lo empuja suavemente hacia el centro de la otra mitad, y suma un bote; un `abajo` cuando el globo está en la otra mitad **no hace nada**; rebota en las paredes laterales y en el techo (`y` se recorta a `≥ RADIO`); el impulso **fija** `vy = -IMPULSO_BOTE` (no suma) y, tras un bote, esa zona no puede volver a botar hasta que el globo pase a la otra mitad o empiece a caer (`vy > 0`); `y ≥ 1 - RADIO` → `tocoSuelo` y `terminado`. `puntaje` = `botes`. La semilla solo decide la `x` y el empuje lateral iniciales.

- [ ] **Step 1: Write the failing tests**: `crear(1)` tiene `botes 0` y `tocoSuelo false`; sin entradas, tras suficientes pasos de 16 ms el globo toca el suelo y `terminado` es `true`; `abajo` en la zona correcta con el globo en esa mitad sube `vy` (negativa) y `botes === 1`; `abajo` en la zona equivocada deja el estado igual (salvo el paso de gravedad); dos `abajo` de zonas distintas en el mismo paso, con el globo en una sola mitad, cuentan un solo bote; dos `abajo` de la misma zona en pasos seguidos = 1 bote; `y ≥ RADIO` siempre; el globo nunca sale de `0 ≤ x ≤ 1`; determinismo: misma semilla y mismas entradas → mismo estado; `paso` no muta el estado de entrada (`Object.freeze`).
- [ ] **Step 2: Run** `npx vitest run src/games/globo-al-aire/engine.test.ts` → FAIL.
- [ ] **Step 3: Implement** `motorGlobo` (RNG con semilla mulberry32 local al módulo; integración con el `dt` recibido).
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Commit** `feat(globo-al-aire): motor cooperativo del globo`.

---

### Task 6: Integración de punta a punta con Globo al aire

El corte vertical que valida sesión, catálogo, página y e2e. Al terminar, el sitio ya ofrece un juego cooperativo jugable.

**Files:**
- Modify: `src/lib/catalogo.ts` (añadir `'cooperar'` a `TIPOS` y su entrada en `TIPO_INFO`: `{ icono: '🤝', texto: 'Cooperar' }`)
- Modify: `src/pages/juegos/[slug].astro`, `src/components/ModalInstrucciones.astro`
- Create: `src/components/TableroCooperativo.astro`, `src/games/globo-al-aire/Board.astro`, `src/content/juegos/globo-al-aire.md`
- Modify: `src/components/IconoJuego.astro` (miniatura 48×48 del globo), `e2e/juegos/adaptadores.ts`
- Modify: `src/lib/catalogo.test.ts` (`hay 28 juegos`; el test «declaran minJugadores: 1» se aplica solo a los juegos con `tipo` distinto de `cooperar`; nuevo test «los juegos cooperar declaran minJugadores: 2 y maxJugadores: 2»), `e2e/portada.spec.ts` (conteos del filtro de edad: 4 juegos de 5 años y 18 con 5+7)
- Test: `src/lib/filtros.test.ts` (añadir un caso de regresión con `tipo: 'cooperar'`)

**Interfaces:**
- Consumes: `iniciarSesionSimultanea`, `motorGlobo`, `obtenerRecord`.
- Produces: `TableroCooperativo.astro` con props `{ etiquetaZona1: string; etiquetaZona2: string }` y estos ids/atributos estables: contenedor `#tablero-juego` con `data-fase` (`inicio|jugando|pausa|fin`); `#zonas` (recibe la entrada) con dos hijos `#zona-1` y `#zona-2` y un `<canvas id="lienzo">` debajo; `#hud-puntaje`, `#hud-record`; overlay `#overlay` con `#overlay-mensaje` y botón `#overlay-jugar`; enlace «← Juegos» a `/` y botón «Reiniciar». Módulo `src/lib/paleta-canvas.ts` **no** hace falta: leer variables con `getComputedStyle(document.documentElement)` dentro del `Board`.

- [ ] **Step 1: Write the failing tests**: en `filtros.test.ts`, `coincide` con `tipos: new Set(['cooperar'])` acepta un juego `tipo:'cooperar'` y rechaza uno `'bloquear'`. Ejecutar `npx vitest run src/lib/catalogo.test.ts src/lib/filtros.test.ts` tras añadir `cooperar` a `TIPOS` y confirmar que falla solo `catalogo.test.ts` («cada tipo lo usa al menos un juego»); el caso de filtros es de regresión y pasa desde el principio. Actualizar `catalogo.test.ts` y `portada.spec.ts` como se indica arriba.
- [ ] **Step 2: Run** los tests anteriores → FAIL solo en `catalogo.test.ts`.
- [ ] **Step 3: Implement el catálogo y el contenido**: `catalogo.ts` como arriba; `globo-al-aire.md` con `title: "Globo al aire"`, `description` en una frase, los campos de Global Constraints y reglas breves (4–5 líneas, lenguaje para niños de 5 años).
- [ ] **Step 4: Implement la página**: en `[slug].astro`, `const cooperativo = juego.data.tipo === 'cooperar'`; si es cooperativo no se renderizan `ModalModoJuego`, `ModalJuegoRemoto`, `ModalJugadores`, `ModalContinuarPartida`, `ModalOpcionesSolo` ni `AccionesCabecera`; `ModalInstrucciones` recibe `sinRemoto={cooperativo}` (renderiza el botón `#modal-instrucciones-remoto` con `hidden` para no romper su script, que lo busca por id, y en ese caso `enFlujoSala` vale `false` para que `?sala=X` no deje la página en blanco; pasar `data-sin-remoto` al modal); `#contenedor-tablero` lleva `data-cooperativo`; en el `<script>` el bloque actual de listeners se ejecuta solo si **no** es cooperativo, y si lo es, `instrucciones-cerradas` → `contenedorTablero.hidden = false`. `registrarReciente` se mantiene para todos. En cooperativo el botón «?» (`#modal-instrucciones-abrir`, `position: fixed` abajo a la derecha) se oculta mientras `data-fase="jugando"` y abrir las instrucciones pausa la sesión (`pausar()`).
- [ ] **Step 5: Implement `TableroCooperativo.astro` y `globo-al-aire/Board.astro`**: el `Board` registra en `BOARDS` de `[slug].astro` (`'globo-al-aire': GloboAlAireBoard`); su `<script>` dimensiona el canvas con un `ResizeObserver` sobre `#zonas` (el tablero nace dentro de `#contenedor-tablero hidden`: `resize` no se dispara al mostrarlo); `#zonas` ocupa `height: calc(100dvh - <alto de la cabecera>)` y el canvas lleva `display:block; width:100%; height:100%` (si no, el chequeo de desborde de `e2e/juegos.spec.ts` falla con DPR > 1); un cambio de tamaño u orientación a mitad de partida llama `pausar()`; lee los colores del tema por variables CSS, llama `iniciarSesionSimultanea` con `motorGlobo`, pinta globo, suelo y la línea divisoria entre mitades en trazo de lápiz, actualiza `#hud-puntaje`/`#hud-record`, copia la fase a `data-fase`, y en `alTerminar` muestra el mensaje de cierre (copias de Global Constraints) en `#overlay`, lanza `lanzarConfeti()` si `esNuevo` y emite `emitirSenal` en cada bote/acierto. `#overlay` es **hermano** de `#zonas`, no hijo (si no, el toque en «Jugar otra vez» llega a la sesión como `abajo`); solo es visible en `pausa` y `fin`, y en `inicio` hay un rótulo «Toquen para empezar» con `pointer-events: none` (el clic de e2e en `#zona-1` no queda interceptado); `#overlay-jugar` queda `disabled` durante 800 ms al entrar en `fin` (evita que el `click` de compatibilidad del último toque lo accione). «Jugar otra vez» llama `sesion.reiniciar()`; «Reiniciar» va fuera de `#zonas` y pide confirmación con el patrón de `#confirmar-reinicio` de `ControlesPartida`. No se duplica «← Juegos»: la cabecera de `[slug].astro` ya lo tiene. Estilos sin colores fijos; zonas ≥ 48 px de alto; `touch-action: none`.
- [ ] **Step 6: Implement miniatura y e2e**: entrada `'globo-al-aire'` en el registro `ICONOS` de `IconoJuego.astro` (globo + dos manos/líneas, `currentColor`, `var(--a)`, `var(--b)`); en `adaptadores.ts` el adaptador específico `'globo-al-aire'`: `jugar` hace clic en `#zona-1` y luego `#zona-2`; `huella` devuelve ``${data-fase de #tablero-juego}|${texto de #hud-puntaje}``.
- [ ] **Step 7: Run** `npm test`, `npm run check`, `npm run build` → todo en verde; luego `npm run test:e2e:install` (una vez) y `E2E_SUITES=juegos E2E_SLUGS=globo-al-aire npm run test:e2e` → PASS; y `E2E_SUITES=portada npm run test:e2e` → PASS (la tarjeta nueva aparece y los conteos de edad están actualizados). Como el PR toca `src/lib/`, CI corre todas las suites: ejecutar también `npm run test:e2e` completo antes del PR.
- [ ] **Step 8: Verificar a mano** con `npm run dev`: la portada muestra la tarjeta y el filtro «Cooperar»; instrucciones → tablero sin modales de modo; dos dedos a la vez en una tableta o emulación táctil; rotación a vertical; pestaña oculta pausa; cierre con mensaje de récord y récord persistente tras recargar.
- [ ] **Step 9: Commit** `feat(globo-al-aire): primer juego cooperativo (tipo cooperar, página, e2e)`.

---

### Task 7: Torre a dos

**Files:**
- Create: `src/games/torre-a-dos/engine.ts`, `src/games/torre-a-dos/Board.astro`, `src/content/juegos/torre-a-dos.md`
- Modify: `src/pages/juegos/[slug].astro` (registro en `BOARDS`), `src/components/IconoJuego.astro` (entrada en `ICONOS`), `e2e/juegos/adaptadores.ts`, `src/lib/catalogo.test.ts` (`hay 29 juegos`), `e2e/portada.spec.ts` (conteos de edad 5 y 5+7: 5 y 19)
- Test: `src/games/torre-a-dos/engine.test.ts`

**Interfaces:**
- Consumes: `MotorSimultaneo`, `EntradaZona`, `TableroCooperativo`.
- Produces: `EstadoTorre { gruaX: number; caja: { x: number; y: number } | null; piso: number[] /* x del centro de cada caja apilada */; oscilacion: number; derrumbada: boolean }` y `motorTorre: MotorSimultaneo<EstadoTorre>`. `puntaje` = `piso.length`.
- Reglas: la zona 1 controla la grúa (`abajo`/`mueve` fijan `gruaX = x` de la zona, mapeado al ancho total 0..1); la zona 2 suelta la caja con `abajo` (la caja nace en `gruaX`, cae, `x` fija); solo una caja a la vez (un `abajo` de zona 2 con caja en el aire se ignora); al aterrizar, `desvio = |caja.x - ultimoCentro|` (sobre el suelo, el centro de referencia es `0.5`); `desvio > 0.6 * ANCHO_CAJA` → `derrumbada = true` y `terminado`; si no, se apila y `oscilacion += desvio`; `oscilacion > LIMITE_OSCILACION` → `derrumbada`; un desvío casi nulo reduce `oscilacion` (la torre se estabiliza). La zona 1 no puede soltar ni la zona 2 mover la grúa. **Para que haga falta cooperar:** la caja colgada oscila sola de lado a lado (amplitud y velocidad crecen con `piso.length`, fase según la semilla); mientras hay un dedo en la zona 1 la oscilación se amortigua y `gruaX` sigue al dedo; la zona 2 suelta. Sin la zona 1, soltar repetidamente acaba derrumbando la torre.

- [ ] **Step 1: Write the failing tests**: `mueve` de zona 1 cambia `gruaX` y de zona 2 no; `abajo` de zona 1 no suelta caja; `abajo` de zona 2 crea caja en `gruaX`; segundo `abajo` con caja en el aire no crea otra; caja que cae sobre el centro apila (`puntaje 1`); caja con desvío mayor que `0.6 * ANCHO_CAJA` termina la partida; varios desvíos pequeños acumulan `oscilacion` hasta derrumbar; sin entradas de la zona 1, soltar cajas repetidamente derrumba la torre en ≤ 12 cajas (probar con 50 semillas); determinismo y no mutación.
- [ ] **Step 2: Run** `npx vitest run src/games/torre-a-dos/engine.test.ts` → FAIL.
- [ ] **Step 3: Implement** `motorTorre` y exportar `ANCHO_CAJA`, `LIMITE_OSCILACION`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Implement `Board.astro`** sobre `TableroCooperativo` (ids de T6): dibuja grúa, caja, torre que se ladea con `oscilacion`, y al derrumbarse una animación breve y graciosa antes del mensaje de cierre; contenido `.md` (mismos campos que Globo); registro en `BOARDS`; miniatura; adaptador e2e: `jugar` hace `mouse` de arrastre en `#zona-1` y clic en `#zona-2`; `huella` = `data-fase|#hud-puntaje`.
- [ ] **Step 6: Run** `npm test`, `npm run check`, `npm run build`, `E2E_SUITES=juegos E2E_SLUGS=torre-a-dos npm run test:e2e` → PASS.
- [ ] **Step 7: Commit** `feat(torre-a-dos): juego cooperativo de la torre`.

---

### Task 8: Leñadores

**Files:**
- Create: `src/games/lenadores/engine.ts`, `src/games/lenadores/Board.astro`, `src/content/juegos/lenadores.md`
- Modify: `src/pages/juegos/[slug].astro`, `src/components/IconoJuego.astro` (entrada en `ICONOS`), `e2e/juegos/adaptadores.ts`, `src/lib/catalogo.test.ts` (`hay 30 juegos`), `e2e/portada.spec.ts` (conteos de edad 5 y 5+7: 6 y 20)
- Test: `src/games/lenadores/engine.test.ts`

**Interfaces:**
- Produces: `EstadoLenadores { segmentos: Array<'izq' | 'der' | null>; trozos: number; tiempoRestanteMs: number; aturdidoMs: [number, number] }` y `motorLenadores: MotorSimultaneo<EstadoLenadores>`; constantes `DURACION_MS = 45000`, `ATURDIMIENTO_MS = 1000`. `puntaje` = `trozos`.
- Reglas: `segmentos[0]` es el de abajo; la zona 1 es el leñador izquierdo y la zona 2 el derecho; un `abajo` de la zona N, si ese leñador no está aturdido, intenta golpear: si `segmentos[0]` tiene rama en **su** lado → `aturdidoMs[N-1] = ATURDIMIENTO_MS` y no se corta; si no, el segmento se elimina (`trozos++`) y se repone por arriba; la rama de un lado no impide al otro leñador cortar ese mismo segmento (se ayudan); nunca hay rama en ambos lados de un segmento ni más de 3 segmentos seguidos con rama; el juego termina cuando `tiempoRestanteMs ≤ 0` (el cierre celebra lo cortado, sin derrota); dos golpes de ambos leñadores en el mismo paso cortan **dos** segmentos distintos si ambos pueden, en orden de zona, y el segundo golpe no aturde si la rama apareció por el corte del primero; cada leñador tiene un enfriamiento de 150 ms entre golpes (`ENFRIAMIENTO_MS`, en `EstadoLenadores` como `enfriamientoMs: [number, number]`). El tiempo se muestra como un sol que baja, sin números ni barra.

- [ ] **Step 1: Write the failing tests**: golpe de la zona 1 con segmento libre → `trozos 1` y el tronco sigue con la misma longitud; golpe con rama propia → aturdido y `trozos` igual; golpe del otro leñador sobre ese mismo segmento sí corta; aturdido ignora golpes hasta pasar `ATURDIMIENTO_MS`; generación nunca produce segmentos con rama en ambos lados ni más de 3 ramas seguidas (probar con 200 semillas); `tiempoRestanteMs` baja con `dt` y `terminado` a 0; determinismo y no mutación; ráfaga de ambos golpes en un mismo paso suma 2 cuando ambos pueden.
- [ ] **Step 2: Run** `npx vitest run src/games/lenadores/engine.test.ts` → FAIL.
- [ ] **Step 3: Implement** `motorLenadores`.
- [ ] **Step 4: Run** → PASS.
- [ ] **Step 5: Implement `Board.astro`** (tronco central, dos leñadores en los lados, sol que baja en trazo de lápiz (sin cuenta atrás numérica), gesto gracioso al aturdirse), `.md`, registro en `BOARDS`, miniatura y adaptador e2e (`jugar` = clic en `#zona-1` y `#zona-2`; `huella` = `data-fase|#hud-puntaje`).
- [ ] **Step 6: Run** `npm test`, `npm run check`, `npm run build`, `E2E_SUITES=juegos E2E_SLUGS=lenadores npm run test:e2e` → PASS.
- [ ] **Step 7: Commit** `feat(lenadores): juego cooperativo de los leñadores`.

---

### Task 9: Verificación final y PR

**Files:**
- Modify: `README.md` (una línea: existen juegos cooperativos de tiempo real y cómo añadir uno nuevo: motor `MotorSimultaneo` + `TableroCooperativo` + adaptador e2e específico)

- [ ] **Step 1: Run** `npm run test:all`, `npm run check`, `npm run build` → todo verde; `npm run test:e2e` (todas las suites) → verde. Si algo falla, usar `superpowers:systematic-debugging`, no tocar `gameSession`.
- [ ] **Step 2: Verificar en dispositivo real** (tableta u otra pantalla táctil con multitoque): los tres juegos con dos dedos simultáneos, vertical y horizontal, pausa al cambiar de app. Anotar el resultado en el PR; si el navegador descarta toques simultáneos, abrir issue y no fusionar sin decidirlo con Carlos.
- [ ] **Step 3: Commit** `docs: documentar juegos cooperativos`; abrir PR (la descripción termina con `🤖 Generated with [Claude Code](https://claude.com/claude-code)`), esperar el chequeo requerido `e2e / e2e`.
