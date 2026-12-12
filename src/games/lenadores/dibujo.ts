// Pintado de Leñadores en canvas: tronco con ramas, un leñador por lado y un
// sol que baja para marcar el tiempo (sin números, sin cuenta atrás).
import { configurarTrazo, lineaCentral, monigote, sueloLapiz } from '../../lib/dibujoLapiz';
import type { Colores, Geometria } from '../../lib/tableroCooperativo';
import { DURACION_MS, type EstadoLenadores } from './engine';

const SEGMENTOS_VISIBLES = 8;

export function dibujarLenadores(
  ctx: CanvasRenderingContext2D,
  e: EstadoLenadores,
  g: Geometria,
  c: Colores
): void {
  const sueloY = g.alto * 0.9;
  const sh = (g.alto * 0.72) / SEGMENTOS_VISIBLES;
  const tw = Math.min(g.ancho * 0.12, sh * 1.5);
  const cx = g.ancho / 2;

  lineaCentral(ctx, g.ancho, g.alto, c.texto);

  // Sol: baja del cielo hacia el suelo según avanza el tiempo.
  const avance = 1 - e.tiempoRestanteMs / DURACION_MS;
  const solY = g.alto * 0.1 + avance * (sueloY - g.alto * 0.1 - g.alto * 0.08);
  const solR = Math.min(g.alto, g.ancho) * 0.06;
  ctx.save();
  configurarTrazo(ctx, c.texto, 2);
  ctx.fillStyle = c.acento;
  ctx.beginPath();
  ctx.arc(g.ancho * 0.9, solY, solR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(g.ancho * 0.9 + Math.cos(a) * solR * 1.3, solY + Math.sin(a) * solR * 1.3);
    ctx.lineTo(g.ancho * 0.9 + Math.cos(a) * solR * 1.7, solY + Math.sin(a) * solR * 1.7);
    ctx.stroke();
  }
  ctx.restore();

  sueloLapiz(ctx, g.ancho, sueloY, c.texto);

  // Tronco y ramas, de abajo arriba.
  e.segmentos.slice(0, SEGMENTOS_VISIBLES + 1).forEach((rama, i) => {
    const yAbajo = sueloY - i * sh;
    const yArriba = yAbajo - sh;
    ctx.save();
    configurarTrazo(ctx, c.texto, 3);
    ctx.fillStyle = c.superficie;
    ctx.beginPath();
    ctx.rect(cx - tw / 2, yArriba, tw, sh);
    ctx.fill();
    ctx.stroke();
    if (rama !== null) {
      const lado = rama === 'izq' ? -1 : 1;
      const x0 = cx + lado * (tw / 2);
      const x1 = cx + lado * (tw / 2 + tw * 1.1);
      const y1 = yArriba + sh * 0.3;
      ctx.beginPath();
      ctx.moveTo(x0, yArriba + sh * 0.6);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = c.acento;
      ctx.beginPath();
      ctx.arc(x1, y1, sh * 0.32, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.stroke();
    }
    ctx.restore();
  });

  // Un leñador por lado, mirando al tronco; aturdido levanta los brazos y ve estrellitas.
  const alto = Math.min(g.alto * 0.3, g.ancho * 0.28);
  const separacion = tw / 2 + alto * 0.45;
  const figura = (lado: 1 | 2): void => {
    const aturdido = e.aturdidoMs[lado - 1]! > 0;
    const x = lado === 1 ? cx - separacion - tw * 1.2 : cx + separacion + tw * 1.2;
    monigote(ctx, {
      x,
      sueloY,
      alto,
      color: lado === 1 ? c.jugador1 : c.jugador2,
      brazos: aturdido ? 'arriba' : 'adelante',
      mirando: lado === 1 ? 1 : -1,
    });
    if (aturdido) {
      ctx.save();
      ctx.font = `${Math.round(alto * 0.3)}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillStyle = c.texto;
      ctx.fillText('💫', x, sueloY - alto - alto * 0.05);
      ctx.restore();
    }
  };
  figura(1);
  figura(2);
}
