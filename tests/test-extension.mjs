// Integridad de la extensión: manifiesto, permisos mínimos, archivos, CSP y la regla de «nada se escribe sin clic».
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { empaquetar, archivosDelPaquete } from '../scripts/empaquetar.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const leer = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
const manifest = JSON.parse(leer('manifest.json'));
const pkg = JSON.parse(leer('package.json'));

test('manifiesto MV3 con la misma versión que package.json y textos dentro de los límites de la tienda', () => {
  assert.equal(manifest.manifest_version, 3);
  assert.equal(manifest.version, pkg.version);
  assert.ok(manifest.name.length <= 75, 'nombre ≤ 75');
  assert.ok(manifest.short_name.length <= 12, 'nombre corto ≤ 12');
  assert.ok(manifest.description.length <= 132, 'descripción ≤ 132 (tiene ' + manifest.description.length + ')');
  assert.equal(manifest.background.service_worker, 'background.js');
  assert.equal(manifest.side_panel.default_path, 'panel.html');
});

test('permisos mínimos: sin acceso a páginas por defecto y sin scripts que corran solos', () => {
  assert.deepEqual([...manifest.permissions].sort(), ['activeTab', 'contextMenus', 'scripting', 'sidePanel', 'storage']);
  assert.equal(manifest.host_permissions, undefined, 'nada de host_permissions fijos');
  assert.deepEqual(manifest.optional_host_permissions, ['<all_urls>']);
  assert.equal(manifest.content_scripts, undefined, 'no se inyecta nada sin clic');
  assert.equal(manifest.content_security_policy, undefined, 'se usa la CSP por defecto de MV3');
  assert.equal(manifest.web_accessible_resources, undefined);
});

test('todos los archivos que nombra el manifiesto existen', () => {
  const rutas = [...Object.values(manifest.icons), ...Object.values(manifest.action.default_icon), manifest.background.service_worker, manifest.side_panel.default_path];
  for (const r of rutas) assert.ok(fs.existsSync(path.join(ROOT, r)), r);
});

test('el panel no carga nada remoto ni tiene código en línea (la CSP de MV3 lo bloquearía)', () => {
  const html = leer('panel.html');
  assert.doesNotMatch(html, /<script(?![^>]*\bsrc=)[^>]*>/i, 'sin <script> en línea');
  assert.doesNotMatch(html, /\son[a-z]+\s*=/i, 'sin onclick= y similares');
  assert.doesNotMatch(html, /(src|href)=["']https?:\/\/(?!github\.com\/Fjgl96)/i, 'sin recursos remotos');
  for (const f of ['panel.js', 'background.js', ...fs.readdirSync(path.join(ROOT, 'lib')).map(f => 'lib/' + f)]) {
    const js = leer(f);
    assert.doesNotMatch(js, /\beval\s*\(|new Function\s*\(/, f + ' sin eval');
    assert.doesNotMatch(js, /import\s*\(\s*['"]https?:/, f + ' sin código remoto');
    assert.doesNotMatch(js, /innerHTML\s*=/, f + ' sin innerHTML (el texto del modelo se pinta con textContent)');
  }
});

test('cada id que usa el panel existe en panel.html', () => {
  const html = leer('panel.html'), js = leer('panel.js');
  const ids = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));
  for (const [, id] of js.matchAll(/\$\('([^']+)'\)/g)) assert.ok(ids.has(id), 'falta #' + id);
});

test('solo el botón de escribir llama a escribirEnCampo, y solo lo hace ese clic', () => {
  const js = leer('panel.js');
  const usos = [...js.matchAll(/escribirEnCampo/g)].length;
  assert.equal(usos, 2, 'la importación y una sola llamada');
  const cuerpo = js.slice(js.indexOf('async function escribir()'), js.indexOf('async function copiar()'));
  assert.match(cuerpo, /func: escribirEnCampo/);
  assert.match(js, /\$\('btnEscribir'\)\.addEventListener\('click', escribir\)/);
  assert.equal([...js.matchAll(/addEventListener\('click', escribir\)/g)].length, 1);
});

test('el service worker no lee páginas ni llama al modelo', () => {
  const bg = leer('background.js');
  assert.doesNotMatch(bg, /executeScript|fetch\(|storage\./);
});

test('el paquete para la tienda lleva solo lo necesario', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'glm-browser-'));
  const r = empaquetar({ salida: tmp });
  const zip = fs.readFileSync(r.destino);
  // Lee el directorio central del zip y descomprime cada archivo para comprobar que es idéntico.
  const fin = zip.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
  let p = zip.readUInt32LE(fin + 16);
  const nombres = [];
  for (let i = 0; i < zip.readUInt16LE(fin + 10); i++) {
    const largoN = zip.readUInt16LE(p + 28), off = zip.readUInt32LE(p + 42), comp = zip.readUInt32LE(p + 20);
    const nombre = zip.toString('utf8', p + 46, p + 46 + largoN);
    const inicio = off + 30 + zip.readUInt16LE(off + 26);
    const datos = zlib.inflateRawSync(zip.subarray(inicio, inicio + comp));
    assert.deepEqual(datos, fs.readFileSync(path.join(ROOT, nombre)), nombre);
    nombres.push(nombre);
    p += 46 + largoN;
  }
  assert.deepEqual(nombres, archivosDelPaquete());
  assert.ok(nombres.includes('manifest.json') && nombres.includes('lib/pagina.js') && nombres.includes('img/icono-128.png'));
  assert.ok(!nombres.some(n => /^(tests|docs|scripts)\//.test(n) || n.endsWith('.md')), 'sin pruebas ni documentos');
});
