import { describe, expect, it, vi } from 'vitest';
import { crearBucle } from './bucle';

// raf falso: guarda el callback pendiente y lo dispara a mano con un timestamp.
function crearRafFalso() {
  let siguienteId = 1;
  let pendiente: { id: number; cb: (t: number) => void } | null = null;
  const cancelados: number[] = [];
  return {
    raf: (cb: (t: number) => void) => {
      const id = siguienteId++;
      pendiente = { id, cb };
      return id;
    },
    caf: (id: number) => {
      cancelados.push(id);
      if (pendiente?.id === id) pendiente = null;
    },
    fotograma(t: number) {
      const p = pendiente;
      if (!p) throw new Error('no hay fotograma pendiente');
      pendiente = null;
      p.cb(t);
    },
    hayPendiente: () => pendiente !== null,
    llamadasRaf: () => siguienteId - 1,
    cancelados,
  };
}

function montar(opts: { pasoFijoMs?: number; maxDtMs?: number } = {}) {
  const falso = crearRafFalso();
  const pasos: number[] = [];
  const pintar = vi.fn();
  const bucle = crearBucle({
    paso: dt => pasos.push(dt),
    pintar,
    pasoFijoMs: 10,
    maxDtMs: 100,
    ...opts,
    raf: falso.raf,
    caf: falso.caf,
  });
  return { falso, pasos, pintar, bucle };
}

describe('crearBucle', () => {
  it('no toca requestAnimationFrame al crearse (en node no existe)', () => {
    expect(() => crearBucle({ paso: () => {}, pintar: () => {} })).not.toThrow();
  });

  it('el primer fotograma solo fija la referencia de tiempo: ningún paso, un pintado', () => {
    const { falso, pasos, pintar, bucle } = montar();
    bucle.iniciar();
    falso.fotograma(1000);
    expect(pasos).toEqual([]);
    expect(pintar).toHaveBeenCalledTimes(1);
  });

  it('da el número entero de pasos fijos que caben y acumula el resto', () => {
    const { falso, pasos, pintar, bucle } = montar();
    bucle.iniciar();
    falso.fotograma(0);
    falso.fotograma(55);
    expect(pasos).toEqual([10, 10, 10, 10, 10]);
    expect(pintar).toHaveBeenCalledTimes(2);
    falso.fotograma(60); // 5 ms acumulados + 5 ms nuevos = un paso más
    expect(pasos).toHaveLength(6);
  });

  it('recorta un fotograma enorme a maxDtMs', () => {
    const { falso, pasos, bucle } = montar();
    bucle.iniciar();
    falso.fotograma(0);
    falso.fotograma(5000);
    expect(pasos).toHaveLength(10); // maxDtMs / pasoFijoMs
  });

  it('pausar cancela el fotograma pendiente y activo() pasa a false', () => {
    const { falso, bucle } = montar();
    expect(bucle.activo()).toBe(false);
    bucle.iniciar();
    expect(bucle.activo()).toBe(true);
    bucle.pausar();
    expect(bucle.activo()).toBe(false);
    expect(falso.hayPendiente()).toBe(false);
    expect(falso.cancelados).toHaveLength(1);
  });

  it('tras pausar e iniciar, el tiempo en pausa no se acumula', () => {
    const { falso, pasos, bucle } = montar();
    bucle.iniciar();
    falso.fotograma(0);
    falso.fotograma(10);
    bucle.pausar();
    const antes = pasos.length;
    bucle.iniciar();
    falso.fotograma(60_000); // referencia nueva: ningún paso
    expect(pasos).toHaveLength(antes);
    falso.fotograma(60_010);
    expect(pasos).toHaveLength(antes + 1);
  });

  it('iniciar dos veces seguidas no crea dos bucles', () => {
    const { falso, bucle } = montar();
    bucle.iniciar();
    bucle.iniciar();
    expect(falso.llamadasRaf()).toBe(1);
  });

  it('pausar sin haber iniciado no lanza', () => {
    const { bucle } = montar();
    expect(() => bucle.pausar()).not.toThrow();
  });
});
