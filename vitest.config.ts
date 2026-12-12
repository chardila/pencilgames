import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    passWithNoTests: true,
    // Los fuzz (miles de partidas aleatorias) tardan ~3 s solos y pasaban de los 5 s por defecto
    // en cuanto otros archivos competían por CPU. El límite solo existe para cortar cuelgues.
    testTimeout: 30_000,
    // worker/ es un proyecto npm independiente con su propio vitest.config.ts
    // (pool @cloudflare/vitest-pool-workers, necesario para `cloudflare:test`).
    // Sin esta exclusión, el glob por defecto de este config también intenta
    // correr worker/test/*.test.ts con el pool de Node normal y falla en los
    // archivos que importan `cloudflare:test` (index.test.ts, room.test.ts).
    // Patrón `**/worker/**` (no solo `worker/**`) porque este repo también se
    // corre desde herramientas de worktree que anidan una copia completa del
    // checkout bajo `.claude/worktrees/<nombre>/` dentro del mismo árbol —
    // sin el `**/` inicial, ese `worker/` anidado no quedaba excluido y
    // `npm test` desde la raíz del checkout principal volvía a chocar con
    // `cloudflare:test` al recoger los tests del worktree anidado.
    exclude: ['**/node_modules/**', '**/worker/**', '**/e2e/**'],
    // Los `bot.test.ts` miden tiempo de reloj (p. ej. «< 30 ms por jugada»). Corriendo en
    // paralelo con el resto compiten por CPU y fallan de forma intermitente aunque el bot no
    // haya cambiado (medido: 17-23 fallos en la suite completa; 0-1 corriendo solos y en
    // serie). Por eso van en su propio proyecto y `npm test` los ejecuta aparte, sin
    // paralelismo entre archivos (ver `test:bots` en package.json).
    projects: [
      {
        extends: true,
        test: { name: 'resto', exclude: ['**/node_modules/**', '**/worker/**', '**/e2e/**', '**/bot.test.ts'] },
      },
      {
        extends: true,
        // `retry: 2`: aun solos, un tirón puntual (recolector de basura, planificador del SO en
        // equipos de 2 núcleos) pasa de 30 ms en ≈8 % de las corridas. Una regresión real es
        // persistente y falla las 3 veces; un tirón no.
        test: { name: 'bots', include: ['src/**/bot.test.ts'], retry: 2 },
      },
    ],
  },
});
