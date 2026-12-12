// Globo al aire (cooperativo): los dos niños mantienen un globo en el aire.
// Cada uno bota el globo tocando SU mitad cuando el globo está en ella; cada
// bote lo empuja hacia la mitad del otro. Mundo normalizado: x e y en 0..1,
// y = 1 es el suelo. Motor puro y determinista.

import type { MotorSimultaneo } from '../../lib/sesionSimultanea';

/** Unidades de mundo por segundo². Valores a afinar jugando con niños. */
export const GRAVEDAD = 0.6;
export const IMPULSO_BOTE = 0.7;
export const RADIO = 0.06;
/** Cuánto del camino hacia el centro de la otra mitad se convierte en velocidad lateral. */
const EMPUJE_LATERAL = 0.6;

export interface EstadoGlobo {
  x: number;
  y: number;
  vx: number;
  vy: number;
  botes: number;
  tocoSuelo: boolean;
  tiempoMs: number;
  /** Por zona (índice 0 = zona 1): ¿puede volver a botar? Evita inflar botes. */
  puedeBotar: [boolean, boolean];
}

// mulberry32: RNG pequeño con semilla; solo se usa al crear la partida.
function rng(semilla: number): () => number {
  let a = semilla >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const mitadDe = (x: number): 1 | 2 => (x < 0.5 ? 1 : 2);

export const motorGlobo: MotorSimultaneo<EstadoGlobo> = {
  crear(semilla) {
    const azar = rng(semilla);
    return {
      x: 0.3 + 0.4 * azar(),
      y: 0.35,
      vx: (azar() - 0.5) * 0.2,
      vy: 0,
      botes: 0,
      tocoSuelo: false,
      tiempoMs: 0,
      puedeBotar: [true, true],
    };
  },

  paso(e, dtMs, entradas) {
    if (e.tocoSuelo) return e;
    const dt = dtMs / 1000;
    let { x, y, vx, vy, botes } = e;
    const puedeBotar: [boolean, boolean] = [e.puedeBotar[0], e.puedeBotar[1]];

    // Entradas primero, sobre la posición de antes de moverse. Un bote exige
    // que el globo esté en la mitad de esa zona y que la zona no haya botado
    // ya sin que el globo cambie de mitad o empiece a caer.
    for (const entrada of entradas) {
      if (entrada.tipo !== 'abajo') continue;
      const zona = entrada.zona;
      if (mitadDe(x) !== zona || !puedeBotar[zona - 1]) continue;
      vy = -IMPULSO_BOTE;
      vx = ((zona === 1 ? 0.75 : 0.25) - x) * EMPUJE_LATERAL;
      botes += 1;
      puedeBotar[zona - 1] = false;
    }

    vy += GRAVEDAD * dt;
    y += vy * dt;
    x += vx * dt;

    if (x < RADIO) {
      x = RADIO;
      vx = Math.abs(vx);
    } else if (x > 1 - RADIO) {
      x = 1 - RADIO;
      vx = -Math.abs(vx);
    }
    if (y < RADIO) {
      y = RADIO;
      vy = Math.abs(vy) * 0.5;
    }

    for (const zona of [1, 2] as const) {
      if (vy > 0 || mitadDe(x) !== zona) puedeBotar[zona - 1] = true;
    }

    return {
      x,
      y,
      vx,
      vy,
      botes,
      tocoSuelo: y >= 1 - RADIO,
      tiempoMs: e.tiempoMs + dtMs,
      puedeBotar,
    };
  },

  terminado: e => e.tocoSuelo,
  puntaje: e => e.botes,
};
