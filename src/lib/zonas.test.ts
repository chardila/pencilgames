import { describe, expect, it, vi } from 'vitest';
import { enlazarZonas, normalizarEnZona, zonaDeX, type EntradaZona } from './zonas';

describe('zonaDeX', () => {
  it('la mitad izquierda es la zona 1 y la derecha la zona 2', () => {
    expect(zonaDeX(0)).toBe(1);
    expect(zonaDeX(0.49)).toBe(1);
    expect(zonaDeX(0.5)).toBe(2);
    expect(zonaDeX(1)).toBe(2);
  });
});

describe('normalizarEnZona', () => {
  it('lleva la coordenada de pantalla a 0..1 dentro de la mitad', () => {
    expect(normalizarEnZona(2, 0.75, 0.5)).toEqual({ x: 0.5, y: 0.5 });
    expect(normalizarEnZona(1, 0.25, 0.2)).toEqual({ x: 0.5, y: 0.2 });
  });

  it('recorta los valores fuera de rango', () => {
    expect(normalizarEnZona(1, 0.9, 1.4)).toEqual({ x: 1, y: 1 });
    expect(normalizarEnZona(2, 0.1, -0.3)).toEqual({ x: 0, y: 0 });
  });
});

type ElFalso = HTMLElement & { setPointerCapture: ReturnType<typeof vi.fn> };

function crearEl(): ElFalso {
  const el = new EventTarget() as unknown as ElFalso;
  Object.assign(el, {
    style: {} as CSSStyleDeclaration,
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 500 }),
    setPointerCapture: vi.fn(),
  });
  return el;
}

function evento(
  tipo: string,
  props: { pointerId: number; clientX?: number; clientY?: number; button?: number }
): Event {
  return Object.assign(new Event(tipo, { cancelable: true }), {
    clientX: 0,
    clientY: 0,
    button: 0,
    ...props,
  });
}

function montar() {
  const el = crearEl();
  const entradas: EntradaZona[] = [];
  const enlace = enlazarZonas(el, e => entradas.push(e));
  return { el, entradas, enlace };
}

describe('enlazarZonas', () => {
  it('pone touch-action: none en el elemento', () => {
    const { el } = montar();
    expect(el.style.touchAction).toBe('none');
  });

  it('dos punteros distintos emiten abajo en su zona, con coordenadas normalizadas', () => {
    const { el, entradas } = montar();
    el.dispatchEvent(evento('pointerdown', { pointerId: 1, clientX: 100, clientY: 250 }));
    el.dispatchEvent(evento('pointerdown', { pointerId: 2, clientX: 900, clientY: 500 }));
    expect(entradas).toEqual([
      { zona: 1, tipo: 'abajo', x: 0.2, y: 0.5 },
      { zona: 2, tipo: 'abajo', x: 0.8, y: 1 },
    ]);
  });

  it('un dedo que cruza a la otra mitad sigue en su zona de origen', () => {
    const { el, entradas } = montar();
    el.dispatchEvent(evento('pointerdown', { pointerId: 1, clientX: 100 }));
    el.dispatchEvent(evento('pointermove', { pointerId: 1, clientX: 900 }));
    expect(entradas[1]).toMatchObject({ zona: 1, tipo: 'mueve', x: 1 });
    el.dispatchEvent(evento('pointerup', { pointerId: 1, clientX: 900 }));
    expect(entradas[2]).toMatchObject({ zona: 1, tipo: 'arriba' });
  });

  it('dos punteros en la misma zona emiten ambos sin lanzar', () => {
    const { el, entradas } = montar();
    el.dispatchEvent(evento('pointerdown', { pointerId: 1, clientX: 100 }));
    el.dispatchEvent(evento('pointerdown', { pointerId: 2, clientX: 200 }));
    expect(entradas.map(e => e.zona)).toEqual([1, 1]);
  });

  it('pointercancel emite arriba', () => {
    const { el, entradas } = montar();
    el.dispatchEvent(evento('pointerdown', { pointerId: 1, clientX: 100 }));
    el.dispatchEvent(evento('pointercancel', { pointerId: 1 }));
    expect(entradas[1]).toMatchObject({ zona: 1, tipo: 'arriba' });
  });

  it('lostpointercapture emite arriba una sola vez, también tras pointerup', () => {
    const { el, entradas } = montar();
    el.dispatchEvent(evento('pointerdown', { pointerId: 1, clientX: 100 }));
    el.dispatchEvent(evento('lostpointercapture', { pointerId: 1 }));
    expect(entradas.filter(e => e.tipo === 'arriba')).toHaveLength(1);

    el.dispatchEvent(evento('pointerdown', { pointerId: 2, clientX: 900 }));
    el.dispatchEvent(evento('pointerup', { pointerId: 2 }));
    el.dispatchEvent(evento('lostpointercapture', { pointerId: 2 }));
    expect(entradas.filter(e => e.tipo === 'arriba')).toHaveLength(2);
  });

  it('pointermove sin pointerdown previo no emite nada', () => {
    const { el, entradas } = montar();
    el.dispatchEvent(evento('pointermove', { pointerId: 7, clientX: 300 }));
    el.dispatchEvent(evento('pointerup', { pointerId: 7 }));
    expect(entradas).toEqual([]);
  });

  it('ignora el botón secundario del ratón', () => {
    const { el, entradas } = montar();
    el.dispatchEvent(evento('pointerdown', { pointerId: 1, clientX: 100, button: 2 }));
    expect(entradas).toEqual([]);
  });

  it('si setPointerCapture lanza, la entrada se emite igual', () => {
    const { el, entradas } = montar();
    el.setPointerCapture.mockImplementation(() => {
      throw new Error('NotFoundError');
    });
    el.dispatchEvent(evento('pointerdown', { pointerId: 1, clientX: 100 }));
    expect(entradas).toHaveLength(1);
  });

  it('contextmenu hace preventDefault', () => {
    const { el } = montar();
    const e = new Event('contextmenu', { cancelable: true });
    el.dispatchEvent(e);
    expect(e.defaultPrevented).toBe(true);
  });

  it('limpiarPunteros hace que un pointermove posterior no emita', () => {
    const { el, entradas, enlace } = montar();
    el.dispatchEvent(evento('pointerdown', { pointerId: 1, clientX: 100 }));
    enlace.limpiarPunteros();
    el.dispatchEvent(evento('pointermove', { pointerId: 1, clientX: 120 }));
    expect(entradas).toHaveLength(1);
  });

  it('con dos dedos en la misma zona, solo se emite arriba cuando se levanta el último', () => {
    const { el, entradas } = montar();
    el.dispatchEvent(evento('pointerdown', { pointerId: 1, clientX: 100 }));
    el.dispatchEvent(evento('pointerdown', { pointerId: 2, clientX: 200 }));
    el.dispatchEvent(evento('pointerup', { pointerId: 1 }));
    expect(entradas.filter(e => e.tipo === 'arriba')).toEqual([]);
    el.dispatchEvent(evento('pointerup', { pointerId: 2 }));
    expect(entradas.filter(e => e.tipo === 'arriba')).toHaveLength(1);
  });

  it('un dedo en cada zona: cada zona emite su propio arriba', () => {
    const { el, entradas } = montar();
    el.dispatchEvent(evento('pointerdown', { pointerId: 1, clientX: 100 }));
    el.dispatchEvent(evento('pointerdown', { pointerId: 2, clientX: 900 }));
    el.dispatchEvent(evento('pointerup', { pointerId: 1 }));
    el.dispatchEvent(evento('pointerup', { pointerId: 2 }));
    expect(entradas.filter(e => e.tipo === 'arriba').map(e => e.zona)).toEqual([1, 2]);
  });

  it('limpiarPunteros devuelve las zonas que tenían un dedo apoyado, sin repetir', () => {
    const { el, enlace } = montar();
    el.dispatchEvent(evento('pointerdown', { pointerId: 1, clientX: 100 }));
    el.dispatchEvent(evento('pointerdown', { pointerId: 2, clientX: 200 }));
    expect(enlace.limpiarPunteros()).toEqual([1]);
    expect(enlace.limpiarPunteros()).toEqual([]);
  });

  it('tras desenlazar no se emite nada', () => {
    const { el, entradas, enlace } = montar();
    enlace.desenlazar();
    el.dispatchEvent(evento('pointerdown', { pointerId: 1, clientX: 100 }));
    expect(entradas).toEqual([]);
  });
});

describe('sin zoom de página al tocar rápido', () => {
  it('cancela el doble toque, el zoom por gestos y el clic emulado dentro de las zonas', () => {
    const el = crearEl();
    enlazarZonas(el, () => {});
    for (const tipo of ['touchstart', 'touchend', 'dblclick', 'gesturestart']) {
      const ev = new Event(tipo, { cancelable: true });
      el.dispatchEvent(ev);
      expect(ev.defaultPrevented, tipo).toBe(true);
    }
  });

  it('al desenlazar deja de cancelar esos eventos', () => {
    const el = crearEl();
    const z = enlazarZonas(el, () => {});
    z.desenlazar();
    const ev = new Event('touchstart', { cancelable: true });
    el.dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
  });
});
