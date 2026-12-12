// Pintado del Globo al aire en canvas: globo, suelo y un monigote por mitad.
import { configurarTrazo, lineaCentral, monigote, sueloLapiz } from '../../lib/dibujoLapiz';
import type { Colores, Geometria } from '../../lib/tableroCooperativo';
import { RADIO, type EstadoGlobo } from './engine';

export function dibujarGlobo(
  ctx: CanvasRenderingContext2D,
  e: EstadoGlobo,
  g: Geometria,
  c: Colores
): void {
  // Mismo radio en pantalla para ancho y alto: el globo no se achata.
  const r = RADIO * Math.min(g.ancho, g.alto);
  const sueloY = Math.min(g.alto - 2, g.alto * (1 - RADIO) + r);

  lineaCentral(ctx, g.ancho, g.alto, c.texto);
  sueloLapiz(ctx, g.ancho, sueloY, c.texto);

  // Un monigote por mitad; levanta los brazos cuando el globo está de su lado.
  const alto = Math.min(g.alto * 0.22, g.ancho * 0.3);
  monigote(ctx, {
    x: g.ancho * 0.25,
    sueloY,
    alto,
    color: c.jugador1,
    brazos: e.x < 0.5 ? 'arriba' : 'abajo',
  });
  monigote(ctx, {
    x: g.ancho * 0.75,
    sueloY,
    alto,
    color: c.jugador2,
    brazos: e.x >= 0.5 ? 'arriba' : 'abajo',
  });

  // Globo: cuerpo, brillo, nudo y cuerda.
  const px = e.x * g.ancho;
  const py = e.y * g.alto;
  ctx.save();
  ctx.fillStyle = c.acento;
  configurarTrazo(ctx, c.texto, 3);
  ctx.fillStyle = c.acento;
  ctx.beginPath();
  ctx.ellipse(px, py, r * 0.92, r, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(px - r * 0.2, py + r);
  ctx.lineTo(px + r * 0.2, py + r);
  ctx.lineTo(px, py + r * 1.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(px, py + r * 1.2);
  ctx.bezierCurveTo(px - r * 0.4, py + r * 1.6, px + r * 0.4, py + r * 1.9, px, py + r * 2.3);
  ctx.stroke();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = c.superficie;
  ctx.beginPath();
  ctx.arc(px - r * 0.3, py - r * 0.3, r * 0.45, Math.PI * 1.1, Math.PI * 1.55);
  ctx.stroke();
  ctx.restore();
}
