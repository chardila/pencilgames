# Globo al aire — salto solo, el monigote sigue al globo (adenda)

Adenda a `2026-12-12-globo-al-aire-figuras-design.md`. Motivo: prueba en tableta con un niño de 6 años (2026-12-12): saltar se puede, pero **apuntar el salto hacia los lados es demasiado difícil**.

## Decisión (aprobada por Carlos)
- **Tocar = saltar.** Cualquier toque en tu mitad hace saltar a tu monigote; la coordenada x del toque se ignora. Se mantiene el salto extra en el aire (no antes de 150 ms de vuelo).
- **El monigote se mueve solo.** Si el globo está en su mitad, se desliza hacia él (velocidad máxima `V_SEGUIR`, sin pasarse); si el globo está en la otra mitad, vuelve al centro de la suya; salvo que esté a menos de `MARGEN + RADIO_CUERPO` de la línea central: entonces espera en su borde junto a ella.
- **Hay que saltar para golpear.** Un monigote en el suelo no golpea el globo (si no, el juego correría solo).
- **Más fácil para 5-6 años:** globo más grande y lento, cuerpo más tolerante, rebote menos violento. Valores iniciales, a afinar con el niño.
- Sin cambios: figura animada, ayuda hacia el compañero, puntuación, Torre a dos y Leñadores.

## Enfoques considerados
1. Salto solo + seguimiento automático (elegida por el usuario). 2. Tocar la mitad de arriba/abajo para elegir dirección. 3. Salto automático al llegar el globo. Se descartaron 2 y 3 por seguir pidiendo precisión o quitar la decisión de *cuándo* saltar.

## No-objetivos
Dificultad progresiva, ajustes configurables, cambios en los otros juegos.
