// core/ es una copia de yupana-core: nadie la edita a mano. Si yupana-core está al lado, además tiene que ser igual.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { verificar } from '../core/verificar.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CORE = path.join(ROOT, '..', 'yupana-core');

test('core/ es una copia sin tocar de yupana-core', () => {
  const r = verificar(path.join(ROOT, 'core'));
  assert.ok(r.ok, r.problemas.join('; '));
});

test('core/ es igual a yupana-core de la carpeta de al lado', { skip: !fs.existsSync(path.join(CORE, 'src')) && 'yupana-core no está en ../yupana-core' }, () => {
  const r = verificar(path.join(ROOT, 'core'), { contra: CORE });
  assert.ok(r.ok, r.problemas.join('; ') + '. Vuelve a copiar con node scripts/sincronizar.mjs en yupana-core.');
});

test('cada import de la extensión apunta a un archivo que viaja en el paquete', async () => {
  const { archivosDelPaquete } = await import('../scripts/empaquetar.mjs');
  const lista = archivosDelPaquete();
  for (const f of lista.filter((x) => x.endsWith('.js'))) {
    const js = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const m of js.matchAll(/from\s+['"](\.{1,2}\/[^'"]+)['"]/g)) {
      const destino = path.posix.normalize(path.posix.join(path.posix.dirname(f), m[1]));
      assert.ok(lista.includes(destino), `${f} importa ${m[1]}, que no viaja en el paquete`);
    }
  }
});
