import { expect, type Page } from '@playwright/test';

export interface Adaptador {
  /** Hace una jugada legal en la partida recién arrancada. */
  jugar(page: Page): Promise<void>;
  /** Cadena que cambia cuando el estado observable de la partida cambia. */
  huella(page: Page): Promise<string>;
}

const CANDIDATOS = [
  '[data-indice]:not([data-ocupada="true"])',
  '[data-pos]',
  'button.casilla',
  '[role="gridcell"]',
].join(', ');

function generico(slug: string): Adaptador {
  return {
    async jugar(page) {
      const candidato = page.locator(`#tablero-juego :is(${CANDIDATOS})`).first();
      if ((await candidato.count()) === 0) throw new Error(`juego ${slug} sin adaptador e2e`);
      await candidato.click();
    },
    huella: page => page.locator('#tablero-juego').innerHTML(),
  };
}

const huellaDelTablero = (page: Page) => page.locator('#tablero-juego').innerHTML();

/** Fase de la partida y puntaje: cambia en cuanto un niño toca su mitad. */
const huellaCooperativa = (page: Page) =>
  page.evaluate(
    () =>
      `${document.getElementById('tablero-juego')?.dataset.fase}|${document.getElementById('hud-puntaje')?.textContent}`,
  );

/** Adaptador que hace clic en el primer elemento que coincide con `selector`. */
function clicEn(
  selector: string,
  antes?: (page: Page) => Promise<void>,
  opciones?: { force?: boolean },
): Adaptador {
  return {
    async jugar(page) {
      await antes?.(page);
      await page.locator(`#tablero-juego ${selector}`).first().click(opciones);
    },
    huella: huellaDelTablero,
  };
}

// Juegos cuyo marcado no cubre el adaptador genérico.
const ESPECIFICOS: Record<string, Adaptador> = {
  // Cooperativos de tiempo real: tocan las dos mitades; cambian la fase (y el puntaje).
  // Torre a dos: el niño 1 sujeta y arrastra la caja, el niño 2 la suelta.
  'torre-a-dos': {
    async jugar(page) {
      const zona = await page.locator('#zona-1').boundingBox();
      if (!zona) throw new Error('torre-a-dos sin #zona-1');
      const y = zona.y + zona.height / 2;
      await page.mouse.move(zona.x + zona.width * 0.3, y);
      await page.mouse.down();
      await page.mouse.move(zona.x + zona.width * 0.7, y, { steps: 4 });
      await page.mouse.up();
      await page.locator('#zona-2').click();
    },
    huella: huellaCooperativa,
  },
  // Leñadores: cada niño da un hachazo en su mitad.
  lenadores: {
    async jugar(page) {
      await page.locator('#zona-1').click();
      await page.locator('#zona-2').click();
    },
    huella: huellaCooperativa,
  },
  'globo-al-aire': {
    async jugar(page) {
      // El primer toque arranca la partida (su salto va hacia el centro de la mitad, donde
      // ya está el monigote: la x no cambia). Los siguientes, al 15 % de cada zona, deben
      // mover a los DOS monigotes.
      const huellaX = () => page.locator('#tablero-juego').getAttribute('data-huella');
      await page.locator('#zona-1').click();
      const [x1, x2] = ((await huellaX()) ?? '|').split('|');
      for (const zona of ['#zona-1', '#zona-2']) {
        const caja = (await page.locator(zona).boundingBox())!;
        await page.locator(zona).click({ position: { x: caja.width * 0.15, y: caja.height * 0.5 } });
      }
      await expect
        .poll(async () => {
          const [a, b] = ((await huellaX()) ?? '|').split('|');
          return a !== x1 && b !== x2;
        })
        .toBe(true);
    },
    huella: page =>
      page.evaluate(() => {
        const t = document.getElementById('tablero-juego');
        return `${t?.dataset.fase}|${document.getElementById('hud-puntaje')?.textContent}|${t?.dataset.huella}`;
      }),
  },
  'agujero-negro': clicEn('.posicion-an'),
  'bridg-it': clicEn('button[data-slot]'),
  'puntos-y-cajas': clicEn('button[data-tipo]'),
  conquista: clicEn('[data-interactivo="true"]'),
  triggle: clicEn('.punto .punto__halo'),
  // Los destinos legales pulsan (animación infinita): nunca están «estables».
  // Solo son jugables las casillas junto a un punto propio (la 0 no lo es).
  'puntos-caminantes': clicEn('button.casilla:not(:disabled)'),
  'gatos-salvajes': {
    jugar: async page => {
      await page.locator('#tablero-juego button.casilla:not(:disabled)').first().click();
      await page.locator('#wc-confirmar').click();
    },
    huella: huellaDelTablero,
  },
  snakes: clicEn('.snakes-grupo[data-destino="true"] .snakes-punto', undefined, { force: true }),
  chomp: clicEn('button[data-indice]:last-of-type'),
  // Primero hay que elegir un mapa; después, una región.
  col: clicEn('.col-region', async page => {
    const mapa = page.locator('.col-selector__mapa').first();
    if (await mapa.isVisible()) await mapa.click();
    await page.locator('.col-region').first().waitFor();
  }),
  // Colocación de flota: «Empezar» y «Barajar» cambian el tablero.
  battleship: {
    async jugar(page) {
      const empezar = page.locator('#empezar');
      if (await empezar.isVisible()) await empezar.click();
      await page.locator('#barajar').click();
    },
    huella: huellaDelTablero,
  },
};

export function adaptadorDe(slug: string): Adaptador {
  return ESPECIFICOS[slug] ?? generico(slug);
}
