// Récord compartido de los juegos cooperativos: una sola cifra por juego, de
// los dos niños juntos, guardada en el dispositivo. Mismo patrón de try/catch
// silencioso que marcador.ts: si localStorage no está disponible, no persiste
// pero no rompe la partida.

function clave(slug: string): string {
  return `pencilgames:record:${slug}`;
}

export function obtenerRecord(slug: string): number {
  try {
    const raw = localStorage.getItem(clave(slug));
    if (raw === null || !/^\d+$/.test(raw)) return 0;
    return Number(raw);
  } catch {
    return 0;
  }
}

export function registrarPuntaje(
  slug: string,
  puntaje: number
): { record: number; esNuevo: boolean } {
  const anterior = obtenerRecord(slug);
  const esNuevo = Number.isInteger(puntaje) && puntaje > anterior;
  if (!esNuevo) return { record: anterior, esNuevo: false };
  try {
    localStorage.setItem(clave(slug), String(puntaje));
  } catch {
    // No persiste, pero el cierre de la partida sigue mostrando el récord.
  }
  return { record: puntaje, esNuevo: true };
}
