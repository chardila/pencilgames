# Globo al aire: salto solo y monigote que sigue al globo — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que un niño de 5-6 años pueda jugar Globo al aire solo tocando para saltar: el monigote se mueve solo hacia el globo y hay que saltar para golpearlo.

**Architecture:** Solo cambia el motor puro `src/games/globo-al-aire/engine.ts` (la entrada ignora la x; el movimiento horizontal pasa a ser seguimiento automático del globo; el golpe exige estar en el aire) y los textos/e2e que describían el control anterior. La figura, el dibujo, la sesión y los otros juegos no se tocan.

**Tech Stack:** Astro 7, TypeScript, vitest (`npm test`), Playwright (`npm run test:e2e`), `npm`.

**Spec:** `docs/superpowers/specs/2026-12-12-globo-salto-solo-design.md` (adenda de `2026-12-12-globo-al-aire-figuras-design.md`).

## Global Constraints

- Motor puro y determinista (`paso` no muta el estado de entrada); `sesionSimultanea.ts`, `tableroCooperativo.ts`, `figuraLapiz.ts`, `dibujo.ts`, Torre a dos y Leñadores **no cambian**.
- Cada monigote queda confinado a su mitad (`MARGEN` desde el borde y desde la línea central). Un salto extra en el aire como máximo, no antes de 150 ms de vuelo. Un bote = un punto; el globo en el suelo termina la partida.
- Colores solo desde variables CSS (no se añaden). Textos y commits en español, commits convencionales terminados con la línea de atribución del sistema. Rama `feat/globo-salto-solo` (ya creada desde `main`). El PR exige `e2e / e2e` y `test / test-and-check`; `bot.test.ts` de 30 ms es intermitente (se relanza el job).

## Review Focus

1. Globo exactamente en la línea central (`x = ancho/2`) o en una pared: nunca dos monigotes persiguiéndolo a la vez ni oscilación; cada uno sigue dentro de su mitad (Task 1).
2. Ráfagas de toques y doble toque rápido: ni teletransporte ni salto extra gastado sin efecto (Task 1).
3. El globo cae sobre un monigote parado: no rebota y la partida termina (si rebotara, el juego correría sin tocar) (Task 1).
4. Un bote con salto, golpeado a cualquier altura alcanzable, sube hasta `Y_CIMA` y nunca se pega al techo; el globo es alcanzable con salto + extra (alcance medido: salto simple hasta y≈0.225, con extra a 150 ms hasta y≈0.128) (Task 1).
6. Globo a un lado de la línea central pero muy cerca (< `MARGEN + RADIO_CUERPO`): el monigote de la otra mitad se queda en el borde junto a la línea, no huye al centro (Task 1).
5. Aspecto mínimo/máximo (`ancho` 1 y 2): el monigote alcanza al globo en su mitad sin `NaN` (Task 1).

---

### Task 1: Motor — tocar = saltar, seguimiento automático, golpe solo en el aire

**Files:**
- Modify: `src/games/globo-al-aire/engine.ts`
- Test: `src/games/globo-al-aire/engine.test.ts`

**Interfaces:**
- Consumes: `MotorSimultaneo<EstadoGlobo>`, `EntradaZona` (sin cambios).
- Produces: `Personaje` **sin** `objetivoX` (resto igual: `x, y, vx, vy, enSuelo, saltoExtraUsado, mira, aplastado, tGolpeMs, enfriamientoMs`; `vx` = velocidad horizontal real del paso, para `mira` y la zancada). Constantes exportadas: se **elimina** `VX_MAX`, `V_CARRERA`; se **añade** `V_SEGUIR = 1.0` (m/s del mundo); valores nuevos `RADIO_GLOBO = 0.08`, `RADIO_CUERPO = 0.12`, `G_GLOBO = 0.45`; se **eliminan** `IMPULSO_BOTE` e `IMPULSO_MAX` y se añade `Y_CIMA = 0.2` (altura a la que sube el globo tras un bote). `dibujo.ts` y `figuraLapiz.ts` solo usan `RADIO_GLOBO`, `ALTURA_FIGURA`, `SUELO_Y`: siguen válidos.

- [ ] **Step 1: Reescribir tests (RED)** en `engine.test.ts`. Quitar los tests del control por apuntado (`un toque de la zona 1 lanza…hacia el x tocado`, `cada monigote queda en su mitad aunque se toque en x = 0 o 1`, `en el aire hay un salto extra…tercer toque solo cambia el objetivo`, `un tercer toque al lado contrario no teletransporta`, `el punto tocado coincide con el dibujado`, `tras aterrizar lejos del objetivo corre…`) y los imports `MARGEN` solo si quedan sin uso. Añadir un `describe('seguimiento y salto')` con estos tests (helpers `armar`, `avanzar`, `toque` existentes):
  - `el toque salta y su x no importa`: `avanzar(nuevo(), 5, [toque(1, 0)])` y `avanzar(nuevo(), 5, [toque(1, 1)])` dan `jugadores` iguales (`toEqual`); `jugadores[0].enSuelo === false`, `vy < 0`; el monigote 2 sigue `enSuelo`.
  - `un doble toque rápido no gasta el salto extra`: `avanzar(nuevo(), 1, [toque(1), toque(1)])` → `saltoExtraUsado === false` y `vy` igual al de un solo toque.
  - `a partir de 150 ms un segundo toque da el salto extra`: tras 30 pasos (ya cayendo, `vy > 0`) un toque pone `saltoExtraUsado === true` y `vy <= -V_SALTO_EXTRA + G*DT`; un tercer toque no cambia `vy` más que por la gravedad.
  - `sigue al globo en su mitad`: globo en `x = 0.6` (mitad 1, `A = 1.6`), sin tocar, 120 pasos con el globo mantenido en `y: 0.3, vy: 0` en cada paso → `jugadores[0].x` ≈ 0.6 (±0.02); el monigote 2 queda en `3A/4`.
  - `si el globo está en la otra mitad vuelve al centro de la suya`: monigote 1 en `x = 0.6` y globo en `x = 1.2` → tras 120 pasos `x` ≈ `A/4` (±0.02).
  - `no se pasa ni vibra`: tras converger al globo (60+ pasos con el globo fijo), el `x` no cambia más de `1e-9` en los 30 pasos siguientes; en toda la secuencia `|Δx| <= V_SEGUIR*DT/1000 + 1e-9` por paso.
  - `la línea central no la persiguen los dos`: globo en `x = A/2` exacto, 120 pasos con el globo fijo → `jugadores[0].x <= A/2 - MARGEN + 1e-9` y `jugadores[1].x >= A/2 + MARGEN - 1e-9`, y solo el monigote 2 se acerca al globo (el 1 queda en su centro `A/4`).
  - `globo en la pared se sigue sin salir de la mitad`: globo en `x = 0.05` → monigote 1 llega a `MARGEN` (±0.02), nunca menor que `MARGEN - 1e-9`.
  - `aspecto mínimo y máximo`: con `crear(1, {aspecto: 1})` y `{aspecto: 2}`, globo en su mitad, el monigote alcanza `x` del globo (±0.02) y ningún valor es `NaN`.
  - Cambiar `golpe`: `globo cayendo sobre el cuerpo` y los demás tests que esperan un bote deben armar al monigote en el aire (`{ enSuelo: false, y: SUELO_Y - 0.3 }`) antes de comprobar el bote. Añadir `sin saltar no hay golpe`: globo justo sobre un monigote `enSuelo` (cayendo) → tras 1 paso `botes === 0` y `globo.vy > 0`; y `un monigote en el aire sí golpea` (mismo globo, monigote `enSuelo: false`) → `botes === 1`.
  - Reescribir `un bote … no se acerca al techo`: monigote en el aire en la cima del salto (`enSuelo:false, y: SUELO_Y - V_SALTO²/(2·3.5), vy: 0`), globo cayendo desde arriba sobre su cuerpo; tras el bote el globo sube y su `minY` queda `> RADIO_GLOBO + 0.05`. Y añadir `el salto con salto extra alcanza un globo bajo`: globo cayendo en `y = 0.55`, monigote en el suelo bajo él; tras un toque y, ya subiendo, el monigote llega a golpearlo (`botes >= 1` dentro de 90 pasos, sin más toques que el primero y el extra a los 20 pasos).
  - Actualizar `sin entradas el globo cae…` si algo del nuevo seguimiento lo rompe (el globo en `A/2` lo persigue solo el monigote 2, que está parado: no golpea).

**Ajustes de la revisión opus (obligatorios; mandan sobre lo anterior si chocan):**
- **Bote**: en `paso`, `vy = -Math.sqrt(2*G_GLOBO*Math.max(0.05, g.y - Y_CIMA))` (cima fija; con el impulso anterior casi todo bote iba al techo). Test: monigote en el aire `{enSuelo:false, y: SUELO_Y-0.28, vy:-1.3}` y `globoSobre(pAereo, 0, -0.15)`; `minY > RADIO_GLOBO + 0.05` y en ningún paso `globo.y === RADIO_GLOBO`; repetir con el globo golpeado a y≈0.15 y a y≈0.5. Mutación: `Y_CIMA = -0.5` debe fallar.
- **Tests de golpe**: TODOS (incluidos `enfriamiento`, `un globo que sube no se golpea`, `globo lejos`, `los dos monigotes…`, `el lado del cuerpo…`) arman los monigotes en el aire y calculan `globoSobre` sobre el personaje ya aéreo (no sobre `nuevo().jugadores[0]`).
- **Alcance** (reemplaza `el salto con salto extra alcanza un globo bajo`): con el globo fijo en y≈0.18 (sobre el monigote): solo un salto → `botes === 0` en 90 pasos; un salto más el toque extra a los 12 pasos → `botes === 1`.
- **Línea central**: si el globo está en la otra mitad a menos de `MARGEN + RADIO_CUERPO` de la línea, el objetivo es el borde propio junto a la línea (`hi` en zona 1, `lo` en zona 2). Test: globo en `A/2 + 0.05` lleva al monigote 1 a `A/2 - MARGEN` (±0.02). El test `la línea central no la persiguen los dos` pasa a: con el globo exacto en `A/2` solo el monigote 2 lo sigue y el 1 queda en su borde `A/2 - MARGEN` (no en el centro).
- Unidades: la cota del extra es `G_PERSONAJE * DT / 1000` (importar `G_PERSONAJE`, hoy sin exportar: exportarlo). `aspecto mínimo y máximo`: x del globo fijo en `0.3*ancho`. `vx = dt > 0 ? paso/dt : 0`. La secuencia de `|Δx|` incluye toques repetidos. Actualizar la llamada a `aplicarToque` en `paso` (sin `entrada.x`).

- [ ] **Step 2: Verificar RED**: `npx vitest run src/games/globo-al-aire/engine.test.ts`. Expected: FALLAN los tests nuevos (seguimiento, golpe en el aire, toque sin x); anotar cuáles.

- [ ] **Step 3: Implementar en `engine.ts`**: (a) borrar `objetivoX`, `VX_MAX`, `V_CARRERA`, `T_VUELO`, `tiempoHastaSuelo`; añadir `export const V_SEGUIR = 1.0` y ajustar las constantes de arriba; (b) `aplicarToque(p: Personaje): Personaje` sin `zona/ancho/xRel`: en el suelo `{ ...p, enSuelo:false, vy:-V_SALTO, saltoExtraUsado:false }`; en el aire, si `p.saltoExtraUsado || p.vy < -V_SALTO + G_PERSONAJE*0.15` devuelve `p`, si no `{ ...p, vy: Math.min(p.vy, -V_SALTO_EXTRA), saltoExtraUsado:true }`; (c) `moverPersonaje(p, zona, ancho, dt, globoX)`: objetivo = `clamp(globoX, lo, hi)` si el globo está en su mitad (zona 1: `globoX < ancho/2`; zona 2: `globoX >= ancho/2`), si no el centro de su mitad (`ancho/4` o `3*ancho/4`); desplazamiento `paso = clamp(objetivo - x, -V_SEGUIR*dt, V_SEGUIR*dt)`, `x += paso`, `vx = paso/dt`, tanto en el suelo como en el aire; la gravedad, el aterrizaje (`aplastado`, `saltoExtraUsado=false`, `vy=0`) y `mira` (por `vx`) se conservan; `globoX` es `e.globo.x` del paso anterior; (d) en el paso 5 añadir `!p.enSuelo` a la condición de golpe; (e) actualizar la cabecera del archivo (comentario) y `personajeInicial` (sin `objetivoX`).

- [ ] **Step 4: Verificar GREEN**: `npx vitest run src/games/globo-al-aire src/lib/figuraLapiz.test.ts` y `npx astro check`. Expected: todo pasa, 0 errores (si `astro check` marca `objetivoX` en otro archivo, quitarlo ahí).

- [ ] **Step 5: Mutación**: con `Y_CIMA = -0.5` el test del techo debe fallar; con la condición `!p.enSuelo` quitada, `sin saltar no hay golpe` debe fallar. Restaurar.

- [ ] **Step 6: Commit** `feat(globo-al-aire): tocar es saltar y el monigote sigue solo al globo`.

### Task 2: Textos, e2e y documentación

**Files:**
- Modify: `src/games/globo-al-aire/Board.astro`, `src/content/juegos/globo-al-aire.md`, `e2e/juegos/adaptadores.ts`
- Docs: nota en memoria fuera del repo (`juegos-cooperativos.md`).

**Interfaces:**
- Consumes: `EstadoGlobo` de Task 1 (`jugadores[i].x`, `.y`).
- Produces: `data-huella` = `x:y` de cada monigote separados por `|` (p. ej. `0.40:0.90|1.20:0.90`).

- [ ] **Step 1: Textos**: etiquetas aria `Mitad izquierda: toca para que tu monigote salte` / `Mitad derecha: …`; reglas del `.md`: 2. «Toca tu mitad: ¡**tu monigote salta**! Corre solo hacia el globo; puedes dar un salto más en el aire.» y 3. «Golpea el globo con el cuerpo **en el aire**: hay que saltar para que suba. Cada golpe lo manda hacia tu amigo.» (el resto igual).
- [ ] **Step 2: Huella**: en `Board.astro`, `huella: e => e.jugadores.map(j => \`${j.x.toFixed(2)}:${j.y.toFixed(2)}\`).join('|')`.
- [ ] **Step 3: e2e (adaptador `globo-al-aire`)**: el primer clic en `#zona-1` arranca y salta; leer `data-huella` y pulsar `#zona-2` justo después (sin esperas entre los dos clics: el globo cae en ≈1.6 s) y luego `expect.poll(..., { intervals: [50] })` hasta que AMBOS `y` sean distintos de `0.90` (los saltos duran ≈0.8 s); ya no se comprueba la x. `huella:` del adaptador sin cambios.
- [ ] **Step 4: Verificar**: `npm run build` y `E2E_SLUGS=globo-al-aire npm run test:e2e` (o el selector que use el repo; ver `e2e/` README/`package.json`) y luego las suites de torre-a-dos, lenadores y portada. Expected: pasan.
- [ ] **Step 5: Verificación visual** con Playwright en 960×600: un toque salta, el monigote se desliza hacia el globo, un golpe suma; 0 errores de consola. Detener solo el servidor que se arrancó (por patrón entre corchetes).
- [ ] **Step 6: Commit** `feat(globo-al-aire): reglas, etiquetas y e2e del control de salto solo`.
