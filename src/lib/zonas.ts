// Entrada multitáctil por mitades de pantalla para los juegos cooperativos:
// la mitad izquierda es del niño 1 y la derecha del niño 2. Un dedo queda
// asignado a la zona donde empezó hasta que se levanta, aunque cruce a la otra
// mitad: así un niño no puede "robar" los controles del otro.

export type Zona = 1 | 2;

export interface EntradaZona {
  zona: Zona;
  tipo: 'abajo' | 'mueve' | 'arriba';
  /** 0..1 dentro de la mitad. */
  x: number;
  y: number;
}

const recortar = (n: number): number => Math.min(1, Math.max(0, n));

export function zonaDeX(xRelativa: number): Zona {
  return xRelativa < 0.5 ? 1 : 2;
}

export function normalizarEnZona(
  zona: Zona,
  xRel: number,
  yRel: number
): { x: number; y: number } {
  const x = zona === 1 ? xRel / 0.5 : (xRel - 0.5) / 0.5;
  return { x: recortar(x), y: recortar(yRel) };
}

export interface EnlaceZonas {
  desenlazar(): void;
  /**
   * Olvida los dedos activos (p. ej. al pausar: el `pointerup` nunca llega) y
   * devuelve las zonas que tenían alguno apoyado, sin repetir.
   */
  limpiarPunteros(): Zona[];
}

interface EventoPuntero extends Event {
  pointerId: number;
  clientX: number;
  clientY: number;
  button: number;
}

export function enlazarZonas(
  el: HTMLElement,
  alEntrada: (e: EntradaZona) => void
): EnlaceZonas {
  const zonaDePuntero = new Map<number, Zona>();
  el.style.touchAction = 'none';

  function posicion(e: EventoPuntero): { xRel: number; yRel: number } {
    // Se recalcula en cada evento: la rotación o el redimensionado lo cambian.
    const r = el.getBoundingClientRect();
    return {
      xRel: r.width > 0 ? (e.clientX - r.left) / r.width : 0,
      yRel: r.height > 0 ? (e.clientY - r.top) / r.height : 0,
    };
  }

  function emitir(zona: Zona, tipo: EntradaZona['tipo'], e: EventoPuntero): void {
    const { xRel, yRel } = posicion(e);
    alEntrada({ zona, tipo, ...normalizarEnZona(zona, xRel, yRel) });
  }

  const alBajar = (ev: Event): void => {
    const e = ev as EventoPuntero;
    if (e.button !== 0) return;
    const { xRel } = posicion(e);
    const zona = zonaDeX(xRel);
    zonaDePuntero.set(e.pointerId, zona);
    try {
      (el as HTMLElement).setPointerCapture(e.pointerId);
    } catch {
      // NotFoundError si el puntero ya terminó: la entrada se emite igual.
    }
    emitir(zona, 'abajo', e);
  };

  const alMover = (ev: Event): void => {
    const e = ev as EventoPuntero;
    const zona = zonaDePuntero.get(e.pointerId);
    if (zona === undefined) return;
    emitir(zona, 'mueve', e);
  };

  const alLevantar = (ev: Event): void => {
    const e = ev as EventoPuntero;
    const zona = zonaDePuntero.get(e.pointerId);
    if (zona === undefined) return;
    zonaDePuntero.delete(e.pointerId);
    // Con varios dedos (o una palma) en la misma zona, la zona sigue «apoyada»
    // hasta que se levanta el último: así el primero en soltarse no suelta el
    // control mientras otro dedo sigue en la pantalla.
    for (const otra of zonaDePuntero.values()) if (otra === zona) return;
    emitir(zona, 'arriba', e);
  };

  const alMenuContextual = (ev: Event): void => ev.preventDefault();
  // Tocar muy rápido no debe hacer zoom de página (doble toque o gestos en iOS/Android):
  // los punteros ya llevan toda la entrada, así que se cancela el gesto del navegador.
  const cancelar = (ev: Event): void => {
    if (ev.cancelable) ev.preventDefault();
  };

  const oyentes: Array<[string, (ev: Event) => void]> = [
    ['pointerdown', alBajar],
    ['pointermove', alMover],
    ['pointerup', alLevantar],
    ['pointercancel', alLevantar],
    ['lostpointercapture', alLevantar],
    ['contextmenu', alMenuContextual],
    ['touchstart', cancelar],
    ['touchend', cancelar],
    ['dblclick', cancelar],
    ['gesturestart', cancelar],
  ];
  // `passive: false`: sin eso el navegador ignora el preventDefault de los eventos táctiles.
  for (const [tipo, fn] of oyentes) el.addEventListener(tipo, fn, { passive: false });

  return {
    desenlazar() {
      for (const [tipo, fn] of oyentes) el.removeEventListener(tipo, fn);
      zonaDePuntero.clear();
    },
    limpiarPunteros() {
      const zonas = [...new Set(zonaDePuntero.values())];
      zonaDePuntero.clear();
      return zonas;
    },
  };
}
