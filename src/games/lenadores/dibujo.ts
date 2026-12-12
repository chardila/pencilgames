// Pintado de Leñadores en canvas: tronco con ramas, un leñador por lado y un
// sol que baja para marcar el tiempo (sin números, sin cuenta atrás).
import { configurarTrazo, lineaCentral, sueloLapiz } from '../../lib/dibujoLapiz';
import { calcularPose, dibujarFigura, type Accion } from '../../lib/figuraLapiz';
import type { Colores, Geometria } from '../../lib/tableroCooperativo';
import {
  ATURDIMIENTO_MS,
  DURACION_MS,
  MS_TROZO,
  type EstadoLenadores,
} from './engine';

const SEGMENTOS_VISIBLES = 8;
/** Lo que dura el hachazo en pantalla; arranca cerca del impacto para que coincida con el corte. */
const MS_HACHAZO = 280;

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

  // Un leñador por lado, mirando al tronco. Parado sostiene el hacha; al golpear la
  // balancea (y se lanza un poco hacia el tronco); con una rama tropieza y ve estrellitas.
  const alto = Math.min(g.alto * 0.3, g.ancho * 0.28);
  const separacion = tw * 1.5 + alto * 0.25;
  const figura = (lado: 1 | 2): void => {
    const i = lado - 1;
    const haciaTronco = lado === 1 ? 1 : -1;
    const aturdidoMs = e.aturdidoMs[i]!;
    const golpeMs = e.golpeMs[i]!;
    let accion: Accion = { tipo: 'hachazo', progreso: 1 };
    let avance = 0;
    if (aturdidoMs > 0) {
      accion = { tipo: 'tropieza', progreso: 1 - aturdidoMs / ATURDIMIENTO_MS };
    } else if (golpeMs < MS_HACHAZO) {
      const p = 0.4 + (0.6 * golpeMs) / MS_HACHAZO;
      accion = { tipo: 'hachazo', progreso: p };
      avance = Math.sin(Math.PI * p) * alto * 0.15;
    }
    const x = cx + (lado === 1 ? -separacion : separacion) + haciaTronco * avance;
    const pose = calcularPose(
      { enSuelo: true, vx: 0, vy: 0, mira: haciaTronco, aplastado: 0, tGolpeMs: 1e9 },
      0,
      accion
    );
    dibujarFigura(ctx, pose, { x, y: sueloY, escala: alto, color: lado === 1 ? c.jugador1 : c.jugador2 });
    if (aturdidoMs > 0) {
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

  // El trozo recién cortado sale volando por encima del leñador que lo cortó.
  e.trozoFx.forEach((fx, i) => {
    if (fx === null) return;
    const t = Math.min(1, fx.edadMs / MS_TROZO);
    const hacia = i === 0 ? -1 : 1;
    ctx.save();
    ctx.globalAlpha = 1 - t * t;
    ctx.translate(cx + hacia * t * g.ancho * 0.4, sueloY - sh / 2 - 4 * alto * 1.5 * t * (1 - t));
    ctx.rotate(hacia * t * 6);
    configurarTrazo(ctx, c.texto, 3);
    ctx.fillStyle = c.superficie;
    ctx.beginPath();
    ctx.rect(-tw / 2, -sh / 2, tw, sh);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  });
}
