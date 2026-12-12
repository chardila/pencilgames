// Globo al aire (cooperativo): cada niño controla un monigote que salta hacia
// donde toca su mitad y golpea el globo con el cuerpo. Mundo de alto 1 y ancho
// `ancho` (según el aspecto de la pantalla); y crece hacia abajo, el suelo está
// en SUELO_Y. Motor puro y determinista.

import { crearAzar } from '../../lib/azar';
import type { ContextoJuego, MotorSimultaneo } from '../../lib/sesionSimultanea';

/** Valores a afinar jugando con niños. */
export const ALTURA_FIGURA = 0.3;
export const RADIO_CUERPO = 0.1;
export const RADIO_GLOBO = 0.065;
export const SUELO_Y = 0.9;
export const MARGEN = 0.08;
export const V_SALTO = 1.4;
export const V_SALTO_EXTRA = 1.2;
export const VX_MAX = 1.3;
export const V_CARRERA = 0.9;
export const G_PERSONAJE = 3.5;
export const G_GLOBO = 0.6;
export const IMPULSO_BOTE = 0.6;
export const ENFRIAMIENTO_BOTE_MS = 250;

const IMPULSO_MAX = 0.75;
const T_VUELO = (2 * V_SALTO) / G_PERSONAJE;
const DECAIMIENTO_APLASTADO = 3; // por segundo
const MS_FX = 500;

export interface Personaje {
  x: number;
  /** Posición de los pies. */
  y: number;
  vx: number;
  vy: number;
  enSuelo: boolean;
  saltoExtraUsado: boolean;
  objetivoX: number | null;
  mira: 1 | -1;
  aplastado: number;
  tGolpeMs: number;
  enfriamientoMs: number;
}

export interface Globo {
  x: number;
  y: number;
  vx: number;
  vy: number;
  aplastado: number;
}

export interface EstadoGlobo {
  ancho: number;
  globo: Globo;
  jugadores: [Personaje, Personaje];
  botes: number;
  tocoSuelo: boolean;
  tiempoMs: number;
  golpeFx: { x: number; y: number; edadMs: number } | null;
}

export function anchoDeMundo(aspecto: number | undefined): number {
  if (aspecto === undefined || !Number.isFinite(aspecto) || aspecto <= 0) return 1.6;
  return Math.min(2, Math.max(1, aspecto));
}

export function centroCuerpo(p: { x: number; y: number }): { x: number; y: number } {
  return { x: p.x, y: p.y - ALTURA_FIGURA * 0.65 };
}

const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));

function rango(ancho: number, zona: 1 | 2): [number, number] {
  return zona === 1 ? [MARGEN, ancho / 2 - MARGEN] : [ancho / 2 + MARGEN, ancho - MARGEN];
}

function personajeInicial(x: number): Personaje {
  return {
    x,
    y: SUELO_Y,
    vx: 0,
    vy: 0,
    enSuelo: true,
    saltoExtraUsado: false,
    objetivoX: null,
    mira: 1,
    aplastado: 0,
    tGolpeMs: 1e9,
    enfriamientoMs: 0,
  };
}

/** Tiempo (s) hasta tocar el suelo desde y con velocidad vy. */
function tiempoHastaSuelo(y: number, vy: number): number {
  const d = Math.max(0, SUELO_Y - y);
  return (-vy + Math.sqrt(vy * vy + 2 * G_PERSONAJE * d)) / G_PERSONAJE;
}

function aplicarToque(p: Personaje, zona: 1 | 2, ancho: number, xRel: number): Personaje {
  const [lo, hi] = rango(ancho, zona);
  // El punto tocado es el punto del mundo (la mitad de pantalla = la mitad del mundo).
  const rel = Number.isFinite(xRel) ? clamp(xRel, 0, 1) : 0.5;
  const objetivoX = clamp((zona === 1 ? 0 : ancho / 2) + rel * (ancho / 2), lo, hi);
  if (p.enSuelo) {
    return {
      ...p,
      objetivoX,
      enSuelo: false,
      vy: -V_SALTO,
      vx: clamp((objetivoX - p.x) / T_VUELO, -VX_MAX, VX_MAX),
      saltoExtraUsado: false,
    };
  }
  // El extra no se acepta en los primeros 150 ms del salto: un doble toque
  // rápido solo reajusta el rumbo y no gasta el salto sin efecto.
  const resto0 = Math.max(0.2, tiempoHastaSuelo(p.y, p.vy));
  if (p.saltoExtraUsado || p.vy < -V_SALTO + G_PERSONAJE * 0.15) {
    return { ...p, objetivoX, vx: clamp((objetivoX - p.x) / resto0, -VX_MAX, VX_MAX) };
  }
  const vy = Math.min(p.vy, -V_SALTO_EXTRA);
  const resto = Math.max(0.2, tiempoHastaSuelo(p.y, vy));
  return {
    ...p,
    objetivoX,
    vy,
    vx: clamp((objetivoX - p.x) / resto, -VX_MAX, VX_MAX),
    saltoExtraUsado: true,
  };
}

function moverPersonaje(p: Personaje, zona: 1 | 2, ancho: number, dt: number): Personaje {
  const [lo, hi] = rango(ancho, zona);
  const dtMs = dt * 1000;
  let n: Personaje = {
    ...p,
    tGolpeMs: p.tGolpeMs + dtMs,
    enfriamientoMs: Math.max(0, p.enfriamientoMs - dtMs),
    aplastado: Math.max(0, p.aplastado - DECAIMIENTO_APLASTADO * dt),
  };
  if (!n.enSuelo) {
    const vy = n.vy + G_PERSONAJE * dt;
    let x = n.x + n.vx * dt;
    let vx = n.vx;
    // Se encaja en el objetivo solo si se cruzó de verdad en este paso.
    if (n.objetivoX !== null && vx !== 0 && (n.objetivoX - n.x) * (n.objetivoX - x) <= 0) {
      x = n.objetivoX;
      vx = 0;
    }
    x = clamp(x, lo, hi);
    const y = n.y + vy * dt;
    n = { ...n, x, vx, vy, y };
    if (n.y >= SUELO_Y) {
      const resto = n.objetivoX !== null ? n.objetivoX - n.x : 0;
      const corre = Math.abs(resto) > 0.05;
      n = {
        ...n,
        y: SUELO_Y,
        enSuelo: true,
        aplastado: Math.min(1, Math.abs(vy) / 2.5),
        vy: 0,
        saltoExtraUsado: false,
        vx: corre ? Math.sign(resto) * V_CARRERA : 0,
        objetivoX: corre ? n.objetivoX : null,
      };
    }
  } else if (n.vx !== 0 && n.objetivoX !== null) {
    const resto = n.objetivoX - n.x;
    if (Math.abs(resto) <= 0.05) {
      n = { ...n, vx: 0, objetivoX: null };
    } else {
      n = { ...n, x: clamp(n.x + Math.sign(resto) * V_CARRERA * dt, lo, hi), vx: Math.sign(resto) * V_CARRERA };
    }
  }
  if (Math.abs(n.vx) > 0.05) n = { ...n, mira: n.vx > 0 ? 1 : -1 };
  return n;
}

export const motorGlobo: MotorSimultaneo<EstadoGlobo> = {
  crear(semilla: number, contexto?: ContextoJuego): EstadoGlobo {
    const ancho = anchoDeMundo(contexto?.aspecto);
    const azar = crearAzar(semilla);
    return {
      ancho,
      globo: {
        x: ancho * (0.4 + 0.2 * azar()),
        y: 0.25,
        vx: (azar() - 0.5) * 0.2,
        vy: 0,
        aplastado: 0,
      },
      jugadores: [personajeInicial(ancho / 4), personajeInicial((3 * ancho) / 4)],
      botes: 0,
      tocoSuelo: false,
      tiempoMs: 0,
      golpeFx: null,
    };
  },

  paso(e, dtMs, entradas) {
    if (e.tocoSuelo) return e;
    const dt = dtMs / 1000;
    const ancho = e.ancho;

    // 1. Entradas
    let jugadores: [Personaje, Personaje] = [e.jugadores[0], e.jugadores[1]];
    for (const entrada of entradas) {
      if (entrada.tipo !== 'abajo') continue;
      const i = entrada.zona - 1;
      jugadores[i] = aplicarToque(jugadores[i], entrada.zona, ancho, entrada.x);
    }

    // 2. Monigotes
    jugadores = [moverPersonaje(jugadores[0], 1, ancho, dt), moverPersonaje(jugadores[1], 2, ancho, dt)];

    // 3. Globo
    let g: Globo = {
      ...e.globo,
      vy: e.globo.vy + G_GLOBO * dt,
      aplastado: Math.max(0, e.globo.aplastado - 4 * dt),
    };
    g = { ...g, x: g.x + g.vx * dt, y: g.y + g.vy * dt };

    // 4. Paredes y techo
    if (g.x < RADIO_GLOBO) g = { ...g, x: RADIO_GLOBO, vx: Math.abs(g.vx) };
    if (g.x > ancho - RADIO_GLOBO) g = { ...g, x: ancho - RADIO_GLOBO, vx: -Math.abs(g.vx) };
    if (g.y < RADIO_GLOBO) g = { ...g, y: RADIO_GLOBO, vy: Math.abs(g.vy) * 0.5 };

    // 5. Golpe (un solo golpe por paso; se evalúa primero el monigote 1)
    let botes = e.botes;
    let golpeFx = e.golpeFx ? { ...e.golpeFx, edadMs: e.golpeFx.edadMs + dtMs } : null;
    if (golpeFx && golpeFx.edadMs >= MS_FX) golpeFx = null;
    for (let i = 0; i < 2; i++) {
      const p = jugadores[i];
      const c = centroCuerpo(p);
      const dx = g.x - c.x;
      const dist = Math.hypot(dx, g.y - c.y);
      if (dist < RADIO_GLOBO + RADIO_CUERPO && p.enfriamientoMs === 0 && g.vy >= -0.1) {
        const zona = (i + 1) as 1 | 2;
        const objetivoCompanero = zona === 1 ? 0.75 * ancho : 0.25 * ancho;
        const vy = -Math.min(IMPULSO_BOTE + 0.3 * Math.max(0, -p.vy), IMPULSO_MAX);
        const vx = clamp(dx * 4 + (objetivoCompanero - g.x) * 0.2, -0.9, 0.9);
        g = { ...g, vx, vy, aplastado: 1 };
        jugadores[i] = { ...p, tGolpeMs: 0, enfriamientoMs: ENFRIAMIENTO_BOTE_MS };
        botes += 1;
        golpeFx = { x: g.x, y: g.y, edadMs: 0 };
        break;
      }
    }

    // 6. Suelo
    let tocoSuelo = false;
    if (g.y + RADIO_GLOBO >= SUELO_Y) {
      g = { ...g, y: SUELO_Y - RADIO_GLOBO };
      tocoSuelo = true;
    }

    return { ...e, globo: g, jugadores, botes, tocoSuelo, tiempoMs: e.tiempoMs + dtMs, golpeFx };
  },

  terminado: e => e.tocoSuelo,
  puntaje: e => e.botes,
};
