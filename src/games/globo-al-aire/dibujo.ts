// Pintado del Globo al aire en canvas: suelo, línea central, un monigote
// animado por mitad y el globo. El mundo se dibuja con una sola escala
// (letterbox, anclado abajo) para que girar la pantalla nunca deforme.
import { configurarTrazo, lineaCentral, sueloLapiz } from '../../lib/dibujoLapiz';
import { calcularPose, dibujarFigura } from '../../lib/figuraLapiz';
import type { Colores, Geometria } from '../../lib/tableroCooperativo';
import { ALTURA_FIGURA, RADIO_GLOBO, SUELO_Y, type EstadoGlobo } from './engine';

export function dibujarGlobo(
  ctx: CanvasRenderingContext2D,
  e: EstadoGlobo,
  g: Geometria,
  c: Colores
): void {
  const s = Math.min(g.ancho / e.ancho, g.alto);
  const offX = (g.ancho - e.ancho * s) / 2;
  const offY = g.alto - s;
  const px = (x: number): number => offX + x * s;
  const py = (y: number): number => offY + y * s;

  lineaCentral(ctx, g.ancho, g.alto, c.texto);
  sueloLapiz(ctx, g.ancho, py(SUELO_Y), c.texto);

  // Monigotes
  e.jugadores.forEach((j, i) => {
    dibujarFigura(ctx, calcularPose(j, j.x * 14), {
      x: px(j.x),
      y: py(j.y),
      escala: ALTURA_FIGURA * s,
      color: i === 0 ? c.jugador1 : c.jugador2,
    });
  });

  // Globo: cuerpo (con aplastado), brillo, nudo y cuerda.
  const r = RADIO_GLOBO * s;
  const gx = px(e.globo.x);
  const gy = py(e.globo.y);
  const sq = e.globo.aplastado * 0.18;
  const rx = r * 0.92 * (1 + sq);
  const ry = r * (1 - sq);
  ctx.save();
  configurarTrazo(ctx, c.texto, 3);
  ctx.fillStyle = c.acento;
  ctx.beginPath();
  ctx.ellipse(gx, gy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(gx - r * 0.2, gy + ry);
  ctx.lineTo(gx + r * 0.2, gy + ry);
  ctx.lineTo(gx, gy + ry + r * 0.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(gx, gy + ry + r * 0.2);
  ctx.bezierCurveTo(gx - r * 0.4, gy + r * 1.6, gx + r * 0.4, gy + r * 1.9, gx, gy + r * 2.3);
  ctx.stroke();
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = c.superficie;
  ctx.beginPath();
  ctx.arc(gx - r * 0.3, gy - r * 0.3, r * 0.45, Math.PI * 1.1, Math.PI * 1.55);
  ctx.stroke();
  ctx.restore();

  // Golpe: chispas y «+1» que sube y se desvanece (~500 ms).
  if (e.golpeFx) {
    const t = Math.min(1, e.golpeFx.edadMs / 500);
    const fx = px(e.golpeFx.x);
    const fy = py(e.golpeFx.y);
    ctx.save();
    ctx.globalAlpha = 1 - t;
    configurarTrazo(ctx, c.texto, 3);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(fx + Math.cos(a) * r * (1.1 + t), fy + Math.sin(a) * r * (1.1 + t));
      ctx.lineTo(fx + Math.cos(a) * r * (1.5 + t * 1.2), fy + Math.sin(a) * r * (1.5 + t * 1.2));
      ctx.stroke();
    }
    ctx.fillStyle = c.texto;
    ctx.font = `bold ${Math.round(r * 1.1)}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillText('+1', fx, fy - r * 1.8 - t * r * 1.5);
    ctx.restore();
  }
}
