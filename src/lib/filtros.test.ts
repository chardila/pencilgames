import { describe, expect, it } from 'vitest';
import type { Duracion, Edad, Tipo } from './catalogo';
import { alternar, coincide, type Filtros, type JuegoFiltrable } from './filtros';

const hex: JuegoFiltrable = {
  nombre: 'Hex',
  descripcion: 'Conecta tus dos lados opuestos del tablero.',
  duracion: 'medio',
  tipo: 'conectar',
  edad: 9,
};
const nim: JuegoFiltrable = {
  nombre: 'Nim',
  descripcion: 'Retira estrellas por turnos.',
  duracion: 'rapido',
  tipo: 'bloquear',
  edad: 7,
};

function filtros(parcial: {
  duraciones?: Duracion[];
  tipos?: Tipo[];
  edades?: Edad[];
  consulta?: string;
}): Filtros {
  return {
    duraciones: new Set(parcial.duraciones ?? []),
    tipos: new Set(parcial.tipos ?? []),
    edades: new Set(parcial.edades ?? []),
    consulta: parcial.consulta ?? '',
  };
}

const globo: JuegoFiltrable = {
  nombre: 'Globo al aire',
  descripcion: 'Mantengan el globo en el aire entre los dos.',
  duracion: 'rapido',
  tipo: 'cooperar',
  edad: 5,
};

describe('coincide', () => {
  it('sin filtros deja pasar todo', () => {
    expect(coincide(hex, filtros({}))).toBe(true);
    expect(coincide(nim, filtros({}))).toBe(true);
  });

  it('filtrar por cooperar deja solo los cooperativos', () => {
    const f = filtros({ tipos: ['cooperar'] });
    expect(coincide(globo, f)).toBe(true);
    expect(coincide(nim, f)).toBe(false);
  });

  it('filtrar por rápido deja solo los rápidos', () => {
    const f = filtros({ duraciones: ['rapido'] });
    expect(coincide(nim, f)).toBe(true);
    expect(coincide(hex, f)).toBe(false);
  });

  it('dentro de una dimensión es OR', () => {
    const f = filtros({ duraciones: ['rapido', 'medio'] });
    expect(coincide(nim, f)).toBe(true);
    expect(coincide(hex, f)).toBe(true);
  });

  it('entre duración y tipo es AND', () => {
    expect(coincide(nim, filtros({ duraciones: ['rapido'], tipos: ['bloquear'] }))).toBe(true);
    expect(coincide(nim, filtros({ duraciones: ['rapido'], tipos: ['conectar'] }))).toBe(false);
  });

  it('la consulta busca en nombre y descripción, sin distinguir mayúsculas', () => {
    expect(coincide(hex, filtros({ consulta: 'HEX' }))).toBe(true);
    expect(coincide(hex, filtros({ consulta: 'opuestos' }))).toBe(true);
    expect(coincide(hex, filtros({ consulta: 'estrellas' }))).toBe(false);
  });

  it('una consulta de solo espacios equivale a no tener consulta', () => {
    expect(coincide(hex, filtros({ consulta: '   ' }))).toBe(true);
  });

  it('la consulta se combina con los filtros (AND)', () => {
    expect(coincide(nim, filtros({ consulta: 'nim', duraciones: ['medio'] }))).toBe(false);
    expect(coincide(nim, filtros({ consulta: 'nim', duraciones: ['rapido'] }))).toBe(true);
  });

  it('filtrar por edad deja solo los de esa edad (OR dentro de edad, AND con otros filtros)', () => {
    expect(coincide(nim, filtros({ edades: [7] }))).toBe(true);
    expect(coincide(hex, filtros({ edades: [7] }))).toBe(false);
    expect(coincide(hex, filtros({ edades: [7, 9] }))).toBe(true);
    expect(coincide(nim, filtros({ edades: [7], duraciones: ['rapido'] }))).toBe(true);
    expect(coincide(nim, filtros({ edades: [7], duraciones: ['medio'] }))).toBe(false);
  });
});

describe('alternar', () => {
  it('añade un valor ausente', () => {
    expect([...alternar(new Set<string>(), 'a')]).toEqual(['a']);
  });

  it('quita un valor presente', () => {
    expect([...alternar(new Set(['a', 'b']), 'a')]).toEqual(['b']);
  });

  it('no muta el conjunto original', () => {
    const original = new Set(['a']);
    alternar(original, 'b');
    expect([...original]).toEqual(['a']);
  });
});
