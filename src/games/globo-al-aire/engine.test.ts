import { describe, expect, it } from 'vitest';
import { calcularPose } from '../../lib/figuraLapiz';
import type { EntradaZona } from '../../lib/zonas';
import {
  ALTURA_FIGURA,
  ENFRIAMIENTO_BOTE_MS,
  G_PERSONAJE,
  MARGEN,
  RADIO_CUERPO,
  RADIO_GLOBO,
  SUELO_Y,
  V_SALTO,
  V_SALTO_EXTRA,
  V_SEGUIR,
  anchoDeMundo,
  centroCuerpo,
  motorGlobo,
  type EstadoGlobo,
  type Personaje,
} from './engine';

const DT = 16;
const A = 1.6;
const toque = (zona: 1 | 2, x = 0.5): EntradaZona => ({ zona, tipo: 'abajo', x, y: 0.5 });

const nuevo = (semilla = 1): EstadoGlobo => motorGlobo.crear(semilla, { aspecto: A });

function avanzar(e: EstadoGlobo, pasos: number, entradas: EntradaZona[] = []): EstadoGlobo {
  for (let i = 0; i < pasos; i++) e = motorGlobo.paso(e, DT, i === 0 ? entradas : []);
  return e;
}

/** Avanza con el globo sostenido (no cae ni se mueve) para aislar a los monigotes. */
function correr(e: EstadoGlobo, pasos: number, entradas: EntradaZona[] = []): EstadoGlobo {
  const g = e.globo;
  for (let i = 0; i < pasos; i++) {
    e = motorGlobo.paso({ ...e, globo: { ...e.globo, x: g.x, y: g.y, vx: 0, vy: 0 } }, DT, i === 0 ? entradas : []);
  }
  return e;
}

/** Un monigote 1 a media subida de un salto. */
const enAire = (): Personaje => ({ ...nuevo().jugadores[0], enSuelo: false, y: SUELO_Y - 0.28, vy: -1.3 });

/** Estado con el globo en un punto, quieto, y los monigotes donde se pidan. */
function armar(
  globo: Partial<EstadoGlobo['globo']>,
  p1: Partial<Personaje> = {},
  p2: Partial<Personaje> = {}
): EstadoGlobo {
  const e = nuevo();
  return {
    ...e,
    globo: { ...e.globo, vx: 0, vy: 0, ...globo },
    jugadores: [
      { ...e.jugadores[0], ...p1 },
      { ...e.jugadores[1], ...p2 },
    ],
  };
}

/** Globo justo sobre el cuerpo del monigote 1, cayendo, a punto de golpear. */
function globoSobre(p: Personaje, dx = 0, dy = -0.1): Partial<EstadoGlobo['globo']> {
  const c = centroCuerpo(p);
  return { x: c.x + dx, y: c.y + dy, vy: 0.3 };
}

describe('anchoDeMundo', () => {
  it('recorta a [1, 2], usa 1.6 sin dato y no devuelve NaN', () => {
    expect(anchoDeMundo(0.5)).toBe(1);
    expect(anchoDeMundo(3)).toBe(2);
    expect(anchoDeMundo(1.3)).toBe(1.3);
    expect(anchoDeMundo(undefined)).toBe(1.6);
    for (const raro of [NaN, Infinity, -Infinity, 0, -2]) {
      expect(Number.isFinite(anchoDeMundo(raro))).toBe(true);
    }
  });
});

describe('crear', () => {
  it('usa el aspecto, deja a cada monigote en su mitad y sin botes', () => {
    const e = motorGlobo.crear(1, { aspecto: 1.5 });
    expect(e.ancho).toBe(1.5);
    expect(e.botes).toBe(0);
    expect(e.jugadores[0].x).toBeLessThan(0.75);
    expect(e.jugadores[1].x).toBeGreaterThan(0.75);
    for (const j of e.jugadores) {
      expect(j.enSuelo).toBe(true);
      expect(j.y).toBe(SUELO_Y);
    }
    expect(motorGlobo.crear(1).ancho).toBe(1.6);
    expect(motorGlobo.terminado(e)).toBe(false);
  });

  it('la semilla solo decide la posición y el empuje del globo; tGolpeMs inicial no activa la pose de golpe', () => {
    expect(motorGlobo.crear(1)).toEqual(motorGlobo.crear(1));
    expect(motorGlobo.crear(1).globo.x).not.toBe(motorGlobo.crear(2).globo.x);
    expect(motorGlobo.crear(1).jugadores[0].tGolpeMs).toBeGreaterThan(1000);
  });
});

describe('salto', () => {
  it('el toque salta y su x no importa', () => {
    const a = avanzar(nuevo(), 5, [toque(1, 0)]);
    const b = avanzar(nuevo(), 5, [toque(1, 1)]);
    expect(a.jugadores).toEqual(b.jugadores);
    expect(a.jugadores[0].enSuelo).toBe(false);
    expect(a.jugadores[0].vy).toBeLessThan(0);
    expect(a.jugadores[1].enSuelo).toBe(true);
  });

  it('aterriza entre los pasos 45 y 55 (≈ 0.8 s)', () => {
    let e = correr(nuevo(), 1, [toque(1)]);
    let pasos = 1;
    while (!e.jugadores[0].enSuelo && pasos < 200) {
      e = correr(e, 1);
      pasos++;
    }
    expect(pasos).toBeGreaterThanOrEqual(45);
    expect(pasos).toBeLessThanOrEqual(55);
  });

  it('un doble toque rápido no gasta el salto extra', () => {
    const e = avanzar(nuevo(), 1, [toque(1), toque(1)]);
    expect(e.jugadores[0].saltoExtraUsado).toBe(false);
    expect(e.jugadores[0].vy).toBeCloseTo(avanzar(nuevo(), 1, [toque(1)]).jugadores[0].vy, 5);
  });

  it('pasados 150 ms un segundo toque da el salto extra y un tercero no hace nada', () => {
    let e = correr(nuevo(), 30, [toque(1)]);
    expect(e.jugadores[0].vy).toBeGreaterThan(0);
    e = correr(e, 1, [toque(1)]);
    expect(e.jugadores[0].saltoExtraUsado).toBe(true);
    expect(e.jugadores[0].vy).toBeLessThanOrEqual(-V_SALTO_EXTRA + (G_PERSONAJE * DT) / 1000 + 1e-9);
    e = correr(e, 5);
    const vy = e.jugadores[0].vy;
    const e3 = correr(e, 1, [toque(1)]);
    expect(e3.jugadores[0].vy).toBeCloseTo(vy + (G_PERSONAJE * DT) / 1000, 5);
  });

  it('un toque extra inmediato (subiendo) no reduce la velocidad de subida', () => {
    let e = correr(nuevo(), 1, [toque(1)]);
    const vy = e.jugadores[0].vy;
    expect(vy).toBeLessThan(-V_SALTO_EXTRA);
    e = correr(e, 1, [toque(1)]);
    expect(e.jugadores[0].vy).toBeLessThanOrEqual(vy + 0.1);
  });

  it('aplastado al aterrizar y decae a 0 en menos de 0.5 s', () => {
    let e = correr(nuevo(), 1, [toque(1)]);
    while (!e.jugadores[0].enSuelo) e = correr(e, 1);
    expect(e.jugadores[0].aplastado).toBeGreaterThan(0);
    e = correr(e, 31);
    expect(e.jugadores[0].aplastado).toBe(0);
  });

  it('alcance: un salto llega hasta y≈0.2 del globo; con el extra, a y≈0.18 sí', () => {
    const x = nuevo().jugadores[0].x;
    const base = armar({ x, y: 0.18 });
    expect(correr(base, 90, [toque(1)]).botes).toBe(0);
    let e = correr(base, 1, [toque(1)]);
    e = correr(e, 11);
    e = correr(e, 1, [toque(1)]);
    e = correr(e, 60);
    expect(e.botes).toBeGreaterThanOrEqual(1);
  });
});

describe('seguimiento del globo', () => {
  it('sigue al globo en su mitad y el otro se queda en su centro', () => {
    const e = correr(armar({ x: 0.6, y: 0.3 }), 120);
    expect(e.jugadores[0].x).toBeCloseTo(0.6, 1);
    expect(e.jugadores[1].x).toBeCloseTo((3 * A) / 4, 5);
  });

  it('con el globo en la otra mitad vuelve al centro de la suya', () => {
    const e = correr(armar({ x: 1.2, y: 0.3 }, { x: 0.6 }), 120);
    expect(e.jugadores[0].x).toBeCloseTo(A / 4, 1);
  });

  it('no se pasa, no vibra y nunca va más rápido que V_SEGUIR (con toques repetidos)', () => {
    let e = armar({ x: 0.62, y: 0.3 });
    for (let i = 0; i < 90; i++) {
      const antes = e.jugadores[0].x;
      e = correr(e, 1, i % 10 === 0 ? [toque(1, 0), toque(2, 1)] : []);
      expect(Math.abs(e.jugadores[0].x - antes)).toBeLessThanOrEqual(V_SEGUIR * (DT / 1000) + 1e-9);
    }
    expect(e.jugadores[0].x).toBeCloseTo(0.62, 3);
    expect(Math.abs(correr(e, 30).jugadores[0].x - e.jugadores[0].x)).toBeLessThan(1e-9);
  });

  it('globo justo en la línea central: lo sigue solo el 2 y el 1 espera en su borde', () => {
    const e = correr(armar({ x: A / 2, y: 0.3 }), 120);
    expect(e.jugadores[0].x).toBeCloseTo(A / 2 - MARGEN, 2);
    expect(e.jugadores[1].x).toBeCloseTo(A / 2 + MARGEN, 2);
  });

  it('globo cruzado por poco: el otro se queda junto a la línea, no huye al centro', () => {
    const e = correr(armar({ x: A / 2 + 0.05, y: 0.3 }), 120);
    expect(e.jugadores[0].x).toBeCloseTo(A / 2 - MARGEN, 2);
  });

  it('globo en la pared: llega a MARGEN y no sale de su mitad', () => {
    const e = correr(armar({ x: 0.05, y: 0.3 }), 120);
    expect(e.jugadores[0].x).toBeCloseTo(MARGEN, 2);
    expect(e.jugadores[0].x).toBeGreaterThanOrEqual(MARGEN - 1e-9);
  });

  it('aspecto mínimo y máximo: alcanza al globo sin NaN', () => {
    for (const aspecto of [1, 2]) {
      const e0 = motorGlobo.crear(1, { aspecto });
      const x = 0.3 * e0.ancho;
      const e = correr({ ...e0, globo: { ...e0.globo, x, y: 0.3 } }, 120);
      expect(e.jugadores[0].x).toBeCloseTo(x, 1);
      expect(Number.isFinite(e.jugadores[1].x)).toBe(true);
    }
  });
});

describe('golpe', () => {
  it('globo cayendo sobre el cuerpo de un monigote en el aire: bote, sube y activa la pose de golpe', () => {
    const p = enAire();
    const e = avanzar(armar(globoSobre(p), p), 1);
    expect(e.botes).toBe(1);
    expect(e.globo.vy).toBeLessThan(0);
    expect(e.jugadores[0].tGolpeMs).toBe(0);
    expect(e.golpeFx).not.toBeNull();
    expect(motorGlobo.puntaje(e)).toBe(1);
  });

  it('sin saltar no hay golpe: el globo atraviesa al monigote parado', () => {
    const j = nuevo().jugadores[0];
    const e = avanzar(armar(globoSobre(j)), 1);
    expect(e.botes).toBe(0);
    expect(e.globo.vy).toBeGreaterThan(0);
  });

  it('globo lejos del cuerpo: sin golpe', () => {
    expect(avanzar(armar({ x: 0.4, y: 0.75 }, enAire()), 1).botes).toBe(0);
  });

  it('el bote sube hasta cerca de Y_CIMA y nunca se pega al techo, golpeado a cualquier altura', () => {
    for (const [alto, dy] of [[0.28, -0.15], [0.28, 0.075], [0.4, -0.15]]) {
      const p = { ...enAire(), y: SUELO_Y - alto };
      let e = armar(globoSobre(p, 0, dy), p);
      e = motorGlobo.paso(e, DT, []);
      expect(e.botes).toBe(1);
      let minY = e.globo.y;
      for (let i = 0; i < 100 && e.globo.vy < 0 && e.botes === 1; i++) {
        e = motorGlobo.paso(e, DT, []);
        minY = Math.min(minY, e.globo.y);
      }
      expect(minY, `alto ${alto} dy ${dy}`).toBeGreaterThan(RADIO_GLOBO + 0.01);
    }
  });

  it('la cabeza de la pose parada cae dentro del círculo de golpe', () => {
    const j = nuevo().jugadores[0];
    const pose = calcularPose(j, 0);
    const c = centroCuerpo(j);
    const cabezaY = j.y + pose.cabeza.y * ALTURA_FIGURA;
    expect(Math.abs(cabezaY - c.y)).toBeLessThan(RADIO_CUERPO);
  });

  it('dentro del enfriamiento un segundo contacto no cuenta', () => {
    const p = { ...enAire(), enfriamientoMs: ENFRIAMIENTO_BOTE_MS };
    expect(avanzar(armar(globoSobre(p), p), 1).botes).toBe(0);
  });

  it('un globo que sube no se golpea de nuevo', () => {
    const p = enAire();
    expect(avanzar(armar({ ...globoSobre(p), vy: -0.5 }, p), 1).botes).toBe(0);
  });

  it('el lado del cuerpo decide el rumbo y la ayuda inclina hacia el compañero', () => {
    const p = enAire();
    const izq = avanzar(armar(globoSobre(p, -0.1, -0.08), p), 1);
    const der = avanzar(armar(globoSobre(p, 0.1, -0.08), p), 1);
    expect(izq.globo.vx).toBeLessThan(0);
    expect(der.globo.vx).toBeGreaterThan(0);
    const centro = avanzar(armar(globoSobre(p, 0, -0.08), p), 1);
    expect(centro.globo.vx).toBeGreaterThan(0); // zona 1 → hacia la mitad derecha
  });

  it('los dos monigotes en el aire sobre el globo en el mismo paso: un solo bote, gana el 1', () => {
    const p1 = { ...enAire(), x: A / 2 - MARGEN };
    const p2 = { ...enAire(), x: A / 2 + MARGEN };
    const c = centroCuerpo(p1);
    const e = avanzar(armar({ x: A / 2, y: c.y - 0.05, vy: 0.3 }, p1, p2), 1);
    expect(e.botes).toBe(1);
    expect(e.jugadores[0].tGolpeMs).toBe(0);
    expect(e.jugadores[1].tGolpeMs).toBeGreaterThan(0);
  });
});

describe('globo y fin de partida', () => {
  it('rebota en paredes y techo', () => {
    let e = armar({ x: 0.2, y: 0.3, vx: -3, vy: -3 });
    for (let i = 0; i < 20; i++) {
      e = motorGlobo.paso(e, DT, []);
      expect(e.globo.x).toBeGreaterThanOrEqual(RADIO_GLOBO - 1e-9);
      expect(e.globo.x).toBeLessThanOrEqual(A - RADIO_GLOBO + 1e-9);
      expect(e.globo.y).toBeGreaterThanOrEqual(RADIO_GLOBO - 1e-9);
    }
  });

  it('sin entradas el globo cae, la partida termina y el puntaje es 0', () => {
    let e = nuevo();
    // el globo cae en medio; el monigote parado bajo él no lo golpea
    e = { ...e, globo: { ...e.globo, x: A / 2, vx: 0 } };
    for (let i = 0; i < 600 && !motorGlobo.terminado(e); i++) e = motorGlobo.paso(e, DT, []);
    expect(motorGlobo.terminado(e)).toBe(true);
    expect(motorGlobo.puntaje(e)).toBe(0);
  });

  it('es determinista y no muta el estado de entrada', () => {
    const e = nuevo();
    const copia = JSON.stringify(e);
    const congelado = JSON.parse(copia) as EstadoGlobo;
    const prof = (o: object): void => {
      Object.freeze(o);
      for (const v of Object.values(o)) if (v && typeof v === 'object') prof(v);
    };
    prof(congelado);
    const a = motorGlobo.paso(congelado, DT, [toque(1), toque(2)]);
    const b = motorGlobo.paso(JSON.parse(copia), DT, [toque(1), toque(2)]);
    expect(a).toEqual(b);
    expect(JSON.stringify(e)).toBe(copia);
  });

  it('las entradas mueve y arriba se ignoran', () => {
    const e = nuevo();
    const r = motorGlobo.paso(e, DT, [
      { zona: 1, tipo: 'mueve', x: 0.5, y: 0.5 },
      { zona: 2, tipo: 'arriba', x: 0.5, y: 0.5 },
    ]);
    expect(r.jugadores[0].enSuelo).toBe(true);
    expect(r.jugadores[1].enSuelo).toBe(true);
  });
});

describe('constantes coherentes', () => {
  it('el salto alcanza al globo: pies a la cima del salto dejan el cuerpo por encima de la mitad', () => {
    const cima = (V_SALTO * V_SALTO) / (2 * 3.5);
    expect(cima).toBeGreaterThan(ALTURA_FIGURA * 0.8);
  });
});
