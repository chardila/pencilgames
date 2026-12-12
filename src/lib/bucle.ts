// Bucle de paso fijo para los juegos de tiempo real: la lógica avanza en pasos
// iguales (determinista, fácil de probar) y el pintado va una vez por
// fotograma. Un fotograma muy largo (pestaña dormida) se recorta a `maxDtMs`
// y al reanudar tras una pausa no se acumula el tiempo en pausa.

export interface OpcionesBucle {
  paso: (dtMs: number) => void;
  pintar: () => void;
  pasoFijoMs?: number;
  maxDtMs?: number;
  raf?: (cb: (t: number) => void) => number;
  caf?: (id: number) => void;
}

export interface Bucle {
  iniciar(): void;
  pausar(): void;
  activo(): boolean;
}

export function crearBucle(opts: OpcionesBucle): Bucle {
  const pasoFijoMs = opts.pasoFijoMs ?? 1000 / 60;
  const maxDtMs = opts.maxDtMs ?? 100;

  let enMarcha = false;
  let idPendiente: number | null = null;
  let ultimo: number | null = null;
  let acumulado = 0;

  // Resueltos al usarse, no al importar: en node (tests) no existen.
  const pedir = (cb: (t: number) => void): number =>
    (opts.raf ?? requestAnimationFrame)(cb);
  const cancelar = (id: number): void => (opts.caf ?? cancelAnimationFrame)(id);

  function fotograma(t: number): void {
    idPendiente = null;
    if (!enMarcha) return;
    if (ultimo !== null) {
      acumulado += Math.min(t - ultimo, maxDtMs);
      while (acumulado >= pasoFijoMs) {
        opts.paso(pasoFijoMs);
        acumulado -= pasoFijoMs;
      }
    }
    ultimo = t;
    opts.pintar();
    if (enMarcha) idPendiente = pedir(fotograma);
  }

  return {
    iniciar() {
      if (enMarcha) return;
      enMarcha = true;
      ultimo = null;
      acumulado = 0;
      idPendiente = pedir(fotograma);
    },
    pausar() {
      enMarcha = false;
      if (idPendiente !== null) {
        cancelar(idPendiente);
        idPendiente = null;
      }
    },
    activo: () => enMarcha,
  };
}
