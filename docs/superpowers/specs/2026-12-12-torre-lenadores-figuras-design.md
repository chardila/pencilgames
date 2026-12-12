# Torre a dos y Leñadores — monigotes animados y arreglo de las cajas

Continúa `2026-12-12-globo-al-aire-figuras-design.md` y la adenda de Globo (salto solo). Motivo: en ambos juegos los monigotes son un adorno quieto (`monigote()` estático); además, en Torre a dos se podía jugar «tocando y tocando».

## Decisiones (aprobadas por Carlos)
- **Controles sin cambios**: Torre mantiene el arrastre del niño 1 (opción A); Leñadores sigue siendo tocar tu mitad.
- **Arreglo de Torre**: al soltarse una caja, el agarre del niño 1 se suelta solo (`sujeta = false`) y el balanceo vuelve a 1. Para guiar la siguiente hay que levantar el dedo y volver a tocar. Así no se puede mantener el dedo quieto y soltar cajas en el mismo sitio.
- **Leñadores animados**: hachazo con arco del hacha al tocar; el trozo cortado sale volando hacia el lado del leñador; si hay rama, tropieza (cae hacia atrás con estrellitas); al terminar celebra.
- **Torre animada**: el monigote 1 aguanta la cuerda con esfuerzo mientras sujeta; el monigote 2 salta al soltar la caja.
- Se reutiliza `figuraLapiz.ts` (Globo), ampliada con poses de acción.

## No-objetivos
Cambiar controles, puntuación, dificultad, ni Globo al aire.
