// Pintado de Torre a dos en canvas: grúa, caja colgada, caja cayendo, torre
// (con la cámara fija en su cima) y un monigote por niño.
import { configurarTrazo, lineaCentral, sueloLapiz } from '../../lib/dibujoLapiz';
import { calcularPose, dibujarFigura } from '../../lib/figuraLapiz';
import type { Colores, Geometria } from '../../lib/tableroCooperativo';
import {
  ALTURA_CAIDA,
  ANCHO_CAJA,
  DURACION_DERRUMBE_MS,
  LIMITE_OSCILACION,
  posicionColgada,
  type EstadoTorre,
} from './engine';

const MS_SALTO = 500; // lo que dura el salto del niño 2 al soltar la caja
const CIMA = 0.72; // posición vertical fija de la cima de la torre (fracción del alto)

function caja(
  ctx: CanvasRenderingContext2D,
  cx: number,
  yAbajo: number,
  bw: number,
  bh: number,
  color: string,
  relleno: string,
  giro = 0
): void {
  ctx.save();
  ctx.translate(cx, yAbajo - bh / 2);
  ctx.rotate(giro);
  configurarTrazo(ctx, color, 3);
  ctx.fillStyle = relleno;
  ctx.beginPath();
  ctx.rect(-bw / 2, -bh / 2, bw, bh);
  ctx.fill();
  ctx.stroke();
  // Tablones cruzados, como una caja dibujada a lápiz.
  ctx.globalAlpha = 0.5;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-bw / 2, -bh / 2);
  ctx.lineTo(bw / 2, bh / 2);
  ctx.moveTo(bw / 2, -bh / 2);
  ctx.lineTo(-bw / 2, bh / 2);
  ctx.stroke();
  ctx.restore();
}

export function dibujarTorre(
  ctx: CanvasRenderingContext2D,
  e: EstadoTorre,
  g: Geometria,
  c: Colores
): void {
  const bw = ANCHO_CAJA * g.ancho;
  const cimaY = CIMA * g.alto;
  // La caja colgada (una altura más) debe caber entre el riel y la cima.
  const bh = Math.min(bw * 0.55, (cimaY - 0.08 * g.alto) / (ALTURA_CAIDA + 1));
  const n = e.piso.length;
  const t = e.derrumbada ? Math.min(1, e.msDerrumbe / DURACION_DERRUMBE_MS) : 0;
  const color = (i: number): string => (i % 2 === 0 ? c.jugador1 : c.jugador2);

  lineaCentral(ctx, g.ancho, g.alto, c.texto);

  // Riel de la grúa.
  ctx.save();
  configurarTrazo(ctx, c.texto, 4);
  ctx.beginPath();
  ctx.moveTo(0, 6);
  ctx.lineTo(g.ancho, 6);
  ctx.stroke();
  ctx.restore();

  // Suelo: solo se ve mientras la torre es baja.
  const sueloY = cimaY + n * bh;
  if (sueloY < g.alto - 2) sueloLapiz(ctx, g.ancho, sueloY, c.texto);

  // Torre: cada caja se bambolea según lo inestable que esté; al derrumbarse vuela.
  const inestable = Math.min(1, e.oscilacion / LIMITE_OSCILACION);
  e.piso.forEach((x, i) => {
    const yAbajo = cimaY + (n - i) * bh;
    const bambolea = Math.sin(e.tiempoMs / 260 + i * 0.6) * inestable * bw * 0.1;
    const dx = (i - n / 2) * bw * 0.9 * t;
    const dy = t * t * g.alto * (0.5 + (i % 3) * 0.15);
    const giro = t * (i % 2 === 0 ? 1 : -1) * 2.4;
    caja(ctx, x * g.ancho + bambolea + dx, yAbajo + dy, bw, bh, color(i), c.superficie, giro);
  });

  // La caja que falló el apilado sale despedida.
  if (e.cajaFallida !== null) {
    caja(ctx, e.cajaFallida * g.ancho + t * bw * 1.5, cimaY + t * t * g.alto * 0.7, bw, bh, color(n), c.superficie, t * 3);
  }

  // Caja colgada (esperando) o cayendo.
  if (!e.derrumbada) {
    if (e.caja === null) {
      const x = posicionColgada(e) * g.ancho;
      const yAbajo = cimaY - ALTURA_CAIDA * bh;
      ctx.save();
      configurarTrazo(ctx, c.texto, 2);
      ctx.beginPath();
      ctx.moveTo(x, 6);
      ctx.lineTo(x, yAbajo - bh);
      ctx.stroke();
      ctx.restore();
      caja(ctx, x, yAbajo, bw, bh, color(n), c.acento);
    } else {
      caja(ctx, e.caja.x * g.ancho, cimaY - e.caja.h * bh, bw, bh, color(n), c.acento);
    }
  }

  // Un monigote por niño, abajo: el 1 aguanta la cuerda con esfuerzo mientras sujeta
  // la caja; el 2 salta al soltarla.
  const base = g.alto - 6;
  const alto = Math.min(g.alto * 0.2, g.ancho * 0.25);
  const parado = { enSuelo: true, vx: 0, vy: 0, aplastado: 0, tGolpeMs: 1e9 } as const;
  const esfuerzo = e.sujeta ? 1 - e.balanceo : 0;
  dibujarFigura(ctx, calcularPose(
      { ...parado, mira: 1 },
      0,
      e.sujeta ? { tipo: 'tira', esfuerzo: Math.max(0.3, esfuerzo) } : undefined
    ), {
    x: g.ancho * 0.12,
    y: base,
    escala: alto,
    color: c.jugador1,
  });
  const tS = e.msDesdeSuelta / MS_SALTO;
  const saltando = tS < 1;
  dibujarFigura(
    ctx,
    calcularPose(
      saltando ? { ...parado, enSuelo: false, vy: tS < 0.5 ? -1 : 1, mira: -1 } : { ...parado, mira: -1 },
      0
    ),
    {
      x: g.ancho * 0.88,
      y: base - (saltando ? 4 * tS * (1 - tS) * alto * 0.5 : 0),
      escala: alto,
      color: c.jugador2,
    }
  );
}
