# Juegos cooperativos de reflejos (local, dos niños en una tableta)

Fecha: 2026-12-12 · Estado: borrador para aprobación

## Intención y por qué

Carlos quiere juegos más ligeros y graciosos para que los niños jueguen **juntos**,
a la vez, en la misma tableta. La referencia de tono es goofyfish
(`nilbuild/goofyfish`, MIT): monigotes, un solo input, partidas cortas. Ningún
juego de goofyfish es de dos jugadores, así que se toma el *espíritu* y alguna
mecánica, no el código.

Hoy Pencilgames solo tiene juegos por turnos; toda la infraestructura
(`gameSession`, guard `esMiTurno`, protocolo remoto) asume turnos. Un juego
simultáneo y en tiempo real necesita un tipo de sesión propio.

## Objetivos

- Una primera tanda de **3 juegos cooperativos** de 2 jugadores, 5+ años,
  partidas de 30–90 s, con un récord compartido guardado en el dispositivo.
- Un tipo de sesión **simultánea** reutilizable por juegos futuros.
- Que el sitio los trate como ciudadanos de primera: catálogo, portada con
  filtro, tema claro/oscuro, PWA sin conexión, "Seguir jugando", tests y e2e.

## No-objetivos

- **Modo remoto**: fuera de esta tanda. La sesión se diseña para que un canal
  remoto pueda añadirse después (estado y entrada separados del render), pero
  no se implementa ni se ofrece en la UI.
- Juegos competitivos (duelos) y juegos de un jugador (solo/bots).
- Copiar HTML, arte o fuentes de goofyfish.
- Cuentas, tablas de clasificación en línea, anuncios.

## Anti-objetivos (fracaso aunque "funcione")

- Que perder se sienta como castigo: sin "game over" humillante ni cuenta atrás
  estresante; el cierre celebra lo logrado juntos.
- Que un niño pueda "robar" el juego (tapar la mitad del otro, controles
  compartidos que se pisan).
- Que rompa lo existente: los 27 juegos por turnos, sus tests y el e2e no
  cambian de comportamiento.

## Restricciones

- Astro + TypeScript, `npm`; los motores son puros y con tests (patrón actual:
  `src/games/<slug>/engine.ts` + `Board.astro`).
- Existen tests transversales que los juegos nuevos deben pasar: sin colores
  fijos (`sinColoresFijos`), contraste (`contraste`), paleta, catálogo,
  manifiesto. Sin fuentes ni recursos externos (PWA sin conexión).
- Tableta en horizontal y vertical; dos toques simultáneos (multitoque) son
  imprescindibles.
- Pipeline e2e: un juego en el catálogo exige adaptador e2e; el adaptador
  genérico asume un tablero clicable por turnos y no vale aquí.
- Cuidado conocido: `gameSession` y el guard de turno **no se tocan**.

## Enfoques considerados

- **A. Sesión simultánea nueva dentro del sitio — ELEGIDO.** Motor puro +
  sesión hermana de `gameSession` + canvas. Conserva tema, PWA, tests y deja
  abierto el remoto. Coste: construir la sesión y adaptar el e2e.
- **B. Páginas sueltas estilo goofyfish.** Más rápido, pero sin tema, PWA ni
  tests, y sin camino al remoto. Descartado.
- **C. Cooperativo por turnos reutilizando `gameSession`.** Remoto gratis, pero
  pierde jugar a la vez y los reflejos, que es lo que se pidió. Descartado.

Carlos eligió A, solo local.

## Diseño (decisiones tomadas)

**Sesión simultánea** (`src/lib/sesionSimultanea.ts`, nombre tentativo):
bucle con paso de tiempo fijo; el motor expone `paso(estado, dt, entradas)` puro
y determinista (RNG con semilla, para tests). Entrada por **zonas**: la
pantalla se divide en dos mitades, una por niño, usando Pointer Events con
seguimiento por `pointerId`. Pausa al perder visibilidad; reutiliza wake lock,
confeti y "Seguir jugando" donde aplique. Sin turnos, sin `esMiTurno`.

**Catálogo:** `minJugadores: 2`, `maxJugadores: 2`, `duracion: rapido`,
`edad: 5`, y un valor nuevo `cooperar` (🤝 "Cooperar") en `TIPOS`. Los juegos
con `tipo: cooperar` no ofrecen el modal de modo solitario ni el de juego
remoto en la página `[slug].astro`.

**Récord compartido:** puntuación por juego en `localStorage`, con mensaje
positivo ("¡Nuevo récord de los dos!"). Reutiliza `marcador`/`recientes` si
encaja; si no, un módulo mínimo propio.

**Los tres juegos** (nombres tentativos, ver "a criterio del constructor"):
1. **Globo al aire** (de *Keep It Up*): cada niño toca su mitad para botar el
   globo; entre los dos lo mantienen sin que toque el suelo. Récord = botes
   seguidos o tiempo en el aire.
2. **Torre a dos** (de *Crane Drop*): un niño mueve la grúa (toca para fijar
   posición) y el otro suelta la caja. Récord = altura de la torre; la torre
   cae si se apila mal, sin pantalla de derrota dura.
3. **Leñadores** (de *Timber*): dos leñadores en el mismo tronco, cada uno
   golpea su lado; las ramas hay que esquivarlas entre los dos. Récord =
   golpes/altura talada.

**Estilo:** monigote en trazo de lápiz, colores vía variables CSS del tema.

**e2e:** adaptador específico por juego (tocar ambas mitades, comprobar que el
estado cambia), pasando por el selector de suites existente.

## Orden de entrega sugerido

1. Sesión simultánea + Globo al aire (valida la sesión de punta a punta, incluido
   `[slug].astro`, catálogo, tipo `cooperar`, e2e).
2. Torre a dos.
3. Leñadores.

## A criterio del constructor

- Físicas, dificultad y curva de progresión de cada juego (deben sentirse
  justas para 5 años; se afina jugando con niños).
- Canvas vs. SVG por juego, siempre sin colores fijos.
- Nombres definitivos, arte y efectos graciosos (sonido solo si ya existe
  infraestructura de `feedback`).
- Estructura interna de la sesión y cómo separar entrada/estado/render para el
  remoto futuro.
- Detalle del adaptador e2e y del mensaje de récord.

## Riesgos

- **Multitoque en tabletas reales**: el navegador puede descartar toques
  simultáneos. Probar pronto en dispositivo, no solo en emulación.
- **Equidad entre mitades** en pantalla vertical (cada niño a un lado de la
  tableta o cada uno en una mitad superior/inferior).
- Dependencia: el hook de CI exige `e2e / e2e`; el juego nuevo debe pasarlo.
