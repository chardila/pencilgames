import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('./wakeLock', () => ({
  solicitarWakeLock: vi.fn(async () => true),
  liberarWakeLock: vi.fn(async () => {}),
}));

import { solicitarWakeLock, liberarWakeLock } from './wakeLock';
import { iniciarSesionSimultanea, type MotorSimultaneo } from './sesionSimultanea';
import type { OpcionesBucle } from './bucle';
import type { EntradaZona } from './zonas';

interface EstadoFalso {
  pasos: number;
  toques: number;
  entradasRecibidas: EntradaZona[];
}

// Motor falso: cuenta pasos y toques `abajo`; termina al llegar a 3 toques.
const motorFalso: MotorSimultaneo<EstadoFalso> = {
  crear: () => ({ pasos: 0, toques: 0, entradasRecibidas: [] }),
  paso: (e, _dt, entradas) => ({
    pasos: e.pasos + 1,
    toques: e.toques + entradas.filter(x => x.tipo === 'abajo').length,
    entradasRecibidas: [...e.entradasRecibidas, ...entradas],
  }),
  terminado: e => e.toques >= 3,
  puntaje: e => e.toques,
};

class MemoryStorage {
  private store = new Map<string, string>();
  getItem(k: string): string | null {
    return this.store.has(k) ? this.store.get(k)! : null;
  }
  setItem(k: string, v: string): void {
    this.store.set(k, v);
  }
}

function crearBucleFalso() {
  const estado = { creados: 0, iniciados: 0, pausados: 0, enMarcha: false };
  let opts!: OpcionesBucle;
  const fabrica = (o: OpcionesBucle) => {
    estado.creados++;
    opts = o;
    return {
      iniciar() {
        if (estado.enMarcha) return;
        estado.enMarcha = true;
        estado.iniciados++;
      },
      pausar() {
        estado.enMarcha = false;
        estado.pausados++;
      },
      activo: () => estado.enMarcha,
    };
  };
  return {
    fabrica,
    estado,
    /** Simula un fotograma: un paso lógico y un pintado, solo si está en marcha. */
    avanzar(dt = 16) {
      if (!estado.enMarcha) return;
      opts.paso(dt);
      opts.pintar();
    },
  };
}

function crearZonasEl(): HTMLElement {
  const el = new EventTarget() as unknown as HTMLElement;
  Object.assign(el, {
    style: {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1000, height: 500 }),
    setPointerCapture: () => {},
  });
  return el;
}

let idPuntero = 0;
function tocar(el: HTMLElement, zona: 1 | 2): void {
  const e = Object.assign(new Event('pointerdown', { cancelable: true }), {
    pointerId: ++idPuntero,
    clientX: zona === 1 ? 100 : 900,
    clientY: 250,
    button: 0,
  });
  el.dispatchEvent(e);
}

function montar() {
  const doc = Object.assign(new EventTarget(), { hidden: false });
  const win = new EventTarget();
  vi.stubGlobal('document', doc);
  vi.stubGlobal('window', win);
  vi.stubGlobal('localStorage', new MemoryStorage() as unknown as Storage);

  const bucle = crearBucleFalso();
  const zonasEl = crearZonasEl();
  const pintar = vi.fn();
  const alTerminar = vi.fn();
  const alCambiarFase = vi.fn();
  const sesion = iniciarSesionSimultanea<EstadoFalso>({
    slug: 'prueba',
    motor: motorFalso,
    zonasEl,
    pintar,
    alTerminar,
    alCambiarFase,
    semilla: () => 1,
    fabricaBucle: bucle.fabrica,
  });
  const ultimoEstado = () => pintar.mock.calls.at(-1)![0] as EstadoFalso;
  return { sesion, bucle, zonasEl, pintar, alTerminar, alCambiarFase, doc, win, ultimoEstado };
}

describe('iniciarSesionSimultanea', () => {
  beforeEach(() => {
    vi.mocked(solicitarWakeLock).mockClear();
    vi.mocked(liberarWakeLock).mockClear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('arranca en fase inicio, con el estado pintado y el bucle sin arrancar', () => {
    const { sesion, bucle, pintar } = montar();
    expect(sesion.fase()).toBe('inicio');
    expect(bucle.estado.enMarcha).toBe(false);
    expect(pintar).toHaveBeenCalledTimes(1);
    expect(pintar.mock.calls[0][1]).toEqual({ fase: 'inicio', record: 0 });
  });

  it('el primer toque pasa a jugando, arranca el bucle y llega al motor', () => {
    const { sesion, bucle, zonasEl, ultimoEstado, alCambiarFase } = montar();
    tocar(zonasEl, 1);
    expect(sesion.fase()).toBe('jugando');
    expect(bucle.estado.enMarcha).toBe(true);
    expect(alCambiarFase).toHaveBeenLastCalledWith('jugando');
    expect(solicitarWakeLock).toHaveBeenCalledTimes(1);
    bucle.avanzar();
    expect(ultimoEstado().toques).toBe(1);
  });

  it('los toques de ambas zonas en el mismo fotograma llegan al motor sin perderse ni duplicarse', () => {
    const { bucle, zonasEl, ultimoEstado } = montar();
    tocar(zonasEl, 1);
    tocar(zonasEl, 2);
    bucle.avanzar();
    expect(ultimoEstado().entradasRecibidas.map(e => e.zona)).toEqual([1, 2]);
    bucle.avanzar();
    expect(ultimoEstado().toques).toBe(2);
  });

  it('visibilitychange con hidden pausa y libera el wake lock', () => {
    const { sesion, bucle, zonasEl, doc } = montar();
    tocar(zonasEl, 1);
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(sesion.fase()).toBe('pausa');
    expect(bucle.estado.enMarcha).toBe(false);
    expect(liberarWakeLock).toHaveBeenCalled();
  });

  it('visibilitychange sin hidden no pausa', () => {
    const { sesion, zonasEl, doc } = montar();
    tocar(zonasEl, 1);
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(sesion.fase()).toBe('jugando');
  });

  it.each(['pagehide', 'blur'])('%s también pausa', tipo => {
    const { sesion, zonasEl, win } = montar();
    tocar(zonasEl, 1);
    win.dispatchEvent(new Event(tipo));
    expect(sesion.fase()).toBe('pausa');
  });

  it('en inicio, pausar y los eventos de pausa se ignoran', () => {
    const { sesion, doc, win } = montar();
    sesion.pausar();
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    win.dispatchEvent(new Event('blur'));
    expect(sesion.fase()).toBe('inicio');
  });

  it('en fin, los eventos de pausa se ignoran', () => {
    const { sesion, bucle, zonasEl, win } = montar();
    for (let i = 0; i < 3; i++) tocar(zonasEl, 1);
    bucle.avanzar();
    expect(sesion.fase()).toBe('fin');
    win.dispatchEvent(new Event('blur'));
    sesion.pausar();
    expect(sesion.fase()).toBe('fin');
  });

  it('pausar() explícito pausa desde jugando', () => {
    const { sesion, zonasEl } = montar();
    tocar(zonasEl, 2);
    sesion.pausar();
    expect(sesion.fase()).toBe('pausa');
  });

  it('un toque en pausa reanuda sin entregar la entrada al motor', () => {
    const { sesion, bucle, zonasEl, ultimoEstado } = montar();
    tocar(zonasEl, 1);
    bucle.avanzar();
    sesion.pausar();
    tocar(zonasEl, 1);
    expect(sesion.fase()).toBe('jugando');
    expect(bucle.estado.enMarcha).toBe(true);
    bucle.avanzar();
    expect(ultimoEstado().toques).toBe(1);
  });

  it('un dedo sujeto durante una pausa se avisa al motor como levantado al reanudar', () => {
    const { sesion, bucle, zonasEl, ultimoEstado } = montar();
    tocar(zonasEl, 1); // niño 1 apoya el dedo y lo mantiene
    bucle.avanzar();
    sesion.pausar(); // la pausa descarta el seguimiento: el pointerup real nunca llegará
    tocar(zonasEl, 2); // el niño 2 reanuda
    expect(sesion.fase()).toBe('jugando');
    bucle.avanzar();
    expect(ultimoEstado().entradasRecibidas.some(x => x.zona === 1 && x.tipo === 'arriba')).toBe(true);
  });

  it('al terminar llama alTerminar una sola vez y guarda el récord', () => {
    const { sesion, bucle, zonasEl, alTerminar } = montar();
    for (let i = 0; i < 3; i++) tocar(zonasEl, 1);
    bucle.avanzar();
    expect(sesion.fase()).toBe('fin');
    expect(bucle.estado.enMarcha).toBe(false);
    expect(alTerminar).toHaveBeenCalledTimes(1);
    expect(alTerminar).toHaveBeenCalledWith({ puntaje: 3, record: 3, esNuevo: true });
    expect(localStorage.getItem('pencilgames:record:prueba')).toBe('3');
    // Un fotograma sobrante del bucle no registra de nuevo.
    bucle.estado.enMarcha = true;
    bucle.avanzar();
    expect(alTerminar).toHaveBeenCalledTimes(1);
  });

  it('en fin los toques no llegan al motor hasta reiniciar', () => {
    const { sesion, bucle, zonasEl, ultimoEstado } = montar();
    for (let i = 0; i < 3; i++) tocar(zonasEl, 1);
    bucle.avanzar();
    tocar(zonasEl, 2);
    expect(sesion.fase()).toBe('fin');
    sesion.reiniciar();
    expect(sesion.fase()).toBe('inicio');
    tocar(zonasEl, 2);
    bucle.avanzar();
    expect(ultimoEstado().toques).toBe(1);
  });

  it('reiniciar dos veces seguidas deja un solo bucle y un estado nuevo', () => {
    const { sesion, bucle, zonasEl, ultimoEstado } = montar();
    tocar(zonasEl, 1);
    bucle.avanzar();
    sesion.reiniciar();
    sesion.reiniciar();
    expect(bucle.estado.creados).toBe(1);
    expect(bucle.estado.enMarcha).toBe(false);
    expect(sesion.fase()).toBe('inicio');
    expect(ultimoEstado().toques).toBe(0);
  });

  it('tras terminar, el récord guardado aparece en el siguiente pintado', () => {
    const { sesion, bucle, zonasEl, pintar } = montar();
    for (let i = 0; i < 3; i++) tocar(zonasEl, 1);
    bucle.avanzar();
    sesion.reiniciar();
    expect(pintar.mock.calls.at(-1)![1]).toEqual({ fase: 'inicio', record: 3 });
  });

  it('destruir desenlaza la entrada, para el bucle y quita los oyentes', () => {
    const { sesion, bucle, zonasEl, doc, win } = montar();
    tocar(zonasEl, 1);
    sesion.destruir();
    expect(bucle.estado.enMarcha).toBe(false);
    tocar(zonasEl, 1);
    expect(bucle.estado.enMarcha).toBe(false);
    doc.hidden = true;
    doc.dispatchEvent(new Event('visibilitychange'));
    win.dispatchEvent(new Event('blur'));
    expect(sesion.fase()).toBe('jugando'); // nadie escuchó la pausa
    expect(liberarWakeLock).toHaveBeenCalled();
  });
});

describe('contexto de pantalla', () => {
  function montarConContexto(contexto?: () => { aspecto: number }) {
    const doc = Object.assign(new EventTarget(), { hidden: false });
    vi.stubGlobal('document', doc);
    vi.stubGlobal('window', new EventTarget());
    vi.stubGlobal('localStorage', new MemoryStorage() as unknown as Storage);
    const llamadas: unknown[][] = [];
    const motor: MotorSimultaneo<EstadoFalso> = {
      ...motorFalso,
      crear: (...args: unknown[]) => {
        llamadas.push(args);
        return { pasos: 0, toques: 0, entradasRecibidas: [] };
      },
    };
    const sesion = iniciarSesionSimultanea<EstadoFalso>({
      slug: 'prueba',
      motor,
      zonasEl: crearZonasEl(),
      pintar: vi.fn(),
      contexto,
      fabricaBucle: crearBucleFalso().fabrica,
    });
    return { sesion, llamadas };
  }

  it('crear recibe el contexto al iniciar y lo relee tras reiniciar', () => {
    let aspecto = 1.5;
    const { sesion, llamadas } = montarConContexto(() => ({ aspecto }));
    expect(llamadas[0][1]).toEqual({ aspecto: 1.5 });
    aspecto = 1.2;
    sesion.reiniciar();
    expect(llamadas[1][1]).toEqual({ aspecto: 1.2 });
  });

  it('sin config.contexto, crear recibe undefined como segundo argumento', () => {
    const { llamadas } = montarConContexto();
    expect(llamadas[0][1]).toBeUndefined();
  });
});
