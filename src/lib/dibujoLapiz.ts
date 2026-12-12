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
