// Leñadores (cooperativo): dos leñadores talan el mismo tronco, uno a cada
// lado. Cada golpe corta el segmento de abajo; si ese segmento tiene una rama
// en TU lado, tropiezas y pierdes un segundo. La rama de un lado no estorba al
// otro leñador, así que se ayudan. Dura un tiempo fijo y termina celebrando lo
// talado, sin derrota. Motor puro y determinista.

import { crearAzar } from '../../lib/azar';
import type { MotorSimultaneo } from '../../lib/sesionSimultanea';

export const DURACION_MS = 45_000;
export const ATURDIMIENTO_MS = 1000;
/** Pausa mínima entre golpes de un mismo leñador: martillar sin mirar no gana. */
export const ENFRIAMIENTO_MS = 150;
/** Cuánto dura en pantalla el trozo cortado que sale volando. */
export const MS_TROZO = 600;

const SEGMENTOS_INICIALES = 10;
const SEGMENTOS_LIBRES_AL_PRINCIPIO = 2;
const MAX_RAMAS_SEGUIDAS = 3;
const PROBABILIDAD_RAMA_POR_LADO = 0.22;

export type Rama = 'izq' | 'der' | null;

export interface TrozoFx {
  rama: Rama;
  edadMs: number;
}

export interface EstadoLenadores {
  /** [0] es el segmento de abajo, el que se corta. Nunca hay ramas en ambos lados de uno. */
  segmentos: Rama[];
  trozos: number;
  tiempoRestanteMs: number;
  /** Por leñador (índice 0 = zona 1 = izquierdo). */
  aturdidoMs: [number, number];
  enfriamientoMs: [number, number];
  /** ms desde el último golpe efectivo de cada leñador (para animar el hachazo). */
  golpeMs: [number, number];
  /** Último trozo que cortó cada leñador, mientras sale volando. */
  trozoFx: [TrozoFx | null, TrozoFx | null];
  semilla: number;
  /** Segmentos generados hasta ahora: cada uno sale de (semilla, contador), sin estado oculto. */
  generados: number;
}

function siguienteSegmento(actuales: readonly Rama[], semilla: number, k: number): Rama {
  let racha = 0;
  for (let i = actuales.length - 1; i >= 0 && actuales[i] !== null; i--) racha++;
  if (racha >= MAX_RAMAS_SEGUIDAS) return null;
  const r = crearAzar((semilla + Math.imul(k, 0x9e3779b1)) >>> 0)();
  if (r < PROBABILIDAD_RAMA_POR_LADO) return 'izq';
  if (r < PROBABILIDAD_RAMA_POR_LADO * 2) return 'der';
  return null;
}

function avanzarTrozo(t: TrozoFx | null, dtMs: number): TrozoFx | null {
  if (t === null) return null;
  const edadMs = t.edadMs + dtMs;
  return edadMs >= MS_TROZO ? null : { ...t, edadMs };
}

export const motorLenadores: MotorSimultaneo<EstadoLenadores> = {
  crear(semilla) {
    const segmentos: Rama[] = [];
    for (let k = 0; k < SEGMENTOS_INICIALES; k++) {
      segmentos.push(
        k < SEGMENTOS_LIBRES_AL_PRINCIPIO ? null : siguienteSegmento(segmentos, semilla, k)
      );
    }
    return {
      segmentos,
      trozos: 0,
      tiempoRestanteMs: DURACION_MS,
      aturdidoMs: [0, 0],
      enfriamientoMs: [0, 0],
      golpeMs: [1e9, 1e9],
      trozoFx: [null, null],
      semilla,
      generados: SEGMENTOS_INICIALES,
    };
  },

  paso(e, dtMs, entradas) {
    if (e.tiempoRestanteMs <= 0) return e;

    const aturdidoMs: [number, number] = [
      Math.max(0, e.aturdidoMs[0] - dtMs),
      Math.max(0, e.aturdidoMs[1] - dtMs),
    ];
    const enfriamientoMs: [number, number] = [
      Math.max(0, e.enfriamientoMs[0] - dtMs),
      Math.max(0, e.enfriamientoMs[1] - dtMs),
    ];
    const golpeMs: [number, number] = [e.golpeMs[0] + dtMs, e.golpeMs[1] + dtMs];
    const trozoFx: [TrozoFx | null, TrozoFx | null] = [avanzarTrozo(e.trozoFx[0], dtMs), avanzarTrozo(e.trozoFx[1], dtMs)];
    let segmentos = e.segmentos;
    let generados = e.generados;
    let trozos = e.trozos;
    // La rama que queda abajo tras un corte de este mismo paso no la vio el otro leñador.
    let reveladaEnEstePaso = false;

    const golpes = entradas.filter(x => x.tipo === 'abajo').sort((a, b) => a.zona - b.zona);
    for (const golpe of golpes) {
      const i = golpe.zona - 1;
      if (aturdidoMs[i] > 0 || enfriamientoMs[i] > 0) continue;
      const lado: Rama = golpe.zona === 1 ? 'izq' : 'der';
      if (segmentos[0] === lado) {
        if (!reveladaEnEstePaso) aturdidoMs[i] = ATURDIMIENTO_MS;
        continue;
      }
      trozoFx[i] = { rama: segmentos[0] ?? null, edadMs: 0 };
      golpeMs[i] = 0;
      const resto = segmentos.slice(1);
      segmentos = [...resto, siguienteSegmento(resto, e.semilla, generados)];
      generados += 1;
      trozos += 1;
      enfriamientoMs[i] = ENFRIAMIENTO_MS;
      reveladaEnEstePaso = true;
    }

    return {
      segmentos,
      trozos,
      tiempoRestanteMs: Math.max(0, e.tiempoRestanteMs - dtMs),
      aturdidoMs,
      enfriamientoMs,
      golpeMs,
      trozoFx,
      semilla: e.semilla,
      generados,
    };
  },

  terminado: e => e.tiempoRestanteMs <= 0,
  puntaje: e => e.trozos,
};
