# Globo al aire con monigotes que saltan — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que en Globo al aire cada niño controle su monigote (salta hacia donde toca y golpea el globo con el cuerpo), con una figura animada reutilizable.

**Architecture:** El motor puro de Globo pasa a modelar dos personajes (posición, salto, carrera) además del globo; una figura con esqueleto (`figuraLapiz.ts`, pose pura + dibujo en canvas) la pintan el tablero y, más adelante, otros juegos. La sesión simultánea y `TableroCooperativo` del PR #145 se reutilizan; solo se añade un parámetro opcional `contexto` (aspecto de pantalla) a `crear`.

**Tech Stack:** Astro 7, TypeScript, vitest (`npm test`), Playwright (`npm run test:e2e`), canvas 2D, `npm`.

**Spec:** `docs/superpowers/specs/2026-12-12-globo-al-aire-figuras-design.md` (parte de `2026-12-12-juegos-cooperativos-design.md`, ya implementado en el PR #145).

## Global Constraints

- Motor puro y determinista (`paso` no muta el estado de entrada); `src/lib/gameSession.ts` y el worker **no se tocan**; Torre a dos y Leñadores **no cambian** (siguen con `crear(semilla)`).
- Un bote = un punto; el globo termina la partida al tocar el suelo; sin combos, «perfect», varios globos ni mareo (no-objetivos del spec).
- Cada monigote queda confinado a su mitad; el toque en la mitad N controla al monigote N y solo cuenta su coordenada horizontal; un salto extra en el aire como máximo.
- Colores del canvas desde variables del tema (`--color-player-1`, `--color-player-2`, `--color-accent`, `--color-text`, `--color-surface`) leídas con `getComputedStyle`; nunca hex fijos (tests `sinColoresFijos`, `contraste`, `paleta`).
- Vitest corre en entorno `node` sin jsdom (stubs con `vi.stubGlobal`, objetos falsos; sin añadir jsdom).
- Mundo lógico: alto 1, ancho `A = anchoDeMundo(aspecto)` = aspecto recortado a [1.0, 2.0] (1.6 si no hay dato); coordenadas con y hacia abajo, suelo en `SUELO_Y = 0.9`.
- Textos de UI y commits en español, commits convencionales, terminados con la línea de atribución que indique el sistema en la sesión de ejecución. Rama `feat/globo-figuras` desde `main`. El PR exige los chequeos `e2e / e2e` y `test / test-and-check` (los `bot.test.ts` de 30 ms son intermitentes: se relanza el job).

## Review Focus

1. Rotar o redimensionar la pantalla a mitad de partida: el mundo se dibuja sin deformar a los monigotes y sin moverlos de sitio (Task 4).
2. Toques pegados a la línea central o a los bordes, y ráfagas de toques: el objetivo queda dentro de la mitad propia y nunca hay más de un salto extra (Task 3).
3. Bote desde el monigote parado o saltando: el globo no se pega al techo y la cabeza es golpeable (Task 3).
4. Los dos monigotes solapando el globo en el mismo paso: un solo bote, resultado determinista (Task 3).
5. Aspecto extremo o nulo (`alto` 0, muy ancho, muy alto): no hay `NaN`/`Infinity` y el mundo sigue jugable (Tasks 1 y 3).

---

### Task 1: Contexto de pantalla en la sesión

**Files:**
- Modify: `src/lib/sesionSimultanea.ts`, `src/lib/tableroCooperativo.ts`
- Test: `src/lib/sesionSimultanea.test.ts`

**Interfaces:**
- Produces: `interface ContextoJuego { aspecto: number }` (ancho/alto de `#zonas`); `MotorSimultaneo<E>.crear(semilla: number, contexto?: ContextoJuego): E` (el segundo parámetro es opcional: los motores de Torre y Leñadores siguen válidos); `ConfigSesionSimultanea<E>.contexto?: () => ContextoJuego`.

- [ ] **Step 1: Write the failing tests** (`sesionSimultanea.test.ts`, con el motor falso ya existente ampliado para registrar los argumentos de `crear`): al crear la sesión, `crear` recibe `(semilla, {aspecto: 1.5})` cuando `config.contexto = () => ({aspecto: 1.5})`; tras `reiniciar()` vuelve a leer `contexto()` (con un valor distinto) y se lo pasa; sin `config.contexto`, `crear` recibe el segundo argumento `undefined`.
- [ ] **Step 2: Run** `npx vitest run src/lib/sesionSimultanea.test.ts` → FAIL (el motor no recibe contexto).
- [ ] **Step 3: Implement** el tipo `ContextoJuego`, el segundo parámetro de `crear` y la lectura de `config.contexto?.()` en los dos sitios donde la sesión llama a `motor.crear` (inicio y `reiniciar`).
- [ ] **Step 4: Run** el mismo comando → PASS; y `npx vitest run src/games/torre-a-dos src/games/lenadores` → PASS (compatibilidad).
- [ ] **Step 5: Wire en `tableroCooperativo.ts`**: pasar `contexto: () => ({ aspecto: geo.alto > 0 ? geo.ancho / geo.alto : 1.6 })` a la sesión; en el `ResizeObserver`, si la fase es `inicio` y el aspecto medido difiere del último usado (guardarlo), llamar `sesion.reiniciar()` para que el mundo use el aspecto real (así Torre y Leñadores, que ignoran el contexto, no se reinician en cada medida) (si hay una partida en curso, solo se pausa como hoy). Sin test unitario (DOM); se cubre en la Task 4.
- [ ] **Step 6: Commit** `feat(sesion): contexto de pantalla opcional para crear el motor`.

---

### Task 2: Figura animada (pose pura + dibujo)

**Files:**
- Create: `src/lib/figuraLapiz.ts`
- Test: `src/lib/figuraLapiz.test.ts`

**Interfaces:**
- Produces:
  - `interface EstadoFigura { enSuelo: boolean; vx: number; vy: number; mira: 1 | -1; aplastado: number /* 0..1 */; tGolpeMs: number /* ms desde el último golpe */ }`
  - `interface Punto { x: number; y: number }`
  - `interface Pose { cabeza: Punto; radioCabeza: number; cuello: Punto; cintura: Punto; rodillaI: Punto; pieI: Punto; rodillaD: Punto; pieD: Punto; codoI: Punto; manoI: Punto; codoD: Punto; manoD: Punto }` — unidades de «altura de figura = 1», origen entre los pies parados, y negativa hacia arriba.
  - `calcularPose(e: EstadoFigura, fase: number): Pose` (`fase` = ciclo de zancada en radianes, lo da quien dibuja).
  - `dibujarFigura(ctx: CanvasRenderingContext2D, pose: Pose, o: { x: number; y: number; escala: number; color: string; grosor?: number }): void` (`x, y` = pies en píxeles; `escala` = píxeles por unidad).

- [ ] **Step 1: Write the failing tests** (`figuraLapiz.test.ts`), con estado base `{enSuelo:true, vx:0, vy:0, mira:1, aplastado:0, tGolpeMs:9999}`: parado → ambos pies en `y = 0` y cabeza muy por encima (`cabeza.y < -0.7`); `aplastado: 1` baja la cabeza (`cabeza.y` mayor que con 0) y mantiene los pies en el suelo; en el aire (`enSuelo:false`) ambos pies quedan por encima del suelo (`y < 0`) y las rodillas más arriba que parado; subiendo (`vy < 0`) las manos por encima del cuello y cayendo (`vy > 0`) por debajo; con `tGolpeMs < 200` ambas manos quedan por encima de la cabeza; corriendo (`vx ≠ 0`, en suelo) con `fase = π/2` los pies tienen `x` distinto y con `fase = 0` quedan simétricos; `mira: -1` espeja en `x` la pose de `mira: 1` (`pieD.x` opuesto); `calcularPose` es determinista y no muta su entrada (`Object.freeze`); `dibujarFigura` con un `ctx` falso que registra `strokeStyle` usa exactamente el `color` recibido y termina con al menos un `stroke()`.
- [ ] **Step 2: Run** `npx vitest run src/lib/figuraLapiz.test.ts` → FAIL.
- [ ] **Step 3: Implement** `calcularPose` (reglas del spec: suelo/aire, zancada por `fase`, aplastado, mirada, brazos arriba al subir y al golpear) y `dibujarFigura` (cabeza circular + segmentos con `configurarTrazo` de `src/lib/dibujoLapiz.ts`, sin colores fijos).
- [ ] **Step 4: Run** el mismo comando → PASS.
- [ ] **Step 5: Commit** `feat(figura): figura de lápiz animada con pose pura`.

---

### Task 3: Motor de Globo con personajes

**Files:**
- Modify: `src/games/globo-al-aire/engine.ts` (se reescribe), `src/games/globo-al-aire/engine.test.ts` (se reescribe)

**Interfaces:**
- Consumes: `MotorSimultaneo`, `ContextoJuego` (Task 1), `EntradaZona`, `crearAzar`.
- Produces:
  - Constantes exportadas: `ALTURA_FIGURA = 0.3`, `RADIO_CUERPO = 0.10`, `RADIO_GLOBO = 0.065`, `SUELO_Y = 0.9`, `MARGEN = 0.08` (distancia mínima del monigote a su borde), `V_SALTO = 1.4`, `V_SALTO_EXTRA = 1.2`, `VX_MAX = 1.3`, `V_CARRERA = 0.9`, `G_PERSONAJE = 3.5`, `G_GLOBO = 0.6`, `IMPULSO_BOTE = 0.6` (el globo sube ≈ 0.3 con `G_GLOBO`; con 0.8 chocaría con el techo en cada bote), `ENFRIAMIENTO_BOTE_MS = 250` (valores iniciales a afinar jugando; los tests no deben depender del valor exacto salvo donde se indique).
  - `interface Personaje { x: number; y: number; vx: number; vy: number; enSuelo: boolean; saltoExtraUsado: boolean; objetivoX: number | null; mira: 1 | -1; aplastado: number; tGolpeMs: number; enfriamientoMs: number }` (es asignable a `EstadoFigura`).
  - `interface EstadoGlobo { ancho: number; globo: { x: number; y: number; vx: number; vy: number; aplastado: number }; jugadores: [Personaje, Personaje]; botes: number; tocoSuelo: boolean; tiempoMs: number; golpeFx: { x: number; y: number; edadMs: number } | null }`. Valores iniciales: `tGolpeMs = 1e9`, `enfriamientoMs = 0`, `aplastado = 0`, globo en `y = 0.25`, `x` y `vx` pequeños según la semilla (cae en ≈ 1.4 s y es alcanzable desde `A/4`)
  - `anchoDeMundo(aspecto: number | undefined): number` · `centroCuerpo(p: Personaje): { x: number; y: number }` (`x: p.x`, `y: p.y - ALTURA_FIGURA * 0.65`; `p.y` = pies; el círculo de golpe cubre del 32 % al 98 % de la altura, o sea cabeza y torso) · `motorGlobo: MotorSimultaneo<EstadoGlobo>`.
- Reglas: monigote 1 empieza en `x = A/4` y el 2 en `3A/4`, en el suelo, el globo arriba hacia el centro con `vx` pequeño según la semilla. **Orden dentro de `paso`:** (1) entradas, (2) mover monigotes (salto, carrera, aterrizaje), (3) mover globo, (4) paredes y techo, (5) golpe, (6) `tocoSuelo`; `enfriamientoMs` y `aplastado` decrecen con `max(0, …)`, `tGolpeMs` y `golpeFx.edadMs` crecen con `dt` y `golpeFx` pasa a `null` a los 500 ms. **Toque** (`tipo: 'abajo'`, zona N): `objetivoX` = `x` de la zona (0..1) mapeado a la mitad N del mundo y recortado a `[MARGEN, A/2 − MARGEN]` (mitad 1) o `[A/2 + MARGEN, A − MARGEN]` (mitad 2); en el suelo → salto (`vy = −V_SALTO`, `vx = clamp((objetivoX − x)/T_VUELO, ±VX_MAX)` con `T_VUELO = 2·V_SALTO/G_PERSONAJE` ≈ 0.8 s); en el aire y sin salto extra usado → salto extra (`vy = min(vy, −V_SALTO_EXTRA)`, de modo que un doble toque rápido nunca frena la subida; `vx = clamp((objetivoX − x)/T_RESTANTE, ±VX_MAX)` con `T_RESTANTE` = tiempo de vuelo que queda, mínimo 0.2 s; `saltoExtraUsado = true`); en el aire con el extra usado → solo cambia `objetivoX`. **Aterrizaje:** `y = SUELO_Y`, `vy = 0`, `aplastado` proporcional al impacto y decae con el tiempo, `saltoExtraUsado = false`; al aterrizar `vx = ±V_CARRERA` hacia el objetivo si queda más de `0.05`, si no `vx = 0`; corre hasta llegar y entonces `vx = 0` (un nuevo toque cambia el objetivo; la zancada de la figura depende de `vx ≠ 0`). Confinado a su mitad siempre. `mira` sigue el signo de `vx`. **Golpe:** hay golpe si la distancia del globo al `centroCuerpo` es `< RADIO_GLOBO + RADIO_CUERPO` ∧ `enfriamientoMs === 0` ∧ `globo.vy ≥ −0.1`; entonces `vy = −min(IMPULSO_BOTE + 0.3·max(0, −p.vy), 0.75)`, `vx` según en qué lado del cuerpo golpea más una ayuda suave hacia el centro de la mitad del compañero, `botes += 1`, `tGolpeMs = 0`, `enfriamientoMs = ENFRIAMIENTO_BOTE_MS`, globo `aplastado` y `golpeFx` en el punto de impacto; en un mismo paso solo un golpe (decisión: se evalúa primero el monigote 1; sesgo menor, aceptable en el piloto). Sin barrido del segmento: con pasos fijos de 16,7 ms la velocidad relativa máxima (≈ 2,5 u/s) recorre ≈ 0.04 por paso, mucho menos que el diámetro de contacto 0.3. El globo rebota en paredes y techo; `tocoSuelo` cuando su borde inferior llega a `SUELO_Y`. `terminado = tocoSuelo`; `puntaje = botes`.

- [ ] **Step 1: Write the failing tests** (`engine.test.ts`, mismo estilo que el actual: helpers para crear estados con el globo/monigotes en posiciones concretas y avanzar pasos de 16 ms): `anchoDeMundo` recorta a [1, 2], devuelve 1.6 sin dato y con `NaN`/`Infinity`/0/negativo no devuelve `NaN`; `crear(1, {aspecto: 1.5})` tiene `ancho 1.5`, monigotes en suelo dentro de su mitad, `botes 0`, y `crear(1)` usa 1.6; un toque de la zona 1 pone al monigote 1 en el aire con `vx` hacia el `x` tocado y no mueve al monigote 2; mismo toque desde el suelo sube (`vy < 0`) y aterriza entre los pasos 45 y 55 (≈ 0.8 s); el monigote 1 nunca sale de `[MARGEN, A/2 − MARGEN]` aunque el toque sea `x = 0` o `1`, ni el 2 de su mitad (probar todo el vuelo); un segundo toque en el aire da un salto extra (`vy` vuelve a ser negativa) y un tercero no (`vy` no cambia, solo `objetivoX`); tras aterrizar lejos del objetivo corre hasta él y se detiene (`vx` pasa a 0); aplastado `> 0` al aterrizar y decae a 0 en menos de 0.5 s; golpe: globo cayendo sobre el cuerpo → `botes 1`, `vy < 0`, `tGolpeMs 0`; globo lejos → sin golpe; **sin salto no hay golpe a un globo alto**; dentro del enfriamiento un segundo contacto no cuenta; globo subiendo (`vy < −0.1`) no se golpea de nuevo; golpe por el lado izquierdo del cuerpo manda el globo a la izquierda y por el derecho a la derecha, y la ayuda lo inclina hacia el compañero; ambos monigotes solapando el globo en el mismo paso → `botes` sube 1 (no 2) y gana la zona 1; **un bote desde el monigote parado no lleva al globo al techo** (el mínimo de `globo.y` tras el bote es `> RADIO_GLOBO`); **la cabeza de `calcularPose` parada, escalada por `ALTURA_FIGURA`, cae dentro del círculo de golpe**; un toque extra inmediato (mientras sube) no reduce la velocidad de subida; el enfriamiento se prueba con un estado armado a mano (`enfriamientoMs > 0`, `vy ≥ 0`); el `tGolpeMs` inicial no activa la pose de golpe; el globo rebota en paredes y techo (`x` en `[RADIO_GLOBO, A − RADIO_GLOBO]`, `y ≥ RADIO_GLOBO`); sin entradas el globo cae y `terminado` es `true` con `puntaje 0`; determinismo (misma semilla y entradas → mismo estado) y `paso` no muta el estado de entrada (`Object.freeze` profundo, incluida la tupla `jugadores`); entradas `mueve`/`arriba` se ignoran.
- [ ] **Step 2: Run** `npx vitest run src/games/globo-al-aire/engine.test.ts` → FAIL.
- [ ] **Step 3: Implement** las constantes, tipos y `motorGlobo` según «Reglas»; el RNG de `crearAzar` solo decide `x` y `vx` iniciales del globo.
- [ ] **Step 4: Run** el mismo comando → PASS, y `npx vitest run src/lib/sesionSimultanea.test.ts` → PASS.
- [ ] **Step 5: Commit** `feat(globo-al-aire): motor con monigotes que saltan y golpean`.

---

### Task 4: Dibujo, tablero, e2e y verificación visual

**Files:**
- Modify: `src/games/globo-al-aire/dibujo.ts` (se reescribe), `src/games/globo-al-aire/Board.astro` (llamada con `huella` y etiquetas aria: «toca para que tu monigote salte ahí»), `src/lib/tableroCooperativo.ts` (campo opcional `huella`), `src/content/juegos/globo-al-aire.md`, `e2e/juegos/adaptadores.ts`
- Test: `src/lib/tableroCooperativo.test.ts` (sin cambios si no hay lógica pura nueva)

**Interfaces:**
- Consumes: `EstadoGlobo`, constantes y `centroCuerpo` (Task 3); `calcularPose`, `dibujarFigura` (Task 2).
- Produces: `ConfigTableroCooperativo<E>.huella?: (e: E) => string` (si existe, se escribe en `tablero.dataset.huella` en cada pintado; solo para pruebas e2e).

- [ ] **Step 1: Implement `dibujarGlobo`**: escala `s = min(g.ancho / e.ancho, g.alto / 1)` y desplazamiento centrado `(g.ancho − e.ancho·s)/2`, `(g.alto − s)/2` (mundo con letterbox: girar la pantalla nunca deforma a los monigotes); línea central y suelo en `SUELO_Y`; cada monigote con `dibujarFigura(calcularPose(personaje, fase), …)` con `escala = ALTURA_FIGURA · s` y `fase` derivada de `x` (zancada proporcional al camino recorrido); globo como hoy, ahora con aplastado y brillo; «+1» que sube y se desvanece con `golpeFx.edadMs` (≈ 500 ms) y chispas breves; mareo no. Colores solo de `Colores`.
- [ ] **Step 2: Wire**: `huella: e => `${e.jugadores.map(j => `${j.x.toFixed(2)},${j.y.toFixed(2)}`).join('|')}`` en la llamada de `Board.astro`, y soporte en `montarTableroCooperativo` (`tablero.dataset.huella`).
- [ ] **Step 3: Actualizar reglas** en `globo-al-aire.md` (lenguaje para 5 años): «Toca tu mitad: ¡tu monigote salta hacia ahí!», «Golpea el globo con el cuerpo para que suba», «Cada golpe lo manda hacia tu amigo», «Si toca el suelo se acaba».
- [ ] **Step 4: e2e**: el adaptador `'globo-al-aire'` hace clic en `#zona-1` y `#zona-2` con `position` al 15 % del ancho de cada zona (el centro coincide con la posición inicial y el salto no cambiaría `x`), espera con `expect.poll` a que `data-huella` difiera de la inicial, y su `huella` pasa a ser ``${fase}|${puntaje}|${data-huella}`` (comprueba que la fase cambia y que los monigotes se mueven, no solo la fase).
- [ ] **Step 5: Run** `npm run check` (0 errores), `npm test` (solo pueden fallar `bot.test.ts` intermitentes; confirmar que pasan con `npx vitest run src/games/*/bot.test.ts --no-file-parallelism`), `npm run build` y `E2E_SUITES=juegos,portada E2E_SLUGS=globo-al-aire npx playwright test e2e/juegos.spec.ts e2e/portada.spec.ts` → todo PASS.
- [ ] **Step 6: Verificación visual** con Playwright + multitoque CDP (`Input.dispatchTouchEvent`; recordar que `touchEnd` libera los puntos que se listan): capturas en 960×600 claro y 600×960 oscuro con los dos monigotes en el aire, otra con el globo golpeado (aplastado y «+1»), y otra tras rotar a mitad de partida (Review Focus 1: monigotes sin deformar; con aspecto > 2 el toque se mapea por mitad de pantalla y el mundo dibujado queda más estrecho: desajuste conocido, anclar el mundo abajo con `offsetY = g.alto − s`). Revisar las imágenes y corregir lo que se vea mal.
- [ ] **Step 7: Commit** `feat(globo-al-aire): monigotes animados que saltan y golpean el globo`.

---

### Task 5: Verificación final y PR

- [ ] **Step 1: Run** `npm run test:all` (los `bot.test.ts` de 30 ms pueden fallar al azar: repetirlos con `--no-file-parallelism`), `npm run check`, `npm run build` y `npm run test:e2e` completo → verde.
- [ ] **Step 2: Prueba en tableta real** (no automatizable; si no se puede, declararlo en el PR): dos dedos a la vez, vertical y horizontal, que los monigotes se sientan como en Keep It Up. Anotar el resultado y los ajustes de constantes que pida.
- [ ] **Step 3: Abrir el PR** (descripción terminada con `🤖 Generated with [Claude Code](https://claude.com/claude-code)`); si falla un `bot.test.ts` en CI, `gh run rerun <run> --failed`; no fusionar sin que Carlos lo pida.
