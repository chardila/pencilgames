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
- Produces (Leñadores): `EstadoLenadores.golpeMs: [number, number]` (ms desde el último golpe efectivo de cada leñador; inicia `[1e9, 1e9]`; en el paso del golpe primero se suma `dt` y luego se pone a 0, así que vale exactamente 0), `EstadoLenadores.trozoFx: [Fx | null, Fx | null]` con `Fx = { rama: Rama; edadMs: number }` (el último trozo que cortó cada leñador, índice = zona-1, `rama` = la del `segmentos[0]` previo a ese corte; `edadMs` crece cada paso; pasa a `null` al llegar a `MS_TROZO = 600`, exportada). Sin `celebra` (el overlay de fin tapa el lienzo): no se anima la celebración.
- **Torre — decisiones de la revisión opus**: (a) la amortiguación del balanceo solo actúa mientras `sujeta && caja === null` (no mientras cae una caja): retocar el dedo durante la caída ya no deja la caja siguiente quieta; (b) al soltar: `sujeta = false` y `balanceo = 1`, **salvo** que en ese mismo paso llegue un `abajo` de la zona 1 (el agarre nuevo sobrevive a la suelta en cualquier orden de entradas).

- [ ] **Step 1: Tests (RED)**
  - Torre `soltar la caja suelta el agarre`: `abajo1(0.8)`, luego `suelta` → `sujeta === false`, `balanceo === 1`, `caja !== null`, `msDesdeSuelta === 0` (o ≤ DT).
  - Torre `con el dedo aún apoyado, la grúa no se mueve y la caja nueva se balancea`: empezar con `abajo1(0.5)` explícito (sujeta=true), luego `suelta`; comprobar `sujeta === false`; tras aterrizar, `mueve1(0.1)` → `gruaX` igual al de antes y `balanceo ≥ 0.99`.
  - Torre `abajo de la zona 1 y suelta en el mismo paso`: `[abajo1(0.5), suelta]` y `[suelta, abajo1(0.5)]` dejan ambas `sujeta === true` (el agarre nuevo sobrevive) y la caja suelta existe.
  - Torre `la amortiguación no actúa mientras cae una caja`: con `abajo1(0.5)` mantenido (llegan `mueve`) tras soltar, durante la caída `balanceo` queda en 1; al aterrizar y mantener el dedo vuelve a bajar.
  - Torre `tocar y soltar sin guiar derrumba la torre` (estrategia `retoca`): para las semillas 1..5: `crear(semilla)`, repetir: `abajo1(0.5)` + `arriba1` una sola vez justo cuando cae la caja y, en el paso en que aterriza (`caja === null`), `abajo1(0.5)` y `suelta` en el paso siguiente; exigir `derrumbada` antes de 15 cajas en todas las semillas. Control: la misma estrategia con `balanceo` forzado a 0 en cada suelta (como el motor sin arreglo) apila ≥ 15 (demuestra que el test detecta la regresión).
  - Torre `soltar sin haber agarrado nunca`: `paso(crear(1), DT, [suelta])` → `caja` creada, sin `NaN` en `caja.x`.
  - Torre `msDesdeSuelta` crece 16 por paso tras soltar y no cambia con la torre derrumbada.
  - Leñadores `un golpe pone golpeMs[i] en 0 y crea trozoFx[i]`: `paso(crear(1), DT, [abajo zona 1])` → `golpeMs[0] === 0`, `golpeMs[1] > 1e8`, `trozoFx[0]` con `edadMs: 0` y `rama` igual al `segmentos[0]` del estado de entrada, `trozoFx[1] === null`.
  - Leñadores `dos golpes en el mismo paso` conservan los dos `trozoFx`.
  - Leñadores `un golpe bloqueado` (el que provoca el tropiezo, uno durante `aturdidoMs > 0` y uno en enfriamiento) no reinicia `golpeMs` ni crea trozo.
  - Leñadores `trozoFx` pasa a `null` tras `MS_TROZO`; `golpeMs` crece cada paso.
  - Los tests existentes de ambos motores siguen pasando (actualizar los `toEqual` de estado si comparan el objeto entero).
- [ ] **Step 2: Verificar RED**: `npx vitest run src/games/torre-a-dos src/games/lenadores`. Expected: fallan los tests nuevos.
- [ ] **Step 3: Implementar** (Torre) en el bucle de entradas: al crear la caja con la zona 2 marcar `soltada = true`; un `abajo` de la zona 1 marca `reagarre = true`; al final del bucle, si `soltada && !reagarre` entonces `sujeta = false`; amortiguar solo si `sujeta && e.caja === null`; si `soltada`, `balanceo = 1`; `msDesdeSuelta` = 0 en la suelta, si no `e.msDesdeSuelta + dtMs` (no avanza al derrumbarse: devolver tal cual en la rama `derrumbada`). (Leñadores) añadir `golpeMs` y `trozoFx` según Interfaces, actualizando en el golpe efectivo (`segmentos[0]` previo al corte) y avanzando en cada paso; `crear` los inicializa.
- [ ] **Step 4: Verificar GREEN**: mismo comando + `npx astro check`. Expected: todo pasa, 0 errores.
- [ ] **Step 5: Mutación**: quitar `sujeta = false` en la suelta → el test del dedo apoyado debe fallar; quitar la condición `e.caja === null` de la amortiguación → el test `retoca` debe fallar. Restaurar.
- [ ] **Step 6: Commit** `fix(torre-a-dos): soltar una caja suelta el agarre; feat: tiempos de animación en Torre y Leñadores`.

### Task 2: Poses de acción en la figura

**Files:**
- Modify: `src/lib/figuraLapiz.ts`
- Test: `src/lib/figuraLapiz.test.ts`

**Interfaces:**
- Consumes: `EstadoFigura`, `Pose`, `calcularPose(e, fase)`, `dibujarFigura(ctx, pose, o)` (sin cambios de firma obligatorios).
- Produces: `export type Accion = { tipo: 'hachazo'; progreso: number } | { tipo: 'tropieza'; progreso: number } | { tipo: 'tira'; esfuerzo: number }` (`progreso` y `esfuerzo` en 0..1, se recortan); `calcularPose(e: EstadoFigura, fase: number, accion?: Accion): Pose`; `Pose.hacha?: { mango: Punto; filo: Punto }` presente solo con `hachazo` (el `mango` es la `manoD` de la pose, `tGolpeMs` de los llamadores será `1e9` para no activar la pose de golpe de Globo; `filo` es el otro extremo, ya multiplicado por `mira`). `dibujarFigura` dibuja `pose.hacha` si existe (trazo mango + filo).

- [ ] **Step 1: Tests (RED)** en `figuraLapiz.test.ts`:
  - `hachazo`: con `progreso: 0` la `manoD.y` está sobre la cabeza (hacha levantada); con `progreso: 0.5` (impacto) la mano está por debajo del cuello y el `filo.y` por debajo del mango y por delante del cuerpo (hacha abajo); con `progreso: 1` vuelve a media altura (recuperación, sin salto brusco al reiniciar); en todo `progreso` de 0 a 1 en pasos de 0.1, `pose.hacha.mango` ≈ `manoD` (≤ 1e-9) y ningún valor es `NaN`.
  - `hachazo` con `mira: -1` refleja x del filo respecto de `mira: 1`.
  - `tropieza`: con `progreso: 0.3` el cuello se desplaza en x respecto de la cintura en sentido contrario a `mira` (`cuello.x * mira < cintura.x * mira`), las manos por encima del cuello, y ningún punto de la pose con `y > 0` (nada bajo el suelo).
  - `tira`: con `esfuerzo: 1` ambas manos por encima de la cabeza y el cuerpo inclinado hacia atrás más que con `esfuerzo: 0`; sin `NaN`.
  - Sin `accion`, las poses son idénticas a las de hoy (los 9 tests actuales siguen verdes).
  - `dibujarFigura` con `hacha` hace al menos un `stroke` más que sin ella (ampliar el ctx falso con los métodos que use).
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

- [ ] **Step 1: Leñadores**: reemplazar `monigote()` por `calcularPose(estado, fase, accion)` + `dibujarFigura`. Acción: `hachazo` con `progreso = golpeMs/ENFRIAMIENTO_MS` mientras `golpeMs < ENFRIAMIENTO_MS` (la animación dura lo que el enfriamiento: sin tirones al martillar); `tropieza` con `progreso = 1 - aturdidoMs/ATURDIMIENTO_MS` mientras `aturdidoMs > 0` (se mantienen las estrellitas 💫) y tiene prioridad sobre `hachazo`; si no, parado mirando al tronco. Pasar siempre `tGolpeMs: 1e9`, `enSuelo: true`, `vx: 0`. `mira` = 1 para el leñador izquierdo, -1 para el derecho. Dibujar cada `trozoFx[i]` como un rectángulo del grosor del tronco que sale por el lado del leñador `i` (la zona 1 a la izquierda) cayendo y girando durante `MS_TROZO`, partiendo del segmento de abajo del tronco (posición y giro función de `edadMs`).
- [ ] **Step 2: Torre**: figura 1 con `tira` con `esfuerzo = sujeta ? 1 - balanceo : 0` (suavizado gratis por el motor), mirando al centro; figura 2 salta durante 500 ms tras soltar: con `t = msDesdeSuelta/500 < 1` pasa `enSuelo:false`, `vy` negativo si `t < 0.5` y positivo si no, y se eleva `4·H·t·(1−t)` con `H = 0.5·alto de figura`; antes y después, parada. Misma posición base que hoy.
- [ ] **Step 3: Reglas** de `torre-a-dos.md`: paso 2: «**El de la izquierda** mantiene el dedo para agarrarla y la lleva justo encima de la torre. Cuando cae una caja, **levanta el dedo y vuelve a agarrar** la siguiente.»
- [ ] **Step 4: Verificar**: `npx astro check`, `npm run build`, `npx vitest run src`, `E2E_SLUGS=torre-a-dos,lenadores,globo-al-aire npm run test:e2e`. Expected: todo pasa. El e2e solo comprueba que el juego sigue respondiendo; el arreglo de la caja lo cubren los tests del motor.
- [ ] **Step 5: Verificación visual** con Playwright a 960×600 y 600×960 (tema claro y oscuro): Leñadores (hachazo, trozo volando, tropiezo, celebración al terminar) y Torre (esfuerzo, salto al soltar, caja siguiente balanceándose con el dedo apoyado); 0 errores de consola; las figuras no tapan el tronco/torre ni salen del lienzo. Detener solo el servidor que se arrancó, por patrón entre corchetes. Comprobar además: el alcance del hacha llega al tronco (acercar las figuras si no), el trozo no pasa sobre su propio leñador, y el sol no tapa al leñador derecho en vertical. Guardar capturas en el directorio de scratch.
- [ ] **Step 5b**: borrar `monigote()` y `OpcionesMonigote` de `src/lib/dibujoLapiz.ts` si ya no tienen usos (`grep -rn "monigote(" src`); si algún test los usa, ajustarlo.
- [ ] **Step 6: Commit** `feat(torre-a-dos, lenadores): monigotes animados`.
