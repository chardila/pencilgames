import { describe, expect, it } from 'vitest';
import { mensajeDeCierre } from './tableroCooperativo';

describe('mensajeDeCierre', () => {
  it('con récord nuevo celebra el récord de los dos', () => {
    expect(mensajeDeCierre({ puntaje: 7, record: 7, esNuevo: true })).toEqual({
      titulo: '¡Nuevo récord de los dos!',
      detalle: 'Puntos: 7 · Récord: 7',
    });
  });

  it('sin récord celebra lo logrado juntos, sin tono de derrota', () => {
    expect(mensajeDeCierre({ puntaje: 3, record: 9, esNuevo: false })).toEqual({
      titulo: '¡Lo hicieron genial juntos!',
      detalle: 'Puntos: 3 · Récord: 9',
    });
  });
});
