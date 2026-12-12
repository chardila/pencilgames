import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { obtenerRecord, registrarPuntaje } from './record';

class MemoryStorage {
  private store = new Map<string, string>();
  getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.store.set(key, value);
  }
}

describe('record', () => {
  let almacen: MemoryStorage;

  beforeEach(() => {
    almacen = new MemoryStorage();
    vi.stubGlobal('localStorage', almacen as unknown as Storage);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('sin dato el récord es 0', () => {
    expect(obtenerRecord('x')).toBe(0);
  });

  it('el primer puntaje positivo es récord y queda guardado', () => {
    expect(registrarPuntaje('x', 5)).toEqual({ record: 5, esNuevo: true });
    expect(obtenerRecord('x')).toBe(5);
    expect(almacen.getItem('pencilgames:record:x')).toBe('5');
  });

  it('un puntaje menor no es récord', () => {
    registrarPuntaje('x', 5);
    expect(registrarPuntaje('x', 3)).toEqual({ record: 5, esNuevo: false });
  });

  it('un puntaje igual no es récord', () => {
    registrarPuntaje('x', 5);
    expect(registrarPuntaje('x', 5)).toEqual({ record: 5, esNuevo: false });
  });

  it('un puntaje mayor sube el récord', () => {
    registrarPuntaje('x', 5);
    expect(registrarPuntaje('x', 9)).toEqual({ record: 9, esNuevo: true });
    expect(obtenerRecord('x')).toBe(9);
  });

  it('el puntaje 0 nunca es récord', () => {
    expect(registrarPuntaje('x', 0)).toEqual({ record: 0, esNuevo: false });
    expect(obtenerRecord('x')).toBe(0);
  });

  it.each(['abc', '-4', 'NaN', '', '3.7'])('el valor corrupto %j se lee como 0', valor => {
    almacen.setItem('pencilgames:record:x', valor);
    expect(obtenerRecord('x')).toBe(0);
  });

  it('con un valor corrupto guardado, un puntaje positivo sí es récord', () => {
    almacen.setItem('pencilgames:record:x', 'abc');
    expect(registrarPuntaje('x', 2)).toEqual({ record: 2, esNuevo: true });
  });

  it('si localStorage lanza al leer devuelve 0 sin lanzar', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('bloqueado');
      },
      setItem: () => {},
    } as unknown as Storage);
    expect(obtenerRecord('x')).toBe(0);
  });

  it('si localStorage lanza al escribir, devuelve el récord calculado en memoria', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('cuota llena');
      },
    } as unknown as Storage);
    expect(registrarPuntaje('x', 4)).toEqual({ record: 4, esNuevo: true });
  });

  it('los slugs no se pisan', () => {
    registrarPuntaje('a', 7);
    registrarPuntaje('b', 2);
    expect(obtenerRecord('a')).toBe(7);
    expect(obtenerRecord('b')).toBe(2);
  });
});
