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

// Todo lo que Chrome carga sale de los puntos de entrada (manifest.json y panel.html) y de ahí sigue cada import:
// estático (import … from, export … from), por efecto (import '…') o dinámico (import('…')). Cada archivo del
// grafo tiene que viajar en el paquete, y nada de lo que viaja puede ser solo de Node.
test('cada archivo que la extensión carga, desde sus puntos de entrada, viaja en el paquete', async () => {
  const { archivosDelPaquete } = await import('../scripts/empaquetar.mjs');
  const lista = archivosDelPaquete();
  const manifiesto = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const entradas = [manifiesto.background && manifiesto.background.service_worker, manifiesto.side_panel && manifiesto.side_panel.default_path,
    manifiesto.action && manifiesto.action.default_popup, manifiesto.options_page].filter(Boolean);
  assert.ok(entradas.length >= 2, 'el manifiesto declara el service worker y el panel');
  const pendientes = [...entradas], vistos = new Set();
  const reImport = /(?:^|[;\s}])(?:import|export)\s*(?:[\w*{}\s,$]+?\s*from\s*)?['"]([^'"]+)['"]|import\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  while (pendientes.length) {
    const f = pendientes.pop();
    if (vistos.has(f)) continue;
    vistos.add(f);
    assert.ok(lista.includes(f), `${f} se carga pero no viaja en el paquete`);
    const contenido = fs.readFileSync(path.join(ROOT, f), 'utf8');
    const refs = f.endsWith('.html')
      ? [...contenido.matchAll(/<script[^>]*\ssrc=["']([^"']+)["']/g)].map((m) => m[1])
      : [...contenido.matchAll(reImport)].map((m) => m[1] || m[2]);
    for (const ref of refs) {
      assert.ok(!/^node:/.test(ref), `${f} importa ${ref}, que no existe en el navegador`);
      assert.ok(/^\.{0,2}\//.test(ref) || /^[\w-]+\.js$/.test(ref), `${f} importa ${ref}: solo se permiten rutas relativas`);
      pendientes.push(path.posix.normalize(path.posix.join(path.posix.dirname(f), ref)));
    }
  }
  assert.ok(vistos.has('core/reintento.js') && vistos.has('lib/proveedor.js'), 'el grafo llega hasta core/');
  for (const f of lista.filter((x) => x.startsWith('core/'))) assert.ok(!/(env-node|bitacora|verificar)\./.test(f), `${f} es solo de Node y no debe viajar`);
});
