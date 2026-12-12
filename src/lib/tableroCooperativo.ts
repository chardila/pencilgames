// Cableado común de los juegos cooperativos: une la sesión simultánea con el
// marcado de TableroCooperativo.astro (lienzo, marcador, pantallas de pausa y
// fin, reinicio con confirmación), el tema claro/oscuro y el feedback. Cada
// juego solo aporta su motor y una función `dibujar`.

import { lanzarConfeti } from './confeti';
import { desbloquearAudio, emitirSenal } from './feedback';
import {
  iniciarSesionSimultanea,
  type Fase,
  type MotorSimultaneo,
  type SesionSimultanea,
} from './sesionSimultanea';

export interface Colores {
  jugador1: string;
  jugador2: string;
  acento: string;
  texto: string;
  linea: string;
  superficie: string;
}

export interface Geometria {
  /** Píxeles CSS del lienzo. */
  ancho: number;
  alto: number;
}

export interface ConfigTableroCooperativo<E> {
  slug: string;
  motor: MotorSimultaneo<E>;
  dibujar(ctx: CanvasRenderingContext2D, e: E, g: Geometria, c: Colores): void;
  /** Solo para pruebas e2e: se escribe en `data-huella` en cada pintado. */
  huella?(e: E): string;
}

export function mensajeDeCierre(r: { puntaje: number; record: number; esNuevo: boolean }): {
  titulo: string;
  detalle: string;
} {
  return {
    titulo: r.esNuevo ? '¡Nuevo récord de los dos!' : '¡Lo hicieron genial juntos!',
    detalle: `Puntos: ${r.puntaje} · Récord: ${r.record}`,
  };
}

function leerColores(): Colores {
  const css = getComputedStyle(document.documentElement);
  const v = (nombre: string): string => css.getPropertyValue(nombre).trim();
  return {
    jugador1: v('--color-player-1'),
    jugador2: v('--color-player-2'),
    acento: v('--color-accent'),
    texto: v('--color-text'),
    linea: v('--color-line'),
    superficie: v('--color-surface'),
  };
}

const ESPERA_BOTON_JUGAR_MS = 800;

export function montarTableroCooperativo<E>(config: ConfigTableroCooperativo<E>): SesionSimultanea {
  const el = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;
  const tablero = el('tablero-juego');
  const zonas = el('zonas');
  const lienzo = el<HTMLCanvasElement>('lienzo');
  const hudPuntaje = el('hud-puntaje');
  const hudRecord = el('hud-record');
  const overlay = el('overlay');
  const overlayMensaje = el('overlay-mensaje');
  const overlayJugar = el<HTMLButtonElement>('overlay-jugar');
  const confirmar = el('coop-confirmar-reinicio');
  const ctx = lienzo.getContext('2d')!;

  let colores = leerColores();
  let geo: Geometria = { ancho: 0, alto: 0 };
  let ultimo: { e: E } | null = null;
  let puntajePrevio = 0;
  let aspectoUsado = 1.6;
  let temporizadorBoton: ReturnType<typeof setTimeout> | null = null;

  function repintar(): void {
    if (!ultimo || geo.ancho === 0) return;
    ctx.clearRect(0, 0, geo.ancho, geo.alto);
    config.dibujar(ctx, ultimo.e, geo, colores);
  }

  const sesion = iniciarSesionSimultanea<E>({
    slug: config.slug,
    motor: config.motor,
    zonasEl: zonas,
    contexto: () => {
      aspectoUsado = geo.alto > 0 ? geo.ancho / geo.alto : 1.6;
      return { aspecto: aspectoUsado };
    },
    pintar(e, info) {
      ultimo = { e };
      const puntaje = config.motor.puntaje(e);
      if (info.fase === 'jugando' && puntaje > puntajePrevio) emitirSenal('toque');
      puntajePrevio = puntaje;
      if (config.huella) {
        const h = config.huella(e);
        if (tablero.dataset.huella !== h) tablero.dataset.huella = h;
      }
      hudPuntaje.textContent = String(puntaje);
      hudRecord.textContent = String(info.record);
      repintar();
    },
    alCambiarFase(fase: Fase) {
      tablero.dataset.fase = fase;
      document.documentElement.dataset.faseCoop = fase;
      if (temporizadorBoton) {
        clearTimeout(temporizadorBoton);
        temporizadorBoton = null;
      }
      overlayJugar.disabled = false;
      if (fase === 'pausa') {
        overlayMensaje.textContent = 'Pausa\nToquen para seguir';
        overlay.hidden = false;
      } else if (fase === 'fin') {
        overlayMensaje.textContent = '¡Se acabó!';
        overlay.hidden = false;
        // El `click` de compatibilidad del último toque no debe accionar el botón.
        overlayJugar.disabled = true;
        temporizadorBoton = setTimeout(() => {
          overlayJugar.disabled = false;
        }, ESPERA_BOTON_JUGAR_MS);
      } else {
        overlay.hidden = true;
      }
    },
    alTerminar(r) {
      const m = mensajeDeCierre(r);
      overlayMensaje.textContent = `${m.titulo}\n${m.detalle}`;
      if (r.esNuevo) {
        lanzarConfeti();
        emitirSenal('victoria');
      } else {
        emitirSenal('punto');
      }
    },
  });

  // Tamaño: el tablero nace dentro de un contenedor oculto, así que `resize`
  // no basta; un ResizeObserver avisa también al mostrarse.
  new ResizeObserver(entradas => {
    const r = entradas[0]?.contentRect;
    if (!r || r.width === 0 || r.height === 0) return;
    const dpr = window.devicePixelRatio || 1;
    lienzo.width = Math.round(r.width * dpr);
    lienzo.height = Math.round(r.height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const habiaTamano = geo.ancho !== 0;
    geo = { ancho: r.width, alto: r.height };
    // Girar la tableta a mitad de partida: pausa (solo actúa estando en juego).
    if (habiaTamano) sesion.pausar();
    // En «inicio» el mundo se recrea con el aspecto real (solo si cambió, para
    // no reiniciar sin motivo a los motores que ignoran el contexto).
    const aspecto = geo.ancho / geo.alto;
    if (sesion.fase() === 'inicio' && Math.abs(aspecto - aspectoUsado) > 0.01) sesion.reiniciar();
    repintar();
  }).observe(zonas);

  const alCambiarTema = (): void => {
    colores = leerColores();
    repintar();
  };
  new MutationObserver(alCambiarTema).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-tema'],
  });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', alCambiarTema);

  // El audio solo se activa con un gesto; `pointerdown` táctil no cuenta.
  zonas.addEventListener('pointerup', () => {
    desbloquearAudio();
  });

  overlayJugar.addEventListener('click', () => sesion.reiniciar());
  el('coop-reiniciar').addEventListener('click', () => {
    sesion.pausar();
    confirmar.hidden = false;
  });
  el('coop-confirmar-si').addEventListener('click', () => {
    confirmar.hidden = true;
    sesion.reiniciar();
  });
  el('coop-confirmar-no').addEventListener('click', () => {
    confirmar.hidden = true;
  });

  return sesion;
}
