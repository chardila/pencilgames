import { describe, expect, it } from 'vitest';
import { calcularPose } from '../../lib/figuraLapiz';
import type { EntradaZona } from '../../lib/zonas';
import {
  ALTURA_FIGURA,
  ENFRIAMIENTO_BOTE_MS,
  MARGEN,
  RADIO_CUERPO,
  RADIO_GLOBO,
  SUELO_Y,
  V_SALTO,
  V_SALTO_EXTRA,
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

describe('salto y movimiento', () => {
  it('un toque de la zona 1 lanza al monigote 1 hacia el x tocado sin mover al 2', () => {
    const e0 = nuevo();
    const e = avanzar(e0, 3, [toque(1, 1)]);
    expect(e.jugadores[0].enSuelo).toBe(false);
    expect(e.jugadores[0].vy).toBeLessThan(0);
    expect(e.jugadores[0].x).toBeGreaterThan(e0.jugadores[0].x);
    expect(e.jugadores[1].x).toBe(e0.jugadores[1].x);
    expect(e.jugadores[1].enSuelo).toBe(true);
  });

  it('aterriza entre los pasos 45 y 55 (≈ 0.8 s)', () => {
    let e = avanzar(nuevo(), 1, [toque(1)]);
    let pasos = 1;
    while (!e.jugadores[0].enSuelo && pasos < 200) {
      e = avanzar(e, 1);
      pasos++;
    }
    expect(pasos).toBeGreaterThanOrEqual(45);
    expect(pasos).toBeLessThanOrEqual(55);
  });

  it('cada monigote queda en su mitad aunque se toque en x = 0 o 1', () => {
    for (const x of [0, 1]) {
      let e = nuevo();
      e = avanzar(e, 1, [toque(1, x), toque(2, x)]);
      for (let i = 0; i < 120; i++) {
        e = motorGlobo.paso(e, DT, []);
        if (e.tocoSuelo) e = { ...e, tocoSuelo: false, globo: { ...e.globo, y: 0.3, vy: 0 } };
        expect(e.jugadores[0].x).toBeGreaterThanOrEqual(MARGEN - 1e-9);
        expect(e.jugadores[0].x).toBeLessThanOrEqual(A / 2 - MARGEN + 1e-9);
        expect(e.jugadores[1].x).toBeGreaterThanOrEqual(A / 2 + MARGEN - 1e-9);
        expect(e.jugadores[1].x).toBeLessThanOrEqual(A - MARGEN + 1e-9);
      }
    }
  });

  it('en el aire hay un salto extra (ya cayendo) y un tercer toque solo cambia el objetivo', () => {
    let e = avanzar(nuevo(), 30, [toque(1, 0.2)]);
    expect(e.jugadores[0].vy).toBeGreaterThan(0);
    e = avanzar(e, 1, [toque(1, 0.5)]);
    expect(e.jugadores[0].saltoExtraUsado).toBe(true);
    expect(e.jugadores[0].vy).toBeLessThan(-1);
    e = avanzar(e, 5);
    const vy3 = e.jugadores[0].vy;
    const e3 = avanzar(e, 1, [toque(1, 0.9)]);
    expect(e3.jugadores[0].vy).toBeCloseTo(vy3 + 3.5 * (DT / 1000), 5);
    expect(e3.jugadores[0].objetivoX).not.toBe(e.jugadores[0].objetivoX);
  });

  it('un tercer toque al lado contrario no teletransporta al monigote', () => {
    let e = avanzar(nuevo(), 40, [toque(1, 1)]);
    e = avanzar(e, 1, [toque(1, 0.95)]);
    for (let i = 0; i < 40 && !e.jugadores[0].enSuelo; i++) {
      const antes = e.jugadores[0].x;
      e = motorGlobo.paso({ ...e, globo: { ...e.globo, y: 0.3, vy: 0 } }, DT, i === 0 ? [toque(1, 0)] : []);
      expect(Math.abs(e.jugadores[0].x - antes)).toBeLessThanOrEqual(1.3 * (DT / 1000) + 1e-9);
    }
  });

  it('dos toques casi a la vez no gastan el salto extra sin efecto', () => {
    const e = avanzar(nuevo(), 1, [toque(1, 0.3), toque(1, 0.6)]);
    expect(e.jugadores[0].saltoExtraUsado).toBe(false);
    const alto = avanzar(nuevo(), 1, [toque(1)]);
    expect(e.jugadores[0].vy).toBeCloseTo(alto.jugadores[0].vy, 5);
  });

  it('el punto tocado coincide con el dibujado: tocar encima del monigote salta en vertical', () => {
    const p = { x: 0.1 };
    const e = avanzar(armar({ x: 1.2, y: 0.3 }, p), 1, [toque(1, 0.1 / (A / 2))]);
    expect(e.jugadores[0].objetivoX).toBeCloseTo(0.1, 5);
    const e2 = avanzar(armar({ x: 0.4, y: 0.3 }, {}, { x: 1.3 }), 1, [toque(2, (1.3 - A / 2) / (A / 2))]);
    expect(e2.jugadores[1].objetivoX).toBeCloseTo(1.3, 5);
  });

  it('un toque extra inmediato (subiendo) no reduce la velocidad de subida', () => {
    let e = avanzar(nuevo(), 1, [toque(1)]);
    const vy = e.jugadores[0].vy;
    expect(vy).toBeLessThan(-V_SALTO_EXTRA);
    e = avanzar(e, 1, [toque(1)]);
    expect(e.jugadores[0].vy).toBeLessThanOrEqual(vy + 0.1);
  });

  it('tras aterrizar lejos del objetivo corre hasta él y se detiene', () => {
    let e = avanzar(nuevo(), 1, [toque(1, 1)]);
    for (let i = 0; i < 400; i++) e = motorGlobo.paso({ ...e, globo: { ...e.globo, y: 0.3, vy: 0 } }, DT, []);
    const j = e.jugadores[0];
    expect(j.enSuelo).toBe(true);
    expect(j.vx).toBe(0);
    expect(Math.abs(j.x - (A / 2 - MARGEN))).toBeLessThan(0.06);
  });

  it('aplastado al aterrizar y decae a 0 en menos de 0.5 s', () => {
    let e = avanzar(nuevo(), 1, [toque(1)]);
    while (!e.jugadores[0].enSuelo) e = motorGlobo.paso({ ...e, globo: { ...e.globo, y: 0.3, vy: 0 } }, DT, []);
    expect(e.jugadores[0].aplastado).toBeGreaterThan(0);
    e = avanzar({ ...e, globo: { ...e.globo, y: 0.3, vy: 0 } }, 31);
    expect(e.jugadores[0].aplastado).toBe(0);
  });
});

describe('golpe', () => {
  it('globo cayendo sobre el cuerpo: bote, sube y activa la pose de golpe', () => {
    const base = nuevo();
    const e = avanzar(armar(globoSobre(base.jugadores[0])), 1);
    expect(e.botes).toBe(1);
    expect(e.globo.vy).toBeLessThan(0);
    expect(e.jugadores[0].tGolpeMs).toBe(0);
    expect(e.golpeFx).not.toBeNull();
    expect(motorGlobo.puntaje(e)).toBe(1);
  });

  it('globo lejos del cuerpo: sin golpe; y sin saltar no se golpea un globo alto', () => {
    expect(avanzar(armar({ x: 0.4, y: 0.3 }), 1).botes).toBe(0);
    expect(avanzar(armar({ x: nuevo().jugadores[0].x, y: 0.2 }), 10).botes).toBe(0);
  });

  it('un bote desde el monigote parado, cayendo desde arriba, no se acerca al techo', () => {
    const j = nuevo().jugadores[0];
    let e = armar({ x: j.x, y: 0.2 });
    for (let i = 0; i < 200 && e.botes === 0; i++) e = motorGlobo.paso(e, DT, []);
    expect(e.botes).toBe(1);
    let minY = e.globo.y;
    for (let i = 0; i < 120 && e.globo.vy < 0; i++) {
      e = motorGlobo.paso(e, DT, []);
      minY = Math.min(minY, e.globo.y);
    }
    expect(minY).toBeGreaterThan(0.15);
  });

  it('la cabeza de la pose parada cae dentro del círculo de golpe', () => {
    const j = nuevo().jugadores[0];
    const pose = calcularPose(j, 0);
    const c = centroCuerpo(j);
    const cabezaY = j.y + pose.cabeza.y * ALTURA_FIGURA;
    expect(Math.abs(cabezaY - c.y)).toBeLessThan(RADIO_CUERPO);
  });

  it('dentro del enfriamiento un segundo contacto no cuenta', () => {
    const j = nuevo().jugadores[0];
    const e = avanzar(armar(globoSobre(j), { enfriamientoMs: ENFRIAMIENTO_BOTE_MS }), 1);
    expect(e.botes).toBe(0);
  });

  it('un globo que sube no se golpea de nuevo', () => {
    const j = nuevo().jugadores[0];
    const e = avanzar(armar({ ...globoSobre(j), vy: -0.5 }), 1);
    expect(e.botes).toBe(0);
  });

  it('el lado del cuerpo decide el rumbo y la ayuda inclina hacia el compañero', () => {
    const j = nuevo().jugadores[0];
    const izq = avanzar(armar(globoSobre(j, -0.1, -0.08)), 1);
    const der = avanzar(armar(globoSobre(j, 0.1, -0.08)), 1);
    expect(izq.globo.vx).toBeLessThan(0);
    expect(der.globo.vx).toBeGreaterThan(0);
    const centro = avanzar(armar(globoSobre(j, 0, -0.08)), 1);
    expect(centro.globo.vx).toBeGreaterThan(0); // zona 1 → hacia la mitad derecha
  });

  it('los dos monigotes sobre el globo en el mismo paso: un solo bote, gana el 1', () => {
    const e0 = nuevo();
    const p1 = { x: A / 2 - MARGEN };
    const p2 = { x: A / 2 + MARGEN };
    const c = centroCuerpo({ ...e0.jugadores[0], ...p1 });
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
    // monigotes lejos del globo: se quitan del medio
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
