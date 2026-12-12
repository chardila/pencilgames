import { describe, expect, it } from 'vitest';
import type { EntradaZona } from '../../lib/zonas';
import {
  ATURDIMIENTO_MS,
  DURACION_MS,
  ENFRIAMIENTO_MS,
  MS_TROZO,
  motorLenadores,
  type EstadoLenadores,
  type Rama,
} from './engine';

const DT = 16;
const golpe = (zona: 1 | 2): EntradaZona => ({ zona, tipo: 'abajo', x: 0.5, y: 0.5 });

/** Tronco con los segmentos de abajo dados y el resto libre. */
function con(abajo: Rama[]): EstadoLenadores {
  const base = motorLenadores.crear(1);
  const resto = base.segmentos.slice(abajo.length).map(() => null);
  return { ...base, segmentos: [...abajo, ...resto].slice(0, base.segmentos.length) };
}

describe('motorLenadores', () => {
  it('crear: sin trozos, con tiempo completo, sin aturdidos y con tronco de sobra', () => {
    const e = motorLenadores.crear(1);
    expect(e.trozos).toBe(0);
    expect(e.tiempoRestanteMs).toBe(DURACION_MS);
    expect(e.aturdidoMs).toEqual([0, 0]);
    expect(e.segmentos.length).toBeGreaterThanOrEqual(8);
    expect(motorLenadores.terminado(e)).toBe(false);
  });

  it('un golpe con el segmento libre corta un trozo y el tronco mantiene su longitud', () => {
    const antes = con([null]);
    const e = motorLenadores.paso(antes, DT, [golpe(1)]);
    expect(e.trozos).toBe(1);
    expect(e.segmentos).toHaveLength(antes.segmentos.length);
    expect(motorLenadores.puntaje(e)).toBe(1);
  });

  it('un golpe con rama en el lado propio aturde al leñador y no corta', () => {
    const antes = con(['izq']);
    const e = motorLenadores.paso(antes, DT, [golpe(1)]);
    expect(e.trozos).toBe(0);
    expect(e.aturdidoMs[0]).toBeGreaterThan(0);
    expect(e.aturdidoMs[1]).toBe(0);
    expect(e.segmentos[0]).toBe('izq');
  });

  it('el otro leñador sí puede cortar un segmento con rama en el lado ajeno (se ayudan)', () => {
    const e = motorLenadores.paso(con(['izq']), DT, [golpe(2)]);
    expect(e.trozos).toBe(1);
    expect(e.aturdidoMs).toEqual([0, 0]);
  });

  it('el leñador derecho se aturde con una rama derecha', () => {
    const e = motorLenadores.paso(con(['der']), DT, [golpe(2)]);
    expect(e.aturdidoMs[1]).toBeGreaterThan(0);
    expect(e.trozos).toBe(0);
  });

  it('aturdido ignora los golpes hasta que pasa el aturdimiento', () => {
    let e = motorLenadores.paso(con(['izq', null, null]), DT, [golpe(1)]);
    e = { ...e, segmentos: [null, null, null, ...e.segmentos.slice(3)] }; // la rama ya no estorba
    e = motorLenadores.paso(e, DT, [golpe(1)]);
    expect(e.trozos).toBe(0);
    for (let t = 0; t < ATURDIMIENTO_MS; t += DT) e = motorLenadores.paso(e, DT, []);
    expect(e.aturdidoMs[0]).toBe(0);
    e = motorLenadores.paso(e, DT, [golpe(1)]);
    expect(e.trozos).toBe(1);
  });

  it('dos golpes de ambos leñadores en el mismo paso cortan dos segmentos si ambos pueden', () => {
    const e = motorLenadores.paso(con([null, null]), DT, [golpe(1), golpe(2)]);
    expect(e.trozos).toBe(2);
  });

  it('el segundo golpe no aturde si la rama apareció por el corte del primero', () => {
    const e = motorLenadores.paso(con([null, 'der']), DT, [golpe(2), golpe(1)]);
    // Se ordena por zona: el leñador 1 corta; el 2 no vio la rama que acaba de quedar abajo.
    expect(e.trozos).toBe(1);
    expect(e.aturdidoMs).toEqual([0, 0]);
    expect(e.segmentos[0]).toBe('der');
  });

  it('dos golpes de la misma zona en el mismo paso cuentan uno', () => {
    const e = motorLenadores.paso(con([null, null, null]), DT, [golpe(1), golpe(1)]);
    expect(e.trozos).toBe(1);
  });

  it('el enfriamiento impide martillar: golpes en pasos seguidos cuentan uno, y otro tras ENFRIAMIENTO_MS', () => {
    let e = con([null, null, null, null]);
    e = motorLenadores.paso(e, DT, [golpe(1)]);
    e = motorLenadores.paso(e, DT, [golpe(1)]);
    expect(e.trozos).toBe(1);
    for (let t = 0; t < ENFRIAMIENTO_MS; t += DT) e = motorLenadores.paso(e, DT, []);
    e = motorLenadores.paso(e, DT, [golpe(1)]);
    expect(e.trozos).toBe(2);
  });

  it('un golpe efectivo pone golpeMs en 0 y crea el trozo volador de ese leñador', () => {
    const antes = con([null]);
    const e = motorLenadores.paso(antes, DT, [golpe(1)]);
    expect(e.golpeMs[0]).toBe(0);
    expect(e.golpeMs[1]).toBeGreaterThan(1e8);
    expect(e.trozoFx[0]).toEqual({ rama: antes.segmentos[0], edadMs: 0 });
    expect(e.trozoFx[1]).toBeNull();
  });

  it('el trozo volador lleva la rama del segmento cortado', () => {
    const e = motorLenadores.paso(con(['der']), DT, [golpe(1)]);
    expect(e.trozoFx[0]?.rama).toBe('der');
  });

  it('dos cortes en el mismo paso conservan los dos trozos voladores', () => {
    const e = motorLenadores.paso(con([null, null]), DT, [golpe(1), golpe(2)]);
    expect(e.trozoFx[0]).not.toBeNull();
    expect(e.trozoFx[1]).not.toBeNull();
  });

  it('los golpes bloqueados no reinician golpeMs ni crean trozo', () => {
    // El golpe que provoca el tropiezo
    const tropiezo = motorLenadores.paso(con(['izq']), DT, [golpe(1)]);
    expect(tropiezo.golpeMs[0]).toBeGreaterThan(1e8);
    expect(tropiezo.trozoFx[0]).toBeNull();
    // Un golpe durante el aturdimiento
    const aturdido = motorLenadores.paso({ ...con([null, null]), aturdidoMs: [500, 0] }, DT, [golpe(1)]);
    expect(aturdido.golpeMs[0]).toBeGreaterThan(1e8);
    expect(aturdido.trozoFx[0]).toBeNull();
    // Un golpe durante el enfriamiento
    let e = motorLenadores.paso(con([null, null, null]), DT, [golpe(1)]);
    const g = e.golpeMs[0];
    e = motorLenadores.paso(e, DT, [golpe(1)]);
    expect(e.golpeMs[0]).toBe(g + DT);
    expect(e.trozos).toBe(1);
  });

  it('golpeMs crece cada paso y el trozo volador desaparece tras MS_TROZO', () => {
    let e = motorLenadores.paso(con([null]), DT, [golpe(1)]);
    e = motorLenadores.paso(e, DT, []);
    expect(e.golpeMs[0]).toBe(DT);
    expect(e.trozoFx[0]?.edadMs).toBe(DT);
    for (let t = 0; t < MS_TROZO; t += DT) e = motorLenadores.paso(e, DT, []);
    expect(e.trozoFx[0]).toBeNull();
  });

  it('el tiempo baja con dt y la partida termina al llegar a 0, sin derrota', () => {
    let e = motorLenadores.crear(1);
    e = motorLenadores.paso(e, 1000, []);
    expect(e.tiempoRestanteMs).toBe(DURACION_MS - 1000);
    while (!motorLenadores.terminado(e)) e = motorLenadores.paso(e, 1000, []);
    expect(e.tiempoRestanteMs).toBe(0);
    expect(motorLenadores.paso(e, DT, [golpe(1)])).toBe(e); // terminada: nada cambia
  });

  it('el tronco nunca tiene más de 3 ramas seguidas (200 semillas, golpeando a lo loco)', () => {
    for (let semilla = 1; semilla <= 200; semilla++) {
      let e = motorLenadores.crear(semilla);
      let rachaMaxima = 0;
      let valorRaro = false;
      let cortoDeTronco = false;
      for (let i = 0; i < 500 && !motorLenadores.terminado(e); i++) {
        e = motorLenadores.paso(e, DT, i % 11 === 0 ? [golpe(1), golpe(2)] : []);
        let racha = 0;
        for (const s of e.segmentos) {
          racha = s === null ? 0 : racha + 1;
          if (racha > rachaMaxima) rachaMaxima = racha;
          if (s !== null && s !== 'izq' && s !== 'der') valorRaro = true;
        }
        if (e.segmentos.length < 8) cortoDeTronco = true;
      }
      expect(rachaMaxima, `semilla ${semilla}`).toBeLessThanOrEqual(3);
      expect(valorRaro, `semilla ${semilla}`).toBe(false);
      expect(cortoDeTronco, `semilla ${semilla}`).toBe(false);
    }
  });

  it('determinismo: misma semilla y mismas entradas dan el mismo estado', () => {
    const correr = () => {
      let e = motorLenadores.crear(5);
      for (let i = 0; i < 500; i++) {
        e = motorLenadores.paso(e, DT, i % 9 === 0 ? [golpe(1), golpe(2)] : []);
      }
      return e;
    };
    expect(correr()).toEqual(correr());
  });

  it('paso no muta el estado de entrada', () => {
    const e = motorLenadores.crear(3);
    Object.freeze(e);
    Object.freeze(e.segmentos);
    Object.freeze(e.aturdidoMs);
    Object.freeze(e.enfriamientoMs);
    expect(() => motorLenadores.paso(e, DT, [golpe(1), golpe(2)])).not.toThrow();
  });
});
