// Sesión de juego simultáneo (spec juegos cooperativos): dos niños juegan a la
// vez, sin turnos. Hermana de gameSession, que no se toca. Une el motor puro,
// el bucle de paso fijo, la entrada por mitades de pantalla, las fases
// (inicio → jugando ⇄ pausa → fin) y el récord compartido.

import { crearBucle } from './bucle';
import { obtenerRecord, registrarPuntaje } from './record';
import { liberarWakeLock, solicitarWakeLock } from './wakeLock';
import { enlazarZonas, type EntradaZona } from './zonas';

export type { EntradaZona } from './zonas';

/** Datos de pantalla que algunos motores usan al crear el mundo. */
export interface ContextoJuego {
  /** ancho / alto de la zona de juego */
  aspecto: number;
}

export interface MotorSimultaneo<E> {
  crear(semilla: number, contexto?: ContextoJuego): E;
  /** Puro: no muta `e`. */
  paso(e: E, dtMs: number, entradas: readonly EntradaZona[]): E;
  terminado(e: E): boolean;
  puntaje(e: E): number;
}

export type Fase = 'inicio' | 'jugando' | 'pausa' | 'fin';

export interface ConfigSesionSimultanea<E> {
  slug: string;
  motor: MotorSimultaneo<E>;
  zonasEl: HTMLElement;
  pintar(e: E, info: { fase: Fase; record: number }): void;
  alCambiarFase?(fase: Fase): void;
  alTerminar?(r: { puntaje: number; record: number; esNuevo: boolean }): void;
  semilla?: () => number;
  contexto?: () => ContextoJuego;
  fabricaBucle?: typeof crearBucle;
}

export interface SesionSimultanea {
  fase(): Fase;
  pausar(): void;
  reiniciar(): void;
  destruir(): void;
}

export function iniciarSesionSimultanea<E>(config: ConfigSesionSimultanea<E>): SesionSimultanea {
  const { slug, motor, zonasEl } = config;
  const semilla = config.semilla ?? (() => Date.now());

  let estado = motor.crear(semilla(), config.contexto?.());
  let fase: Fase = 'inicio';
  let record = obtenerRecord(slug);
  let pendientes: EntradaZona[] = [];

  function cambiarFase(nueva: Fase): void {
    fase = nueva;
    config.alCambiarFase?.(nueva);
  }

  function pintar(): void {
    config.pintar(estado, { fase, record });
  }

  const bucle = (config.fabricaBucle ?? crearBucle)({
    paso: dt => {
      if (fase !== 'jugando') return;
      const entradas = pendientes;
      pendientes = [];
      estado = motor.paso(estado, dt, entradas);
      if (motor.terminado(estado)) terminar();
    },
    pintar,
  });

  function terminar(): void {
    bucle.pausar();
    void liberarWakeLock();
    const resultado = registrarPuntaje(slug, motor.puntaje(estado));
    record = resultado.record;
    cambiarFase('fin');
    config.alTerminar?.({
      puntaje: motor.puntaje(estado),
      record: resultado.record,
      esNuevo: resultado.esNuevo,
    });
    pintar();
  }

  function empezarOReanudar(): void {
    cambiarFase('jugando');
    void solicitarWakeLock();
    bucle.iniciar();
  }

  const enlace = enlazarZonas(zonasEl, e => {
    if (fase === 'fin') return;
    if (fase === 'pausa') {
      if (e.tipo === 'abajo') empezarOReanudar();
      return;
    }
    if (fase === 'inicio') {
      if (e.tipo !== 'abajo') return;
      empezarOReanudar();
    }
    pendientes.push(e);
  });

  function pausar(): void {
    if (fase !== 'jugando') return;
    bucle.pausar();
    // El `pointerup` de un dedo apoyado nunca llegará al motor (se descarta el
    // seguimiento): se le avisa como levantado en cuanto se reanude.
    pendientes = enlace
      .limpiarPunteros()
      .map(zona => ({ zona, tipo: 'arriba' as const, x: 0.5, y: 0.5 }));
    void liberarWakeLock();
    cambiarFase('pausa');
    pintar();
  }

  const alCambiarVisibilidad = (): void => {
    if (document.hidden) pausar();
  };
  document.addEventListener('visibilitychange', alCambiarVisibilidad);
  window.addEventListener('pagehide', pausar);
  window.addEventListener('blur', pausar);

  function reiniciar(): void {
    bucle.pausar();
    enlace.limpiarPunteros();
    void liberarWakeLock();
    estado = motor.crear(semilla(), config.contexto?.());
    pendientes = [];
    record = obtenerRecord(slug);
    cambiarFase('inicio');
    pintar();
  }

  function destruir(): void {
    bucle.pausar();
    enlace.desenlazar();
    document.removeEventListener('visibilitychange', alCambiarVisibilidad);
    window.removeEventListener('pagehide', pausar);
    window.removeEventListener('blur', pausar);
    void liberarWakeLock();
  }

  pintar();

  return { fase: () => fase, pausar, reiniciar, destruir };
}
