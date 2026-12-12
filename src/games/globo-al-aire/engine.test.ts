import { describe, expect, it } from 'vitest';
import type { EntradaZona } from '../../lib/zonas';
import { IMPULSO_BOTE, RADIO, motorGlobo, type EstadoGlobo } from './engine';

const DT = 16;
const toque = (zona: 1 | 2): EntradaZona => ({ zona, tipo: 'abajo', x: 0.5, y: 0.5 });

/** Globo en un punto concreto, quieto, listo para recibir toques. */
function globoEn(x: number, y: number): EstadoGlobo {
  return { ...motorGlobo.crear(1), x, y, vx: 0, vy: 0 };
}

function avanzar(e: EstadoGlobo, pasos: number): EstadoGlobo {
  for (let i = 0; i < pasos; i++) e = motorGlobo.paso(e, DT, []);
  return e;
}

describe('motorGlobo', () => {
  it('crear: sin botes, en el aire y dentro del mundo', () => {
    const e = motorGlobo.crear(1);
    expect(e.botes).toBe(0);
    expect(e.tocoSuelo).toBe(false);
    expect(e.x).toBeGreaterThan(0);
    expect(e.x).toBeLessThan(1);
    expect(motorGlobo.terminado(e)).toBe(false);
  });

  it('la semilla solo decide la posición y el empuje lateral iniciales', () => {
    expect(motorGlobo.crear(1)).toEqual(motorGlobo.crear(1));
    expect(motorGlobo.crear(1).x).not.toBe(motorGlobo.crear(2).x);
  });

  it('sin entradas el globo cae, toca el suelo y la partida termina', () => {
    let e = motorGlobo.crear(1);
    for (let i = 0; i < 600 && !motorGlobo.terminado(e); i++) e = motorGlobo.paso(e, DT, []);
    expect(motorGlobo.terminado(e)).toBe(true);
    expect(e.tocoSuelo).toBe(true);
    expect(motorGlobo.puntaje(e)).toBe(0);
  });

  it('un toque de la zona correcta, con el globo en esa mitad, lo hace subir y suma un bote', () => {
    const e = motorGlobo.paso(globoEn(0.25, 0.5), DT, [toque(1)]);
    expect(e.botes).toBe(1);
    expect(e.vy).toBeLessThan(0);
    expect(motorGlobo.puntaje(e)).toBe(1);
  });

  it('el bote fija la velocidad vertical (no la suma): dos globos con distinta velocidad previa suben igual', () => {
    const a = motorGlobo.paso({ ...globoEn(0.25, 0.5), vy: 0.4 }, DT, [toque(1)]);
    const b = motorGlobo.paso({ ...globoEn(0.25, 0.5), vy: 0.0 }, DT, [toque(1)]);
    expect(a.vy).toBeCloseTo(b.vy, 10);
    expect(a.vy).toBeLessThanOrEqual(-IMPULSO_BOTE + 0.05);
  });

  it('un toque de la zona equivocada no hace nada salvo la gravedad', () => {
    const sinToque = motorGlobo.paso(globoEn(0.25, 0.5), DT, []);
    const conToque = motorGlobo.paso(globoEn(0.25, 0.5), DT, [toque(2)]);
    expect(conToque).toEqual(sinToque);
    expect(conToque.botes).toBe(0);
  });

  it('el bote empuja el globo hacia la otra mitad', () => {
    const desde1 = motorGlobo.paso(globoEn(0.25, 0.5), DT, [toque(1)]);
    const desde2 = motorGlobo.paso(globoEn(0.75, 0.5), DT, [toque(2)]);
    expect(desde1.vx).toBeGreaterThan(0);
    expect(desde2.vx).toBeLessThan(0);
  });

  it('dos toques de zonas distintas en el mismo paso, con el globo en una sola mitad, cuentan un bote', () => {
    const e = motorGlobo.paso(globoEn(0.25, 0.5), DT, [toque(1), toque(2)]);
    expect(e.botes).toBe(1);
  });

  it('dos toques de la misma zona en el mismo paso cuentan un bote', () => {
    const e = motorGlobo.paso(globoEn(0.25, 0.5), DT, [toque(1), toque(1)]);
    expect(e.botes).toBe(1);
  });

  it('dos toques de la misma zona en pasos seguidos cuentan un bote', () => {
    let e = motorGlobo.paso(globoEn(0.25, 0.5), DT, [toque(1)]);
    e = motorGlobo.paso(e, DT, [toque(1)]);
    expect(e.botes).toBe(1);
  });

  it('el juego es de a dos: tras el bote del niño 1, el niño 2 bota cuando el globo llega a su mitad', () => {
    let e = motorGlobo.paso(globoEn(0.25, 0.5), DT, [toque(1)]);
    let guardia = 0;
    while (e.x < 0.5 && guardia++ < 300) e = motorGlobo.paso(e, DT, []);
    expect(e.tocoSuelo).toBe(false);
    expect(e.x).toBeGreaterThanOrEqual(0.5);
    e = motorGlobo.paso(e, DT, [toque(2)]);
    expect(e.botes).toBe(2);
  });

  it('una zona puede volver a botar cuando el globo empieza a caer en su mitad', () => {
    let e = motorGlobo.paso({ ...globoEn(0.3, 0.5) }, DT, [toque(1)]);
    // Aislar la mitad: sin empuje lateral, el globo sube y empieza a caer sobre la mitad 1.
    e = { ...e, vx: 0 };
    let guardia = 0;
    while (e.vy <= 0 && guardia++ < 300) e = motorGlobo.paso(e, DT, []);
    expect(e.vy).toBeGreaterThan(0);
    e = motorGlobo.paso(e, DT, [toque(1)]);
    expect(e.botes).toBe(2);
  });

  it('el globo nunca sale del mundo: x en [0,1] e y ≥ RADIO, tocando sin parar', () => {
    for (const semilla of [1, 2, 3, 4, 5]) {
      let e = motorGlobo.crear(semilla);
      for (let i = 0; i < 1500 && !motorGlobo.terminado(e); i++) {
        e = motorGlobo.paso(e, DT, [toque(1), toque(2)]);
        expect(e.x).toBeGreaterThanOrEqual(0);
        expect(e.x).toBeLessThanOrEqual(1);
        expect(e.y).toBeGreaterThanOrEqual(RADIO);
      }
    }
  });

  it('el techo es sólido: un globo muy rápido hacia arriba no lo atraviesa', () => {
    const e = motorGlobo.paso({ ...globoEn(0.5, RADIO + 0.01), vy: -3 }, DT, []);
    expect(e.y).toBeGreaterThanOrEqual(RADIO);
    expect(e.vy).toBeGreaterThanOrEqual(0);
  });

  it('rebota en las paredes laterales', () => {
    const e = motorGlobo.paso({ ...globoEn(0.99, 0.5), vx: 2 }, DT, []);
    expect(e.x).toBeLessThanOrEqual(1);
    expect(e.vx).toBeLessThan(0);
  });

  it('determinismo: misma semilla y mismas entradas dan el mismo estado', () => {
    const correr = () => {
      let e = motorGlobo.crear(7);
      for (let i = 0; i < 200 && !motorGlobo.terminado(e); i++) {
        e = motorGlobo.paso(e, DT, i % 40 === 0 ? [toque(1), toque(2)] : []);
      }
      return e;
    };
    expect(correr()).toEqual(correr());
  });

  it('paso no muta el estado de entrada', () => {
    const e = motorGlobo.crear(3);
    Object.freeze(e);
    Object.freeze(e.puedeBotar);
    expect(() => motorGlobo.paso(e, DT, [toque(1), toque(2)])).not.toThrow();
  });

  it('avanza el tiempo de partida', () => {
    expect(avanzar(motorGlobo.crear(1), 10).tiempoMs).toBe(10 * DT);
  });
});
