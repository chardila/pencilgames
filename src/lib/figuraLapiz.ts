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

/** Acción que sustituye los brazos (y a veces el torso) de la pose. */
export type Accion =
  | { tipo: 'hachazo'; progreso: number }
  | { tipo: 'tropieza'; progreso: number }
  | { tipo: 'tira'; esfuerzo: number };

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
  /** Solo con la acción `hachazo`; el mango sale de `manoD`. */
  hacha?: { mango: Punto; filo: Punto };
}

const RADIO_CABEZA = 0.11;
const MS_POSE_GOLPE = 200;

const un = (n: number): number => (Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0);
const mezcla = (a: number, b: number, t: number): number => a + (b - a) * t;

export function calcularPose(e: EstadoFigura, fase: number, accion?: Accion): Pose {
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

  let cuello: Punto = { x: 0, y: -0.78 };
  const cintura: Punto = { x: 0, y: -0.5 };
  let cabeza: Punto = { x: 0, y: -0.89 };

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

  let hacha: { mango: Punto; filo: Punto } | undefined;
  if (accion?.tipo === 'hachazo') {
    // Arco: arriba-atrás (0) → impacto abajo-adelante (0.5) → recuperación a media altura (1).
    const p = un(accion.progreso);
    const [t, m0, m1, a0, a1] = p <= 0.5 ? [p / 0.5, [0.1, -1.15], [0.3, -0.45], -110, 35] : [(p - 0.5) / 0.5, [0.3, -0.45], [0.2, -0.8], 35, -20];
    const ang = (mezcla(a0!, a1!, t) * Math.PI) / 180;
    manoD = { x: mezcla(m0![0]!, m1![0]!, t), y: mezcla(m0![1]!, m1![1]!, t) };
    manoI = { x: manoD.x - 0.05, y: manoD.y + 0.08 };
    codoD = { x: mezcla(cuello.x, manoD.x, 0.5), y: mezcla(cuello.y, manoD.y, 0.5) + 0.1 };
    codoI = { x: codoD.x - 0.08, y: codoD.y + 0.04 };
    hacha = { mango: manoD, filo: { x: manoD.x + Math.cos(ang) * 0.28, y: manoD.y + Math.sin(ang) * 0.28 } };
  } else if (accion?.tipo === 'tropieza') {
    // Se echa hacia atrás (la cintura y los pies se quedan) con los brazos al aire.
    const atras = -0.3 * (1 - un(accion.progreso));
    cuello = { x: atras, y: cuello.y };
    cabeza = { x: atras * 1.3, y: cabeza.y };
    manoI = { x: atras - 0.2, y: -1.0 };
    manoD = { x: atras + 0.2, y: -1.0 };
    codoI = { x: atras - 0.14, y: -0.9 };
    codoD = { x: atras + 0.14, y: -0.9 };
  } else if (accion?.tipo === 'tira') {
    // Agarra una cuerda sobre la cabeza y se echa hacia atrás con el esfuerzo.
    const f = un(accion.esfuerzo);
    const atras = -0.2 * f;
    cuello = { x: atras, y: cuello.y };
    cabeza = { x: atras * 1.3, y: cabeza.y };
    manoI = { x: -0.06, y: -1.25 };
    manoD = { x: 0.06, y: -1.25 };
    codoI = { x: atras - 0.12, y: -1.0 };
    codoD = { x: atras + 0.12, y: -1.0 };
    pieI = { x: -0.1 - 0.06 * f, y: 0 };
    pieD = { x: 0.1 + 0.06 * f, y: 0 };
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
    ...(hacha ? { hacha: { mango: t(hacha.mango), filo: t(hacha.filo) } } : {}),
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
  if (pose.hacha) {
    linea(pose.hacha.mango, pose.hacha.filo);
    // Hoja: un trazo corto perpendicular al mango, en el extremo.
    const dx = pose.hacha.filo.x - pose.hacha.mango.x;
    const dy = pose.hacha.filo.y - pose.hacha.mango.y;
    linea(
      { x: pose.hacha.filo.x - dy * 0.35, y: pose.hacha.filo.y + dx * 0.35 },
      { x: pose.hacha.filo.x + dy * 0.35, y: pose.hacha.filo.y - dx * 0.35 }
    );
  }
  // Cabeza
  const [cx, cy] = px(pose.cabeza);
  ctx.beginPath();
  ctx.arc(cx, cy, pose.radioCabeza * o.escala, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
