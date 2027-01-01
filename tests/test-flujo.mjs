import test from 'node:test';
import assert from 'node:assert/strict';
import { armarSolicitud, destinoEscritura, textoResultado, paginaProhibida, explicarFalloLectura } from '../lib/flujo.js';

const paginaLarga = 'Contenido de la página. '.repeat(20);
const lectura = (extra = {}) => ({ titulo: 'T', texto: paginaLarga, seleccion: '', campo: null, ...extra });

test('resumir usa la selección si hay una de verdad; si no, la página', () => {
  assert.equal(armarSolicitud('resumir', lectura()).fuente, 'pagina');
  const sel = 'Un párrafo seleccionado que tiene más de cuarenta caracteres.';
  const s = armarSolicitud('resumir', lectura({ seleccion: sel }));
  assert.equal(s.fuente, 'seleccion'); assert.equal(s.texto, sel);
  assert.equal(armarSolicitud('resumir', lectura({ seleccion: 'corta' })).fuente, 'pagina');
});

test('reescribir toma el campo, o solo su selección', () => {
  const campo = { tipo: 'textarea', texto: 'Borrador completo', vacio: false, conSeleccion: false };
  assert.equal(armarSolicitud('reescribir', lectura({ campo })).texto, 'Borrador completo');
  const s = armarSolicitud('reescribir', lectura({ campo: { ...campo, conSeleccion: true }, seleccion: 'completo' }));
  assert.equal(s.texto, 'completo'); assert.equal(s.fuente, 'seleccion_campo');
  assert.equal(armarSolicitud('reescribir', lectura({ seleccion: 'texto suelto' })).fuente, 'seleccion');
});

test('redactar manda el campo como borrador y la página como contexto (si la persona quiere)', () => {
  const campo = { tipo: 'editable', texto: '', vacio: true, conSeleccion: false };
  const s = armarSolicitud('redactar', lectura({ campo }), { pedido: 'Responde' });
  assert.equal(s.texto, ''); assert.equal(s.contexto, paginaLarga); assert.equal(s.pedido, 'Responde');
  assert.equal(armarSolicitud('redactar', lectura({ campo }), { usarPagina: false }).contexto, '');
});

test('solo redactar y reescribir escriben, y solo si hubo un campo', () => {
  const vacio = { vacio: true, conSeleccion: false }, lleno = { vacio: false, conSeleccion: false };
  assert.equal(destinoEscritura('resumir', lectura({ campo: lleno })), null);
  assert.equal(destinoEscritura('preguntar', lectura({ campo: lleno })), null);
  assert.equal(destinoEscritura('redactar', lectura()), null);
  assert.deepEqual(destinoEscritura('redactar', lectura({ campo: vacio })), { modo: 'reemplazar', etiqueta: 'Insertar en el campo' });
  assert.equal(destinoEscritura('redactar', lectura({ campo: lleno })).etiqueta, 'Reemplazar el texto del campo');
  assert.equal(destinoEscritura('reescribir', lectura({ campo: { vacio: false, conSeleccion: true } })).modo, 'cursor');
  assert.equal(destinoEscritura('reescribir', lectura({ campo: vacio })), null);
});

test('texto para copiar', () => {
  assert.equal(textoResultado('resumir', { bloques: [{ tipo: 'parrafo', texto: 'A' }, { tipo: 'vineta', texto: 'B' }] }), 'A\n• B');
  assert.equal(textoResultado('preguntar', { respuesta: 'R', citas: [] }), 'R');
  assert.equal(textoResultado('redactar', { texto: 'X' }), 'X');
});

test('páginas del navegador y tiendas no se intentan leer', () => {
  for (const u of ['chrome://settings', 'edge://extensions', 'https://chromewebstore.google.com/detail/x', 'https://microsoftedge.microsoft.com/addons/x']) assert.equal(paginaProhibida(u), true, u);
  assert.equal(paginaProhibida('https://www.gob.pe'), false);
  assert.equal(paginaProhibida(undefined), false, 'sin permiso no sabemos la URL: se intenta y se explica el error');
  assert.equal(explicarFalloLectura(Error('Cannot access contents of the page. Extension manifest must request permission')).codigo, 'permiso');
  assert.equal(explicarFalloLectura(Error('No tab with id: 3')).codigo, 'sin_pestana');
});
