import { describe, expect, it } from 'vitest';
import type { EntradaZona } from '../../lib/zonas';
import {
  ANCHO_CAJA,
  DURACION_DERRUMBE_MS,
  LIMITE_OSCILACION,
  motorTorre,
  posicionColgada,
  type EstadoTorre,
} from './engine';

const DT = 16;
const mueve1 = (x: number): EntradaZona => ({ zona: 1, tipo: 'mueve', x, y: 0.5 });
const abajo1 = (x: number): EntradaZona => ({ zona: 1, tipo: 'abajo', x, y: 0.5 });
const arriba1: EntradaZona = { zona: 1, tipo: 'arriba', x: 0.5, y: 0.5 };
const suelta: EntradaZona = { zona: 2, tipo: 'abajo', x: 0.5, y: 0.5 };

/** Caja colgada quieta (sin balanceo) sobre `x`, torre con las cajas dadas. */
function listo(x: number, piso: number[] = [], oscilacion = 0): EstadoTorre {
  return { ...motorTorre.crear(1), gruaX: x, balanceo: 0, piso, oscilacion };
}

/** Suelta y deja pasar el tiempo hasta que la caja aterriza o la torre cae. */
function soltarYAterrizar(e: EstadoTorre): EstadoTorre {
  e = motorTorre.paso(e, DT, [suelta]);
  for (let i = 0; i < 400 && e.caja !== null && !e.derrumbada; i++) e = motorTorre.paso(e, DT, []);
  return e;
}

describe('motorTorre', () => {
  it('crear: torre vacía, sin caja en el aire y en pie', () => {
    const e = motorTorre.crear(1);
    expect(e.piso).toEqual([]);
    expect(e.caja).toBeNull();
    expect(e.derrumbada).toBe(false);
    expect(motorTorre.terminado(e)).toBe(false);
    expect(motorTorre.puntaje(e)).toBe(0);
  });

  it('el movimiento de la zona 1 cambia la posición de la grúa; el de la zona 2 no', () => {
    const e = motorTorre.crear(1);
    const a = motorTorre.paso(e, DT, [abajo1(0.8)]);
    expect(a.gruaX).toBeCloseTo(0.8, 5);
    const b = motorTorre.paso(a, DT, [mueve1(0.3)]);
    expect(b.gruaX).toBeCloseTo(0.3, 5);
    const c = motorTorre.paso(b, DT, [{ zona: 2, tipo: 'mueve', x: 0.9, y: 0.5 }]);
    expect(c.gruaX).toBeCloseTo(0.3, 5);
  });

  it('un dedo que ya se levantó deja de mover la grúa', () => {
    let e = motorTorre.paso(motorTorre.crear(1), DT, [abajo1(0.8)]);
    e = motorTorre.paso(e, DT, [arriba1]);
    const antes = e.gruaX;
    e = motorTorre.paso(e, DT, [mueve1(0.1)]);
    expect(e.gruaX).toBeCloseTo(antes, 5);
  });

  it('un toque de la zona 1 no suelta la caja', () => {
    const e = motorTorre.paso(listo(0.5), DT, [abajo1(0.5)]);
    expect(e.caja).toBeNull();
  });

  it('un toque de la zona 2 suelta la caja desde donde está colgada', () => {
    const antes = listo(0.5);
    const e = motorTorre.paso(antes, DT, [suelta]);
    expect(e.caja).not.toBeNull();
    expect(e.caja!.x).toBeCloseTo(posicionColgada(antes), 5);
  });

  it('un segundo toque con la caja en el aire no crea otra', () => {
    let e = motorTorre.paso(listo(0.5), DT, [suelta]);
    const x = e.caja!.x;
    e = motorTorre.paso(e, DT, [suelta, suelta]);
    expect(e.caja).not.toBeNull();
    expect(e.caja!.x).toBe(x);
  });

  it('una caja que cae sobre el centro se apila y suma un punto', () => {
    const e = soltarYAterrizar(listo(0.5));
    expect(e.piso).toHaveLength(1);
    expect(e.derrumbada).toBe(false);
    expect(motorTorre.puntaje(e)).toBe(1);
    expect(e.caja).toBeNull();
  });

  it('una caja con un desvío mayor que la tolerancia derriba la torre sin sumar punto', () => {
    const e = soltarYAterrizar(listo(0.5, [0.2]));
    expect(e.derrumbada).toBe(true);
    expect(motorTorre.puntaje(e)).toBe(1); // solo la que ya estaba
  });

  it('el derrumbe se muestra antes de terminar la partida', () => {
    let e = soltarYAterrizar(listo(0.5, [0.2]));
    expect(motorTorre.terminado(e)).toBe(false);
    for (let t = 0; t <= DURACION_DERRUMBE_MS + DT; t += DT) e = motorTorre.paso(e, DT, []);
    expect(motorTorre.terminado(e)).toBe(true);
  });

  it('una torre derrumbada ignora los toques', () => {
    const e = soltarYAterrizar(listo(0.5, [0.2]));
    const despues = motorTorre.paso(e, DT, [suelta, abajo1(0.9)]);
    expect(despues.caja).toBeNull();
    expect(despues.gruaX).toBe(e.gruaX);
  });

  it('varios desvíos pequeños acumulan oscilación hasta derrumbar', () => {
    let e = listo(0.3);
    let cajas = 0;
    while (!e.derrumbada && cajas < 10) {
      const ref = e.piso.length ? e.piso[e.piso.length - 1]! : 0.5;
      const objetivo = ref + (ref < 0.5 ? 0.08 : -0.08); // dentro de la tolerancia (0.6 × ancho)
      e = soltarYAterrizar({ ...e, gruaX: objetivo, balanceo: 0 });
      cajas++;
    }
    expect(e.derrumbada).toBe(true);
    expect(e.oscilacion).toBeGreaterThan(LIMITE_OSCILACION);
    expect(cajas).toBeLessThanOrEqual(6);
  });

  it('un apilado casi perfecto estabiliza la torre (reduce la oscilación)', () => {
    const e = soltarYAterrizar(listo(0.5, [0.5], 0.2));
    expect(e.derrumbada).toBe(false);
    expect(e.oscilacion).toBeLessThan(0.2);
  });

  it('mientras un dedo sujeta la caja, el balanceo se amortigua; al soltarlo, vuelve', () => {
    let e: EstadoTorre = { ...motorTorre.crear(1), balanceo: 1 };
    e = motorTorre.paso(e, DT, [abajo1(0.5)]);
    for (let i = 0; i < 60; i++) e = motorTorre.paso(e, DT, []);
    expect(e.balanceo).toBeLessThan(0.1);
    e = motorTorre.paso(e, DT, [arriba1]);
    for (let i = 0; i < 120; i++) e = motorTorre.paso(e, DT, []);
    expect(e.balanceo).toBeGreaterThan(0.5);
  });

  it('sin la zona 1 no se puede jugar solo: soltar cajas sin parar derriba la torre pronto', () => {
    for (let semilla = 1; semilla <= 50; semilla++) {
      let e = motorTorre.crear(semilla);
      let cajas = 0;
      for (let i = 0; i < 20_000 && !e.derrumbada; i++) {
        const antes = e.piso.length;
        e = motorTorre.paso(e, DT, [suelta]);
        cajas = e.piso.length;
        if (antes > e.piso.length) throw new Error('la torre no puede perder cajas');
      }
      expect(e.derrumbada, `semilla ${semilla}`).toBe(true);
      expect(cajas, `semilla ${semilla}`).toBeLessThanOrEqual(12);
    }
  });

  it('soltar la caja suelta el agarre del niño 1 y la siguiente se balancea de nuevo', () => {
    let e = motorTorre.paso(listo(0.5), DT, [abajo1(0.5)]);
    expect(e.sujeta).toBe(true);
    e = motorTorre.paso(e, DT, [suelta]);
    expect(e.sujeta).toBe(false);
    expect(e.balanceo).toBe(1);
    expect(e.caja).not.toBeNull();
    expect(e.msDesdeSuelta).toBeLessThanOrEqual(DT);
    while (e.caja !== null && !e.derrumbada) e = motorTorre.paso(e, DT, [mueve1(0.1)]);
    const x = e.gruaX;
    e = motorTorre.paso(e, DT, [mueve1(0.1)]);
    expect(e.gruaX).toBe(x);
    expect(e.balanceo).toBeGreaterThanOrEqual(0.99);
  });

  it('un agarre en el mismo paso que la suelta sobrevive, en cualquier orden', () => {
    for (const entradas of [[abajo1(0.5), suelta], [suelta, abajo1(0.5)]]) {
      const e = motorTorre.paso(listo(0.5), DT, entradas);
      expect(e.sujeta).toBe(true);
      expect(e.caja).not.toBeNull();
    }
  });

  it('soltar sin haber agarrado nunca no da NaN', () => {
    const e = motorTorre.paso(motorTorre.crear(1), DT, [suelta]);
    expect(e.caja).not.toBeNull();
    expect(Number.isFinite(e.caja!.x)).toBe(true);
  });

  it('el balanceo no se amortigua mientras cae una caja', () => {
    let e = motorTorre.paso(listo(0.5), DT, [abajo1(0.5), suelta]);
    expect(e.sujeta).toBe(true);
    e = { ...e, balanceo: 1 };
    for (let i = 0; i < 10 && e.caja !== null; i++) e = motorTorre.paso(e, DT, []);
    expect(e.caja).not.toBeNull();
    expect(e.balanceo).toBeCloseTo(1, 5);
  });

  it('msDesdeSuelta crece con el tiempo y no cambia con la torre derrumbada', () => {
    let e = motorTorre.paso(listo(0.5), DT, [suelta]);
    const a = e.msDesdeSuelta;
    e = motorTorre.paso(e, DT, []);
    expect(e.msDesdeSuelta).toBe(a + DT);
    const caida = soltarYAterrizar(listo(0.5, [0.2]));
    expect(motorTorre.paso(caida, DT, []).msDesdeSuelta).toBe(caida.msDesdeSuelta);
  });

  describe('tocar y soltar sin guiar', () => {
    /** El niño 1 retoca el centro al aterrizar y el 2 suelta enseguida. `trampa` anula el balanceo. */
    function jugarRetocando(semilla: number, trampa: boolean): EstadoTorre {
      let e = motorTorre.crear(semilla);
      let fase: 'agarra' | 'suelta' | 'espera' = 'agarra';
      for (let i = 0; i < 20_000 && !e.derrumbada && e.piso.length < 15; i++) {
        let entradas: EntradaZona[] = [];
        if (e.caja === null && fase === 'agarra') {
          entradas = [abajo1(0.5)];
          fase = 'suelta';
        } else if (e.caja === null && fase === 'suelta') {
          if (trampa) e = { ...e, balanceo: 0 };
          entradas = [suelta];
          fase = 'espera';
        } else if (e.caja === null) {
          fase = 'agarra';
        }
        e = motorTorre.paso(e, DT, entradas);
      }
      return e;
    }

    it('retocar el centro y soltar a la vez derriba la torre pronto', () => {
      for (let semilla = 1; semilla <= 5; semilla++) {
        const e = jugarRetocando(semilla, false);
        expect(e.derrumbada, `semilla ${semilla}`).toBe(true);
        expect(e.piso.length, `semilla ${semilla}`).toBeLessThan(15);
      }
    });

    it('control: sin balanceo (el motor sin el arreglo) la misma estrategia apila sin parar', () => {
      for (let semilla = 1; semilla <= 5; semilla++) {
        expect(jugarRetocando(semilla, true).piso.length, `semilla ${semilla}`).toBeGreaterThanOrEqual(15);
      }
    });
  });

  it('la caja colgada nunca se sale de la pantalla', () => {
    let e = motorTorre.crear(3);
    for (let i = 0; i < 2000; i++) {
      e = motorTorre.paso(e, DT, i % 97 === 0 ? [abajo1(i % 2 ? 0 : 1)] : []);
      const x = posicionColgada(e);
      expect(x).toBeGreaterThanOrEqual(ANCHO_CAJA / 2);
      expect(x).toBeLessThanOrEqual(1 - ANCHO_CAJA / 2);
    }
  });

  it('determinismo: misma semilla y mismas entradas dan el mismo estado', () => {
    const correr = () => {
      let e = motorTorre.crear(9);
      for (let i = 0; i < 300; i++) {
        e = motorTorre.paso(e, DT, i % 50 === 0 ? [suelta] : i % 7 === 0 ? [mueve1(0.4)] : []);
      }
      return e;
    };
    expect(correr()).toEqual(correr());
  });

  it('paso no muta el estado de entrada', () => {
    const e = motorTorre.crear(3);
    Object.freeze(e);
    Object.freeze(e.piso);
    expect(() => motorTorre.paso(e, DT, [abajo1(0.4), suelta])).not.toThrow();
    const conCaja = motorTorre.paso(e, DT, [suelta]);
    Object.freeze(conCaja.caja);
    expect(() => motorTorre.paso(conCaja, DT, [])).not.toThrow();
  });
});
