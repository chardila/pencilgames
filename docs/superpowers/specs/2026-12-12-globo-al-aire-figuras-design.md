# Globo al aire con monigotes que saltan (piloto)

Fecha: 2026-12-12 · Estado: borrador para aprobación · Sigue a
`2026-12-12-juegos-cooperativos-design.md` (PR #145, ya fusionado).

## Intención y por qué

El PR #145 reprodujo las *reglas* de goofyfish pero no lo que las hacía
divertidas: allí el monigote **es** el jugador (salta hacia donde tocas, se
aplasta al aterrizar, golpea el globo con el cuerpo). En Globo al aire actual
los muñecos son un dibujo casi estático y el toque da el impulso al globo desde
cualquier lugar. Carlos esperaba monigotes que saltan. Este piloto rehace
**solo Globo al aire** para validar la idea antes de tocar Torre a dos y
Leñadores.

## Objetivos

- Cada niño controla **su monigote**: toca su mitad y el monigote salta hacia
  ese punto; el globo rebota solo cuando el cuerpo del monigote lo alcanza.
- Una **figura animada reutilizable** (`src/lib/figuraLapiz.ts`) con
  esqueleto sencillo: caminar/correr en el suelo, salto, piernas recogidas en
  el aire, aplastado al aterrizar, mirada hacia donde va, brazos arriba al
  golpear. Pensada para que Torre a dos y Leñadores la reutilicen luego.
- Que se sienta como Keep It Up de goofyfish, en versión cooperativa de dos.

## No-objetivos

- Torre a dos y Leñadores (después del piloto, con la misma figura).
- Combos, "perfect", varios globos, power-ups, mareo, puntuación con
  multiplicadores (goofyfish los tiene; aquí se mantiene un bote = un punto).
- Modo remoto. Copiar código o arte de goofyfish (MIT, pero es un archivo único
  de un jugador con fuente externa; se reescribe).

## Anti-objetivos

- Que el niño pierda por no saber dónde tocar: el salto es tolerante y el
  globo siempre tiene una ayuda suave hacia el compañero.
- Animación que tape el juego o no deje ver el globo.

## Enfoques considerados

- **A. Figura con esqueleto + física de personaje en el motor (elegido).** Los
  muñecos tienen posición y salto dentro del motor puro; el golpe depende de
  dónde está el cuerpo. Fiel a lo que pidió Carlos. Coste: reescribir el motor
  de Globo y crear la figura.
- **B. Solo animación cosmética.** Los muñecos "saltan" al tocar pero el globo
  sigue rebotando por la zona. Barato, pero es justo lo que decepcionó: el
  muñeco no sería el jugador.
- **C. Portar el código de goofyfish.** Descartado (un jugador, 2300 líneas,
  fuente externa que rompe la PWA, no encaja con la sesión de dos).

## Diseño (mis decisiones, para aprobar)

**Entrada:** un toque en tu mitad = «salta hacia ese x» (solo cuenta la
coordenada horizontal). Desde el suelo es un salto; en el aire se permite **un
salto extra** (como goofyfish). Cada monigote queda confinado a su mitad.

**Golpe:** automático al solaparse el globo con el cuerpo (cabeza y torso)
del monigote, con un pequeño enfriamiento entre golpes. La velocidad horizontal
del globo sale de en qué parte del cuerpo golpeó, **más una ayuda suave hacia la
mitad del compañero** (se conserva la idea cooperativa del diseño original). Un
bote suma 1 punto; el globo termina la partida al tocar el suelo, como hoy.

**Figura (`figuraLapiz.ts`):** función pura de pose a partir del estado del
personaje (en suelo/aire, velocidad, mirada, aplastado, tiempo desde el golpe) y
función de dibujo en canvas con el trazo de lápiz existente (`dibujoLapiz.ts`).
Colores de variables del tema, sin hex fijos.

**Mundo y pantalla:** el motor sigue siendo puro y determinista. Los monigotes
necesitan proporciones reales (no estirarse con la pantalla), así que el mundo
usa una relación de aspecto fija para la lógica (a criterio del constructor
cómo adaptarla a vertical/horizontal; recomendación: que el tablero pase el
aspecto medido a `crear` mediante un parámetro opcional, sin romper los otros
motores).

**Feedback:** reutiliza señales de `feedback`, confeti y pausa/reinicio del
PR #145; añade una chispa/aplastado del globo y un "+1" breve al golpear.

## Pruebas

Motor: salto con velocidad hacia el x tocado; confinamiento a su mitad; un solo
salto extra; golpe solo con solapamiento y respetando el enfriamiento; ayuda
hacia el compañero; globo al suelo termina; determinismo; sin mutar el estado.
Figura: poses puras (ángulos dentro de rango, aplastado decae, la mirada
sigue la dirección). e2e: el adaptador de Globo toca ambas mitades y comprueba
que la fase cambia y que los dos monigotes se mueven (ya no solo la fase).

## A criterio del constructor

- Constantes de salto, alcance y ayuda (se afinan jugando con niños).
- Detalle del esqueleto (ángulos, aplastado, transiciones de pose).
- Cómo adaptar el mundo lógico al aspecto de la pantalla.
- Tamaño y efectos de la chispa y el "+1".

## Cómo se sabrá que funcionó

Carlos lo juega y los monigotes **saltan y golpean**: se parece a Keep It Up.
Si sí, se rehacen Torre a dos y Leñadores con la misma figura; si no, se ajusta
antes de repetir el patrón.
