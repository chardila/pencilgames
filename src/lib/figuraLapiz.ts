// Figura de lápiz animada y reutilizable (juegos cooperativos). La pose es una
// función pura del estado del personaje; el dibujo usa el trazo de lápiz y el
// color que llegue por parámetro (variables del tema, nunca hex fijos).
// Unidades de la pose: «altura de figura = 1», origen entre los pies parados,
// y negativa hacia arriba.

import { configurarTrazo } from './dibujoLapiz';

export interface EstadoFigura {
  enSuelo: boolean;
  vx: number;
  vy: number;
  mira: 1 | -1;
  /** 0..1 */
  aplastado: number;
  /** ms desde el último golpe */
  tGolpeMs: number;
}

export interface Punto {
  x: number;
  y: number;
}

export interface Pose {
  cabeza: Punto;
  radioCabeza: number;
  cuello: Punto;
  cintura: Punto;
  rodillaI: Punto;
  pieI: Punto;
  rodillaD: Punto;
  pieD: Punto;
  codoI: Punto;
  manoI: Punto;
  codoD: Punto;
  manoD: Punto;
}

const RADIO_CABEZA = 0.11;
const MS_POSE_GOLPE = 200;

export function calcularPose(e: EstadoFigura, fase: number): Pose {
  const pie = (lado: 1 | -1): Punto => ({ x: 0.08 * lado, y: 0 });
  let pieI = pie(-1);
  let pieD = pie(1);
  let rodillaI: Punto = { x: -0.09, y: -0.25 };
  let rodillaD: Punto = { x: 0.09, y: -0.25 };
  let balanceo = 0;

  if (!e.enSuelo) {
    // Piernas recogidas
    pieI = { x: -0.1, y: -0.12 };
    pieD = { x: 0.1, y: -0.12 };
    rodillaI = { x: -0.12, y: -0.33 };
    rodillaD = { x: 0.12, y: -0.33 };
  } else if (Math.abs(e.vx) > 0.05) {
    const s = Math.sin(fase);
    const c = Math.cos(fase);
    pieI = { x: 0.2 * s, y: -0.08 * Math.max(0, c) };
    pieD = { x: -0.2 * s, y: -0.08 * Math.max(0, -c) };
    rodillaI = { x: pieI.x * 0.6 - 0.02, y: -0.25 + pieI.y * 0.5 };
    rodillaD = { x: pieD.x * 0.6 + 0.02, y: -0.25 + pieD.y * 0.5 };
    balanceo = s;
  }

  const cuello: Punto = { x: 0, y: -0.78 };
  const cintura: Punto = { x: 0, y: -0.5 };
  const cabeza: Punto = { x: 0, y: -0.89 };

  let manoI: Punto = { x: -0.14 + 0.1 * balanceo, y: -0.38 };
  let manoD: Punto = { x: 0.14 - 0.1 * balanceo, y: -0.38 };
  let codoI: Punto = { x: -0.1, y: -0.6 };
  let codoD: Punto = { x: 0.1, y: -0.6 };

  if (e.tGolpeMs < MS_POSE_GOLPE) {
    manoI = { x: -0.14, y: -1.2 };
    manoD = { x: 0.14, y: -1.2 };
    codoI = { x: -0.12, y: -0.98 };
    codoD = { x: 0.12, y: -0.98 };
  } else if (!e.enSuelo && e.vy < 0) {
    manoI = { x: -0.18, y: -0.98 };
    manoD = { x: 0.18, y: -0.98 };
    codoI = { x: -0.14, y: -0.86 };
    codoD = { x: 0.14, y: -0.86 };
  } else if (!e.enSuelo) {
    manoI = { x: -0.22, y: -0.5 };
    manoD = { x: 0.22, y: -0.5 };
    codoI = { x: -0.16, y: -0.66 };
    codoD = { x: 0.16, y: -0.66 };
  }

  // Aplastado: comprime la altura hacia los pies (los pies no se mueven).
  const k = 1 - 0.3 * Math.min(1, Math.max(0, e.aplastado));
  const m = e.mira;
  const t = (p: Punto): Punto => ({ x: p.x * m, y: p.y * k });
  return {
    cabeza: t(cabeza),
    radioCabeza: RADIO_CABEZA,
    cuello: t(cuello),
    cintura: t(cintura),
    rodillaI: t(rodillaI),
    pieI: t(pieI),
    rodillaD: t(rodillaD),
    pieD: t(pieD),
    codoI: t(codoI),
    manoI: t(manoI),
    codoD: t(codoD),
    manoD: t(manoD),
  };
}

export function dibujarFigura(
  ctx: CanvasRenderingContext2D,
  pose: Pose,
  o: { x: number; y: number; escala: number; color: string; grosor?: number }
): void {
  const px = (p: Punto): [number, number] => [o.x + p.x * o.escala, o.y + p.y * o.escala];
  ctx.save();
  configurarTrazo(ctx, o.color, o.grosor ?? Math.max(2, o.escala * 0.03));
  const linea = (...pts: Punto[]): void => {
    ctx.beginPath();
    pts.forEach((p, i) => {
      const [x, y] = px(p);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.stroke();
  };
  // Torso, piernas y brazos
  linea(pose.cuello, pose.cintura);
  linea(pose.cintura, pose.rodillaI, pose.pieI);
  linea(pose.cintura, pose.rodillaD, pose.pieD);
  linea(pose.cuello, pose.codoI, pose.manoI);
  linea(pose.cuello, pose.codoD, pose.manoD);
  // Cabeza
  const [cx, cy] = px(pose.cabeza);
  ctx.beginPath();
  ctx.arc(cx, cy, pose.radioCabeza * o.escala, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
