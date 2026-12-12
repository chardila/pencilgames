import { describe, expect, it } from 'vitest';
import { crearAzar } from './azar';

describe('crearAzar', () => {
  it('con la misma semilla da la misma secuencia', () => {
    const a = crearAzar(42);
    const b = crearAzar(42);
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
  });

  it('semillas distintas dan secuencias distintas', () => {
    expect(crearAzar(1)()).not.toBe(crearAzar(2)());
  });

  it('devuelve números en [0, 1)', () => {
    const azar = crearAzar(7);
    for (let i = 0; i < 1000; i++) {
      const n = azar();
      expect(n).toBeGreaterThanOrEqual(0);
      expect(n).toBeLessThan(1);
    }
  });
});
