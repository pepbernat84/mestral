/**
 * tests/helpers.ts
 *
 * Utilitats compartides per a les proves. Sense dependències: fan servir
 * l'executor de proves integrat de Node (`node --test`), que no cal instal·lar.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';

/** Declara una comprovació amb nom llegible. */
export function check(name: string, condition: boolean, detail = ''): void {
  test(name, () => {
    assert.ok(condition, detail || name);
  });
}

/** Igual, per a comprovacions que necessiten esperar (xifrat, lectura de fitxers...). */
export function checkAsync(name: string, run: () => Promise<boolean>, detail = ''): void {
  test(name, async () => {
    assert.ok(await run(), detail || name);
  });
}

export { test, assert };
