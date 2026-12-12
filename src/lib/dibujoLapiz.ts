// Trazos "de lápiz" compartidos por los juegos cooperativos (canvas 2D): el
// monigote, el suelo y la línea que parte la pantalla. Los colores llegan por
// parámetro (variables del tema): aquí no hay colores fijos.

export function configurarTrazo(ctx: CanvasRenderingContext2D, color: string, grosor = 3): void {
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = grosor;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
}

/** Línea discontinua vertical que separa las dos mitades. */
export function lineaCentral(
  ctx: CanvasRenderingContext2D,
  ancho: number,
  alto: number,
  color: string
): void {
  ctx.save();
  configurarTrazo(ctx, color, 2);
  ctx.globalAlpha = 0.3;
  ctx.setLineDash([10, 12]);
  ctx.beginPath();
  ctx.moveTo(ancho / 2, 0);
  ctx.lineTo(ancho / 2, alto);
  ctx.stroke();
  ctx.restore();
}

/** Suelo con un temblor leve, como trazado a mano. */
export function sueloLapiz(
  ctx: CanvasRenderingContext2D,
  ancho: number,
  y: number,
  color: string
): void {
  ctx.save();
  configurarTrazo(ctx, color, 3);
  ctx.beginPath();
  ctx.moveTo(0, y);
  for (let x = 0; x <= ancho; x += 12) ctx.lineTo(x, y + Math.sin(x / 17) * 1.5);
  ctx.stroke();
  ctx.restore();
}

export interface OpcionesMonigote {
  x: number;
  sueloY: number;
  alto: number;
  color: string;
  brazos: 'arriba' | 'abajo' | 'adelante';
  /** Hacia dónde mira (solo importa con `brazos: 'adelante'`). */
  mirando?: 1 | -1;
}

export function monigote(ctx: CanvasRenderingContext2D, o: OpcionesMonigote): void {
  const { x, sueloY, alto, brazos } = o;
  const mirando = o.mirando ?? 1;
  const radio = alto * 0.14;
  const cabezaY = sueloY - alto + radio;
  const cuelloY = cabezaY + radio;
  const cinturaY = sueloY - alto * 0.42;
  const hombroY = cuelloY + alto * 0.1;

  ctx.save();
  configurarTrazo(ctx, o.color, 3);
  ctx.beginPath();
  ctx.arc(x, cabezaY, radio, 0, Math.PI * 2);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(x, cuelloY);
  ctx.lineTo(x, cinturaY);
  // Piernas.
  ctx.moveTo(x, cinturaY);
  ctx.lineTo(x - alto * 0.15, sueloY);
  ctx.moveTo(x, cinturaY);
  ctx.lineTo(x + alto * 0.15, sueloY);
  // Brazos.
  if (brazos === 'arriba') {
    ctx.moveTo(x, hombroY);
    ctx.lineTo(x - alto * 0.2, hombroY - alto * 0.25);
    ctx.moveTo(x, hombroY);
    ctx.lineTo(x + alto * 0.2, hombroY - alto * 0.25);
  } else if (brazos === 'abajo') {
    ctx.moveTo(x, hombroY);
    ctx.lineTo(x - alto * 0.18, hombroY + alto * 0.25);
    ctx.moveTo(x, hombroY);
    ctx.lineTo(x + alto * 0.18, hombroY + alto * 0.25);
  } else {
    ctx.moveTo(x, hombroY);
    ctx.lineTo(x + mirando * alto * 0.3, hombroY);
    ctx.moveTo(x, hombroY);
    ctx.lineTo(x - mirando * alto * 0.15, hombroY + alto * 0.2);
  }
  ctx.stroke();
  ctx.restore();
}
