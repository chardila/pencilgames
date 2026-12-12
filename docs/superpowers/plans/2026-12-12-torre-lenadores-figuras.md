# Torre a dos y Leñadores con monigotes animados — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que en Torre a dos y Leñadores los monigotes sean los protagonistas animados (hachazo, tropiezo, esfuerzo, salto) y que en Torre no se pueda jugar soltando cajas sin volver a guiarlas.

**Architecture:** Los motores puros ganan campos de tiempo para animar (`msDesdeSuelta`; `golpeMs`, `trozoFx`) y el arreglo de Torre; `figuraLapiz.ts` añade poses de acción puras; los dos `dibujo.ts` pasan de `monigote()` estático a `calcularPose`/`dibujarFigura`.

**Tech Stack:** Astro 7, TypeScript, vitest (`npm test`), Playwright (`npm run test:e2e`, selector `E2E_SLUGS`), canvas 2D, `npm`.

**Spec:** `docs/superpowers/specs/2026-12-12-torre-lenadores-figuras-design.md`.

## Global Constraints

- Motores puros y deterministas (`paso` no muta la entrada). `sesionSimultanea.ts`, `tableroCooperativo.ts`, Globo al aire y `gameSession`/worker **no se tocan**. Los campos nuevos del estado son aditivos.
- Colores del canvas solo desde `Colores` (variables del tema); nunca hex fijos (tests `sinColoresFijos`, `contraste`, `paleta`). Vitest en entorno `node` (objetos falsos para ctx).
- Textos y commits en español, commits convencionales terminados con la línea de atribución del sistema. Rama `feat/torre-lenadores-figuras` (ya creada). El PR exige `e2e / e2e` y `test / test-and-check` (`bot.test.ts` de 30 ms es intermitente: relanzar el job).

## Review Focus

1. Torre: el dedo del niño 1 sigue apoyado tras soltar una caja (llegan `mueve`): la grúa no se mueve y la caja siguiente se balancea con amplitud completa (Task 1).
2. Torre: soltar justo en el mismo paso que se agarra, o soltar sin haber agarrado nunca: sin estados raros ni `NaN` (Task 1).
3. Leñadores: golpe en el último paso, golpes bloqueados por tropiezo o enfriamiento no reinician la animación ni crean trozos (Task 1).
4. Poses: ninguna pose produce `NaN`, el hacha siempre sale de una mano, y `tropieza` no hunde los pies bajo el suelo (Task 2).
5. Pantalla muy estrecha o muy alta: las figuras no se salen del lienzo ni tapan el tronco/torre (Task 3, verificación visual a 960×600 y 600×960).

---

### Task 1: Motores — arreglo de la caja y tiempos de animación

**Files:**
- Modify: `src/games/torre-a-dos/engine.ts`, `src/games/lenadores/engine.ts`
- Test: `src/games/torre-a-dos/engine.test.ts`, `src/games/lenadores/engine.test.ts`

**Interfaces:**
- Produces (Torre): `EstadoTorre.msDesdeSuelta: number` (ms desde la última suelta; inicia en `1e9`; no avanza al derrumbarse). Al soltar una caja: `sujeta = false` y `balanceo = 1` en ese mismo paso.
- Produces (Leñadores): `EstadoLenadores.golpeMs: [number, number]` (ms desde el último golpe efectivo de cada leñador; inicia `[1e9, 1e9]`, crece cada paso hasta que acaba el tiempo), `EstadoLenadores.trozoFx: { rama: Rama; lado: 1 | 2; edadMs: number } | null` (el último trozo cortado y quién lo cortó; `edadMs` crece cada paso; pasa a `null` al llegar a `MS_TROZO = 600`, exportada).

- [ ] **Step 1: Tests (RED)**
  - Torre `soltar la caja suelta el agarre`: `abajo1(0.8)`, luego `suelta` → `sujeta === false`, `balanceo === 1`, `caja !== null`, `msDesdeSuelta === 0` (o ≤ DT).
  - Torre `con el dedo aún apoyado, la grúa no se mueve y la caja nueva se balancea`: tras soltar y aterrizar (`soltarYAterrizar`), enviar `mueve1(0.1)` → `gruaX` igual a antes; `balanceo` ≥ 0.99; la posición colgada difiere de `gruaX` cuando `sin(fase) ≠ 0`.
  - Torre `no se puede apilar soltando en el mismo sitio sin volver a agarrar`: agarrar en x=0.5 con la torre vacía y balanceo amortiguado, soltar 6 veces seguidas (con `mueve` del dedo apoyado entre ellas) → al menos una de las cajas queda con desvío > 0 respecto de la anterior o la torre cae (con `balanceo` real, usar `crear(1)`; 20 pasos entre sueltas).
  - Torre `soltar sin haber agarrado nunca`: `paso(crear(1), DT, [suelta])` → `caja` creada, sin `NaN` en `caja.x`.
  - Torre `msDesdeSuelta` crece 16 por paso tras soltar y no cambia con la torre derrumbada.
  - Leñadores `un golpe pone golpeMs[i] en 0 y crea trozoFx`: `paso(crear(1), DT, [abajo zona 1])` → `golpeMs[0] === 0`, `golpeMs[1] > 1e8`, `trozoFx` con `lado: 1`, `edadMs: 0`, `rama` igual al `segmentos[0]` previo.
  - Leñadores `un golpe bloqueado (tropiezo o enfriamiento) no reinicia golpeMs ni crea trozo`.
  - Leñadores `trozoFx` pasa a `null` tras `MS_TROZO`; `golpeMs` crece cada paso.
  - Los tests existentes de ambos motores siguen pasando (actualizar los `toEqual` de estado si comparan el objeto entero).
- [ ] **Step 2: Verificar RED**: `npx vitest run src/games/torre-a-dos src/games/lenadores`. Expected: fallan los tests nuevos.
- [ ] **Step 3: Implementar** (Torre) en el bucle de entradas: al crear la caja con la zona 2, además `sujeta = false` y marcar `soltada = true`; tras calcular `balanceo` del paso, si `soltada` entonces `balanceo = 1`; `msDesdeSuelta` = 0 en la suelta, si no `e.msDesdeSuelta + dtMs` (no avanza al derrumbarse: devolver tal cual en la rama `derrumbada`). (Leñadores) añadir `golpeMs` y `trozoFx` según Interfaces, actualizando en el golpe efectivo (`segmentos[0]` previo al corte) y avanzando en cada paso; `crear` los inicializa.
- [ ] **Step 4: Verificar GREEN**: mismo comando + `npx astro check`. Expected: todo pasa, 0 errores.
- [ ] **Step 5: Mutación**: quitar `sujeta = false` en la suelta → el test del dedo apoyado debe fallar. Restaurar.
- [ ] **Step 6: Commit** `fix(torre-a-dos): soltar una caja suelta el agarre; feat: tiempos de animación en Torre y Leñadores`.

### Task 2: Poses de acción en la figura

**Files:**
- Modify: `src/lib/figuraLapiz.ts`
- Test: `src/lib/figuraLapiz.test.ts`

**Interfaces:**
- Consumes: `EstadoFigura`, `Pose`, `calcularPose(e, fase)`, `dibujarFigura(ctx, pose, o)` (sin cambios de firma obligatorios).
- Produces: `export type Accion = { tipo: 'hachazo'; progreso: number } | { tipo: 'tropieza'; progreso: number } | { tipo: 'tira'; esfuerzo: number } | { tipo: 'celebra' }` (`progreso` y `esfuerzo` en 0..1, se recortan); `calcularPose(e: EstadoFigura, fase: number, accion?: Accion): Pose`; `Pose.hacha?: { mango: Punto; filo: Punto }` presente solo con `hachazo` (el `mango` es la `manoD` de la pose; `filo` es el otro extremo, ya multiplicado por `mira`). `dibujarFigura` dibuja `pose.hacha` si existe (trazo mango + filo).

- [ ] **Step 1: Tests (RED)** en `figuraLapiz.test.ts`:
  - `hachazo`: con `progreso: 0` la `manoD.y` está sobre la cabeza (hacha levantada); con `progreso: 1` la mano está por debajo del cuello y el `filo.y` por debajo del mango (hacha abajo); en todo `progreso` de 0 a 1 en pasos de 0.1, `pose.hacha.mango` ≈ `manoD` (≤ 1e-9) y ningún valor es `NaN`.
  - `hachazo` con `mira: -1` refleja x del filo respecto de `mira: 1`.
  - `tropieza`: con `progreso: 0.3` el cuello se desplaza en x respecto de la cintura en sentido contrario a `mira` (`cuello.x * mira < cintura.x * mira`), las manos por encima del cuello, y los pies nunca por debajo de 0 (`pie.y <= 0`).
  - `tira`: con `esfuerzo: 1` ambas manos por encima de la cabeza y el cuerpo inclinado hacia atrás más que con `esfuerzo: 0`; sin `NaN`.
  - `celebra`: manos por encima del cuello y la `manoI.y` cambia al variar `fase` (π/2 frente a 0).
  - Sin `accion`, las poses son idénticas a las de hoy (los 9 tests actuales siguen verdes).
  - `dibujarFigura` con `hacha` hace una llamada más de `stroke` que sin ella (ctx falso, como los tests existentes).
- [ ] **Step 2: RED**: `npx vitest run src/lib/figuraLapiz.test.ts`. Expected: fallan los nuevos.
- [ ] **Step 3: Implementar** `Accion` y el parámetro `accion` en `calcularPose` (la acción sobreescribe brazos y, en `tropieza`/`tira`, inclina cuello/cabeza en x; `hachazo` interpola mano derecha y filo por un arco: arriba-atrás → adelante-abajo, y la mano izquierda acompaña a la derecha); `dibujarFigura` dibuja el hacha. Una línea de enfoque; la geometría exacta es del implementador mientras cumpla los tests.
- [ ] **Step 4: GREEN**: mismo comando + `npx astro check`.
- [ ] **Step 5: Commit** `feat(figura): poses de hachazo, tropiezo, esfuerzo y celebración`.

### Task 3: Dibujo de los dos juegos, reglas y e2e

**Files:**
- Modify: `src/games/torre-a-dos/dibujo.ts`, `src/games/lenadores/dibujo.ts`, `src/content/juegos/torre-a-dos.md`, `e2e/juegos/adaptadores.ts` (solo si hace falta)

**Interfaces:**
- Consumes: Task 1 (`msDesdeSuelta`, `golpeMs`, `trozoFx`, `MS_TROZO`, `aturdidoMs`, `tiempoRestanteMs`, `sujeta`, `caja`), Task 2 (`calcularPose`, `Accion`, `dibujarFigura`).
- Produces: nada que consuma otra tarea.

- [ ] **Step 1: Leñadores**: reemplazar `monigote()` por `calcularPose(estado, fase, accion)` + `dibujarFigura`. Acción: `hachazo` con `progreso = golpeMs/250` mientras `golpeMs < 250`; `tropieza` con `progreso = 1 - aturdidoMs/ATURDIMIENTO_MS` mientras `aturdidoMs > 0` (se mantienen las estrellitas 💫); `celebra` cuando `tiempoRestanteMs <= 0`; si no, parado mirando al tronco. `mira` = 1 para el leñador izquierdo, -1 para el derecho. Dibujar `trozoFx` como un rectángulo del grosor del tronco que sale hacia el lado de quien cortó (`lado`) cayendo y girando durante `MS_TROZO` (posición y giro función de `edadMs`).
- [ ] **Step 2: Torre**: figura 1 con `tira` con `esfuerzo` suavizado (1 si `sujeta`, 0 si no; sin animación intermedia: basta el estado), mirando al centro; figura 2 salta durante 500 ms tras soltar: con `t = msDesdeSuelta/500 < 1` pasa `enSuelo:false`, `vy` negativo si `t < 0.5` y positivo si no, y se eleva `4·H·t·(1−t)` con `H = 0.5·alto de figura`; antes y después, parada. Misma posición base que hoy.
- [ ] **Step 3: Reglas** de `torre-a-dos.md`: paso 2: «**El de la izquierda** mantiene el dedo para agarrarla y la lleva justo encima de la torre. Cuando cae una caja, **levanta el dedo y vuelve a agarrar** la siguiente.»
- [ ] **Step 4: Verificar**: `npx astro check`, `npm run build`, `npx vitest run src`, `E2E_SLUGS=torre-a-dos,lenadores,globo-al-aire npm run test:e2e`. Expected: todo pasa. Si el adaptador e2e de Torre ya no basta, ajustarlo (agarrar, soltar con la zona 2, esperar el cambio de huella).
- [ ] **Step 5: Verificación visual** con Playwright a 960×600 y 600×960 (tema claro y oscuro): Leñadores (hachazo, trozo volando, tropiezo, celebración al terminar) y Torre (esfuerzo, salto al soltar, caja siguiente balanceándose con el dedo apoyado); 0 errores de consola; las figuras no tapan el tronco/torre ni salen del lienzo. Detener solo el servidor que se arrancó, por patrón entre corchetes. Guardar capturas en el directorio de scratch.
- [ ] **Step 6: Commit** `feat(torre-a-dos, lenadores): monigotes animados`.
