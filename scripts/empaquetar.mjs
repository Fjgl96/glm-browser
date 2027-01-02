// Arma el .zip que se sube a la Chrome Web Store y a Edge Add-ons: solo los archivos que usa la extensión
// (sin pruebas, documentos ni scripts). Sin dependencias: escribe el zip con zlib de Node.
//   node scripts/empaquetar.mjs            → dist/glm-browser-<versión>.zip
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export function archivosDelPaquete(raiz = ROOT) {
  const fijos = ['manifest.json', 'background.js', 'panel.html', 'panel.css', 'panel.js', 'LICENSE'];
  const lib = readdirSync(join(raiz, 'lib')).filter(f => f.endsWith('.js')).map(f => 'lib/' + f);
  // core/: copia de yupana-core (solo los .js; verificar.mjs es para las pruebas y no viaja).
  const core = readdirSync(join(raiz, 'core')).filter(f => f.endsWith('.js')).map(f => 'core/' + f);
  const img = readdirSync(join(raiz, 'img')).filter(f => /^icono(-\d+\.png|\.svg)$/.test(f)).map(f => 'img/' + f);
  return [...fijos, ...lib.sort(), ...core.sort(), ...img.sort()];
}

const TABLA = new Uint32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
function crc32(buf) { let c = 0xffffffff; for (const b of buf) c = TABLA[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

export function crearZip(entradas) {
  const partes = [], central = [];
  let offset = 0;
  // Fecha fija (1-ene-2027): el mismo código da el mismo zip.
  const hora = 0, fecha = ((2027 - 1980) << 9) | (1 << 5) | 1;
  for (const { nombre, datos } of entradas) {
    const n = Buffer.from(nombre, 'utf8');
    const comp = deflateRawSync(datos, { level: 9 });
    const crc = crc32(datos);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6); local.writeUInt16LE(8, 8);
    local.writeUInt16LE(hora, 10); local.writeUInt16LE(fecha, 12); local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(comp.length, 18); local.writeUInt32LE(datos.length, 22); local.writeUInt16LE(n.length, 26); local.writeUInt16LE(0, 28);
    partes.push(local, n, comp);
    const c = Buffer.alloc(46);
    c.writeUInt32LE(0x02014b50, 0); c.writeUInt16LE(20, 4); c.writeUInt16LE(20, 6); c.writeUInt16LE(0x0800, 8); c.writeUInt16LE(8, 10);
    c.writeUInt16LE(hora, 12); c.writeUInt16LE(fecha, 14); c.writeUInt32LE(crc, 16); c.writeUInt32LE(comp.length, 20); c.writeUInt32LE(datos.length, 24);
    c.writeUInt16LE(n.length, 28); c.writeUInt32LE(offset, 42);
    central.push(c, n);
    offset += 30 + n.length + comp.length;
  }
  const dir = Buffer.concat(central);
  const fin = Buffer.alloc(22);
  fin.writeUInt32LE(0x06054b50, 0); fin.writeUInt16LE(entradas.length, 8); fin.writeUInt16LE(entradas.length, 10);
  fin.writeUInt32LE(dir.length, 12); fin.writeUInt32LE(offset, 16);
  return Buffer.concat([...partes, dir, fin]);
}

export function empaquetar({ raiz = ROOT, salida = join(ROOT, 'dist') } = {}) {
  const version = JSON.parse(readFileSync(join(raiz, 'manifest.json'), 'utf8')).version;
  const archivos = archivosDelPaquete(raiz);
  const zip = crearZip(archivos.map(nombre => ({ nombre, datos: readFileSync(join(raiz, nombre)) })));
  mkdirSync(salida, { recursive: true });
  const destino = join(salida, `glm-browser-${version}.zip`);
  writeFileSync(destino, zip);
  return { destino, archivos, bytes: zip.length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const r = empaquetar();
  console.log(`Listo: ${r.destino} (${r.archivos.length} archivos, ${(r.bytes / 1024).toFixed(1)} KB)`);
}
