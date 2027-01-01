// lib/cifras.js sigue la misma regla que Yupana para Word (acciones.mjs). Si glm-word está al lado (o glm-excel
// con su carpeta word/), se comprueba que las dos den lo mismo con cifras difíciles.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { numeros, faltantes } from '../lib/cifras.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const candidatos = [path.join(ROOT, '..', 'glm-word', 'acciones.mjs'), path.join(ROOT, '..', 'glm-excel', 'word', 'acciones.mjs')].filter(f => fs.existsSync(f));
const CASOS = ['1,2 millones', '1.200.000', '2,500', '25', '10 %', '1 %', 'S/ 4,8 MM', 'USD 3.5k', '2026 100', '1.234.567,89', '0,25', 'mil millones 3', '7\u00a0500'];

test('cifras: misma lectura que Yupana para Word', { skip: candidatos.length ? false : 'no hay glm-word al lado' }, async () => {
  for (const f of candidatos) {
    const word = await import(pathToFileURL(f).href);
    for (const c of CASOS) assert.deepEqual(numeros(c), word.numeros(c), c + ' en ' + f);
    assert.deepEqual(faltantes('Costo 2,500 y 10 %', 'Costo 25 y 1 %'), word.faltanCifras('Costo 2,500 y 10 %', 'Costo 25 y 1 %'));
  }
});

test('cifras: los casos base se leen por valor', () => {
  assert.equal(numeros('1,2 millones')[0].valor, 1200000);
  assert.equal(numeros('1.200.000')[0].valor, 1200000);
  assert.equal(numeros('2,500')[0].valor, 2500);
  assert.deepEqual(faltantes('2,500', '25'), ['2,500']);
});
