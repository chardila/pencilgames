// Torre a dos (cooperativo): los dos niños levantan una torre de cajas.
// La caja cuelga de una grúa y se balancea sola; el niño 1 la sujeta y la
// guía con el dedo (el balanceo se amortigua), el niño 2 la suelta. Si una
// caja cae muy desviada, o los pequeños desvíos se acumulan, la torre se
// derrumba. Sin la zona 1 la caja se balancea cada vez más: no se puede jugar
// solo. Motor puro y determinista.
//
// Horizontal: x en 0..1 a lo ancho de la pantalla. Vertical: en «alturas de
// caja» sobre la cima de la torre (el tablero la dibuja con la cámara siguiendo
// la cima, así la torre puede crecer sin límite).

import { crearAzar } from '../../lib/azar';
import type { MotorSimultaneo } from '../../lib/sesionSimultanea';

/** Ancho de una caja como fracción del ancho de la pantalla. */
export const ANCHO_CAJA = 0.16;
/** Altura de la que se suelta la caja, en alturas de caja sobre la cima. */
export const ALTURA_CAIDA = 6;
/** Alturas de caja por segundo². */
export const GRAVEDAD = 14;
/** Desvío máximo admitido, como fracción de ANCHO_CAJA. */
export const TOLERANCIA = 0.6;
/** Por debajo de esta fracción de ANCHO_CAJA el apilado cuenta como perfecto. */
const CASI_PERFECTO = 0.12;
const ESTABILIZA = 0.03;
export const LIMITE_OSCILACION = 0.3;
export const DURACION_DERRUMBE_MS = 900;

const AMPLITUD_BASE = 0.14;
const AMPLITUD_POR_CAJA = 0.015;
const AMPLITUD_MAX = 0.36;
const VELOCIDAD_BASE = 1.4;
const VELOCIDAD_POR_CAJA = 0.12;
const VELOCIDAD_MAX = 3.6;
const AMORTIGUACION = 6; // 1/s: lo rápido que se calma al sujetarla
const RECUPERACION = 1.5; // 1/s: lo rápido que vuelve a balancearse al soltarla

export interface CajaEnElAire {
  x: number;
  /** Alturas de caja sobre la cima de la torre. */
  h: number;
  /** Velocidad de caída, alturas de caja por segundo. */
  vh: number;
}

export interface EstadoTorre {
  /** Ancla de la grúa (donde apunta el niño 1), 0..1. */
  gruaX: number;
  /** Fase del balanceo de la caja colgada, radianes. */
  fase: number;
  /** 1 = balanceo libre, 0 = quieta (sujeta). */
  balanceo: number;
  sujeta: boolean;
  caja: CajaEnElAire | null;
  /** x del centro de cada caja apilada, de abajo arriba. */
  piso: number[];
  oscilacion: number;
  derrumbada: boolean;
  /** x de la caja que provocó el derrumbe por desvío, para dibujarla. */
  cajaFallida: number | null;
  msDerrumbe: number;
  tiempoMs: number;
  /** ms desde la última vez que se soltó una caja (para animar al niño 2). */
  msDesdeSuelta: number;
}

const recortar = (n: number, min: number, max: number): number => Math.min(max, Math.max(min, n));

const amplitud = (cajas: number): number =>
  Math.min(AMPLITUD_MAX, AMPLITUD_BASE + AMPLITUD_POR_CAJA * cajas);
const velocidad = (cajas: number): number =>
  Math.min(VELOCIDAD_MAX, VELOCIDAD_BASE + VELOCIDAD_POR_CAJA * cajas);

/** Dónde cuelga ahora la caja que aún no se ha soltado. */
export function posicionColgada(
  e: Pick<EstadoTorre, 'gruaX' | 'fase' | 'balanceo' | 'piso'>
): number {
  return recortar(
    e.gruaX + amplitud(e.piso.length) * e.balanceo * Math.sin(e.fase),
    ANCHO_CAJA / 2,
    1 - ANCHO_CAJA / 2
  );
}

export const motorTorre: MotorSimultaneo<EstadoTorre> = {
  crear(semilla) {
    const azar = crearAzar(semilla);
    return {
      gruaX: 0.5,
      fase: azar() * Math.PI * 2,
      balanceo: 1,
      sujeta: false,
      caja: null,
      piso: [],
      oscilacion: 0,
      derrumbada: false,
      cajaFallida: null,
      msDerrumbe: 0,
      tiempoMs: 0,
      msDesdeSuelta: 1e9,
    };
  },

  paso(e, dtMs, entradas) {
    if (e.derrumbada) {
      return { ...e, msDerrumbe: e.msDerrumbe + dtMs, tiempoMs: e.tiempoMs + dtMs };
    }
    const dt = dtMs / 1000;
    let { gruaX, sujeta, caja } = e;
    let soltada = false;
    let reagarre = false;

    for (const entrada of entradas) {
      if (entrada.zona === 1) {
        if (entrada.tipo === 'abajo') {
          sujeta = true;
          reagarre = true;
          gruaX = entrada.x;
        } else if (entrada.tipo === 'mueve') {
          if (sujeta) gruaX = entrada.x;
        } else {
          sujeta = false;
        }
      } else if (entrada.tipo === 'abajo' && caja === null) {
        caja = { x: posicionColgada({ ...e, gruaX }), h: ALTURA_CAIDA, vh: 0 };
        soltada = true;
      }
    }
    // Soltar una caja suelta el agarre: hay que volver a guiar la siguiente
    // (salvo un agarre nuevo en este mismo paso).
    if (soltada && !reagarre) sujeta = false;

    const fase = e.fase + velocidad(e.piso.length) * dt;
    // Solo se calma con la caja colgada: retocar mientras cae otra no la deja quieta.
    const balanceo = soltada
      ? 1
      : sujeta && e.caja === null
        ? e.balanceo * Math.exp(-AMORTIGUACION * dt)
        : e.balanceo + (1 - e.balanceo) * (1 - Math.exp(-RECUPERACION * dt));

    let piso = e.piso;
    let oscilacion = e.oscilacion;
    let derrumbada = false;
    let cajaFallida: number | null = null;

    if (caja !== null) {
      const vh = caja.vh + GRAVEDAD * dt;
      const h = caja.h - vh * dt;
      if (h > 0) {
        caja = { x: caja.x, h, vh };
      } else {
        const referencia = piso.length > 0 ? piso[piso.length - 1]! : 0.5;
        const desvio = Math.abs(caja.x - referencia);
        if (desvio > TOLERANCIA * ANCHO_CAJA) {
          derrumbada = true;
          cajaFallida = caja.x;
        } else {
          piso = [...piso, caja.x];
          oscilacion =
            desvio <= CASI_PERFECTO * ANCHO_CAJA
              ? Math.max(0, oscilacion - ESTABILIZA)
              : oscilacion + desvio;
          if (oscilacion > LIMITE_OSCILACION) derrumbada = true;
        }
        caja = null;
      }
    }

    return {
      gruaX,
      fase,
      balanceo,
      sujeta,
      caja,
      piso,
      oscilacion,
      derrumbada,
      cajaFallida,
      msDerrumbe: 0,
      tiempoMs: e.tiempoMs + dtMs,
      msDesdeSuelta: soltada ? 0 : e.msDesdeSuelta + dtMs,
    };
  },

  terminado: e => e.derrumbada && e.msDerrumbe >= DURACION_DERRUMBE_MS,
  puntaje: e => e.piso.length,
};
