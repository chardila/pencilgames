# Backlog de ideas de juegos

Origen: revisión de bigboard.games (2026-12-19). Son ideas, no compromisos: cada una pasa por brainstorming y spec antes de implementarse.

Criterio de encaje: dos jugadores, por turnos, estilo lápiz y papel, motor testeable con bot, jugable en una tableta, varios celulares o remoto. Los cooperativos no se proponen (revertidos en PR #150).

## Candidatos (orden de preferencia)

1. **Atari Go** — Go 9×9 donde gana quien captura primero; evita puntuar territorio.
2. **Hackenbush** — cortar ramas de un dibujo; partidista como Col, combinatorio como Nim.
3. **Mastermind a dos** — cada jugador esconde un código y adivina el del rival; información oculta con traspaso de dispositivo, como Battleship.
4. **Paper Soccer** — fútbol sobre rejilla de puntos, con rebotes y turnos encadenados.
5. **Dodgem** — dos tipos de fichas cruzan un tablero 3×3 o 4×4; corto y fácil de explicar.
6. **Ultimate Tic-Tac-Toe** — tres en raya anidado.
7. **Sprouts** — unir puntos con curvas sin cruzar; el motor geométrico es el más difícil, por eso va al final.

## Ideas de formato (no son juegos)

- **Pantalla espectadora:** TV o portátil que muestra la partida a la sala sin ser jugador (bigboard la llama "Just a screen").
- **Más de 2 jugadores en abstractos:** bigboard ofrece Chess y Checkers para 2–4; nuestro catálogo es casi todo de 2.

## Ya cubierto en el catálogo

Gomoku, Battleship y los juegos de puntos (Kropki, Puntos y Cajas) ya están. Se descartan por ser de tiempo real o de física: Air Hockey, Billiards, Snake, Tower Defense, Tilt Run.
