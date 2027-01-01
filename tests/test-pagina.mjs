import test from 'node:test';
import assert from 'node:assert/strict';
import { crearDocumento } from './dom-falso.mjs';
import { leerPagina, escribirEnCampo, irACita } from '../lib/pagina.js';

const largo = 'Texto del artículo con cifras: ventas de S/ 1,2 millones en 2026. '.repeat(10);

test('lee el contenido principal cuando tiene sustancia, y si no, todo el body', () => {
  let f = crearDocumento({ titulo: 'Nota', cuerpo: 'Menú Inicio\n' + largo + '\nPie', secciones: { article: largo } }); f.instalar();
  let l = leerPagina(60000);
  assert.equal(l.fuente, 'principal'); assert.equal(l.titulo, 'Nota'); assert.ok(!l.texto.includes('Menú'));
  f = crearDocumento({ cuerpo: 'Solo cuerpo', secciones: { main: 'corto' } }); f.instalar();
  l = leerPagina(60000);
  assert.equal(l.fuente, 'pagina'); assert.equal(l.texto, 'Solo cuerpo'); assert.equal(l.campo, null);
});

test('recorta una página larga y lo dice', () => {
  const f = crearDocumento({ cuerpo: 'x'.repeat(500) }); f.instalar();
  const l = leerPagina(100);
  assert.equal(l.texto.length, 100); assert.equal(l.recortado, true); assert.equal(l.largo, 500);
});

test('captura el campo activo (textarea) con su selección', () => {
  const f = crearDocumento({ cuerpo: 'Página' }); f.instalar();
  const ta = f.elemento('textarea', { value: 'Hola equipo, el monto es 2,500.', selectionStart: 0, selectionEnd: 4, attrs: { 'aria-label': 'Mensaje' } });
  ta.focus();
  const l = leerPagina(60000);
  assert.deepEqual(l.campo, { tipo: 'textarea', texto: 'Hola equipo, el monto es 2,500.', vacio: false, conSeleccion: true, etiqueta: 'Mensaje' });
  assert.equal(l.seleccion, 'Hola');
});

test('nunca lee contraseñas, códigos de un solo uso ni datos de tarjeta', () => {
  for (const props of [{ type: 'password', value: 'secreto' }, { type: 'text', autocomplete: 'one-time-code', value: '123456' }, { type: 'text', autocomplete: 'cc-number', value: '4111' }]) {
    const f = crearDocumento({ cuerpo: 'Login' }); f.instalar();
    f.elemento('input', props).focus();
    const l = leerPagina(60000);
    assert.equal(l.campo, null); assert.equal(l.motivo, 'protegido');
    assert.ok(!JSON.stringify(l).includes(props.value), 'el valor no sale de la página');
  }
});

test('un input de correo o número no cuenta como campo de texto', () => {
  const f = crearDocumento({ cuerpo: 'x' }); f.instalar();
  f.elemento('input', { type: 'email', value: 'a@b.pe' }).focus();
  assert.equal(leerPagina(60000).campo, null);
});

test('reemplaza el texto del campo con insertText y exige que no haya cambiado', () => {
  const f = crearDocumento({ cuerpo: 'x' }); f.instalar();
  const ta = f.elemento('textarea', { value: 'texto viejo', selectionStart: 11, selectionEnd: 11 }); ta.focus();
  leerPagina(60000);
  assert.deepEqual(escribirEnCampo('texto nuevo', 'reemplazar'), { ok: true });
  assert.equal(ta.value, 'texto nuevo');
  assert.ok(f.doc.comandos.includes('insertText'));
  // Un borrador se escribe una sola vez.
  assert.equal(escribirEnCampo('otra vez', 'reemplazar').codigo, 'sin_campo');
});

test('no pisa lo que la persona escribió después de leer', () => {
  const f = crearDocumento({ cuerpo: 'x' }); f.instalar();
  const ta = f.elemento('textarea', { value: 'borrador' }); ta.focus();
  leerPagina(60000);
  ta.value = 'borrador con más cosas';
  const r = escribirEnCampo('nuevo', 'reemplazar');
  assert.equal(r.ok, false); assert.equal(r.codigo, 'cambio'); assert.equal(ta.value, 'borrador con más cosas');
});

test('no escribe si el campo desapareció o si nunca se leyó', () => {
  let f = crearDocumento({ cuerpo: 'x' }); f.instalar();
  assert.equal(escribirEnCampo('x', 'reemplazar').codigo, 'sin_campo');
  const ta = f.elemento('textarea', { value: '' }); ta.focus();
  leerPagina(60000);
  ta.isConnected = false;
  assert.equal(escribirEnCampo('x', 'reemplazar').codigo, 'desaparecio');
});

test('modo cursor reemplaza solo la selección del campo', () => {
  const f = crearDocumento({ cuerpo: 'x' }); f.instalar();
  const ta = f.elemento('textarea', { value: 'uno dos tres', selectionStart: 4, selectionEnd: 7 }); ta.focus();
  leerPagina(60000);
  assert.equal(escribirEnCampo('DOS', 'cursor').ok, true);
  assert.equal(ta.value, 'uno DOS tres');
});

test('sin insertText usa el setter y avisa a la página con un evento input', () => {
  const f = crearDocumento({ cuerpo: 'x', insertText: false }); f.instalar();
  const inp = f.elemento('input', { value: 'a' }); inp.focus();
  leerPagina(60000);
  assert.equal(escribirEnCampo('línea 1\nlínea 2', 'reemplazar').ok, true);
  assert.equal(inp.value, 'línea 1 línea 2', 'un input de una línea no recibe saltos');
  assert.ok(inp.eventos.includes('input'));
});

test('editor enriquecido: sube a la raíz editable y reemplaza todo su texto', () => {
  const f = crearDocumento({ cuerpo: 'x' }); f.instalar();
  const raiz = f.elemento('div', { isContentEditable: true, innerText: 'Hola,\nte escribo', attrs: { 'aria-label': 'Cuerpo del mensaje' } });
  const hijo = f.elemento('div', { isContentEditable: true, parentElement: raiz, innerText: 'te escribo' });
  f.doc.activeElement = hijo;
  const l = leerPagina(60000);
  assert.equal(l.campo.tipo, 'editable'); assert.equal(l.campo.texto, 'Hola,\nte escribo'); assert.equal(l.campo.etiqueta, 'Cuerpo del mensaje');
  assert.equal(escribirEnCampo('Estimada Ana:\nGracias.', 'reemplazar').ok, true);
  assert.equal(raiz.innerText, 'Estimada Ana:\nGracias.');
});

test('editor enriquecido en modo cursor sin insertText no escribe a ciegas', () => {
  const f = crearDocumento({ cuerpo: 'x', insertText: false }); f.instalar();
  const ed = f.elemento('div', { isContentEditable: true, innerText: 'abc' }); ed.focus();
  f.seleccionar(ed, 1, 2, 'b');
  leerPagina(60000);
  const r = escribirEnCampo('X', 'cursor');
  assert.equal(r.ok, false); assert.equal(r.codigo, 'no_admite'); assert.equal(ed.innerText, 'abc');
});

test('ir a la cita usa window.find y dice si no la encontró', () => {
  const f = crearDocumento({ cuerpo: 'x' }); f.instalar();
  assert.equal(irACita('algo').ok, false);
  f.win.find = s => s === 'algo';
  assert.equal(irACita('algo').ok, true);
});

test('las funciones inyectadas no dependen de nada de afuera (Chrome las serializa)', () => {
  for (const fn of [leerPagina, escribirEnCampo, irACita]) {
    const copia = new Function('return (' + fn.toString() + ')')();
    const f = crearDocumento({ cuerpo: 'hola' }); f.instalar();
    assert.doesNotThrow(() => copia(1000));
  }
});

test('no escribe si la página convirtió el campo en uno de contraseña, código o tarjeta después de leerlo', () => {
  for (const cambio of [{ type: 'password' }, { autocomplete: 'one-time-code' }, { autocomplete: 'cc-number' }, { type: 'email' }]) {
    const f = crearDocumento({ cuerpo: 'x' }); f.instalar();
    const campo = f.elemento('input', { type: 'text', value: '', selectionStart: 0, selectionEnd: 0 }); campo.focus();
    assert.ok(leerPagina(60000).campo, 'al leer era un campo de texto');
    Object.assign(campo, cambio);
    const r = escribirEnCampo('hola', 'reemplazar');
    assert.equal(r.ok, false, JSON.stringify(cambio));
    assert.equal(campo.value, '', 'no escribió nada');
  }
});

test('un textarea con autocompletado sensible no se lee ni se escribe', () => {
  const f = crearDocumento({ cuerpo: 'x' }); f.instalar();
  const ta = f.elemento('textarea', { value: '', autocomplete: 'one-time-code', selectionStart: 0, selectionEnd: 0 }); ta.focus();
  const l = leerPagina(60000);
  assert.equal(l.campo, null); assert.equal(l.motivo, 'protegido');
  // Un textarea normal al leer que se vuelve sensible antes de escribir.
  const f2 = crearDocumento({ cuerpo: 'x' }); f2.instalar();
  const ta2 = f2.elemento('textarea', { value: '', selectionStart: 0, selectionEnd: 0 }); ta2.focus();
  assert.ok(leerPagina(60000).campo);
  ta2.autocomplete = 'cc-number';
  assert.equal(escribirEnCampo('hola', 'reemplazar').codigo, 'protegido');
  assert.equal(ta2.value, '');
});

test('no escribe si el campo se vuelve sensible al recibir el foco, o si el foco termina en otro campo', () => {
  const f = crearDocumento({ cuerpo: 'x' }); f.instalar();
  const campo = f.elemento('input', { type: 'text', value: '', selectionStart: 0, selectionEnd: 0 }); campo.focus();
  assert.ok(leerPagina(60000).campo);
  const focoOriginal = campo.focus;
  campo.focus = function () { focoOriginal.call(this); this.type = 'password'; };
  assert.equal(escribirEnCampo('hola', 'reemplazar').codigo, 'protegido');
  assert.equal(campo.value, '');

  const f2 = crearDocumento({ cuerpo: 'x' }); f2.instalar();
  const elegido = f2.elemento('input', { type: 'text', value: '', selectionStart: 0, selectionEnd: 0 }); elegido.focus();
  const otro = f2.elemento('input', { type: 'text', value: '', selectionStart: 0, selectionEnd: 0 });
  assert.ok(leerPagina(60000).campo);
  elegido.focus = function () { otro.focus(); };
  assert.equal(escribirEnCampo('hola', 'reemplazar').codigo, 'cambio');
  assert.equal(elegido.value, ''); assert.equal(otro.value, '');
});

test('no escribe si el texto cambia al recibir el foco, ni si el foco no queda en ningún campo', () => {
  const f = crearDocumento({ cuerpo: 'x' }); f.instalar();
  const ta = f.elemento('textarea', { value: 'texto leído', selectionStart: 11, selectionEnd: 11 }); ta.focus();
  assert.ok(leerPagina(60000).campo);
  const foco = ta.focus;
  ta.focus = function () { foco.call(this); this.value = 'lo que la página puso al enfocar'; };
  assert.equal(escribirEnCampo('borrador', 'reemplazar').codigo, 'cambio');
  assert.equal(ta.value, 'lo que la página puso al enfocar', 'no pisó el texto nuevo');

  const f2 = crearDocumento({ cuerpo: 'x' }); f2.instalar();
  const campo = f2.elemento('input', { type: 'text', value: '', selectionStart: 0, selectionEnd: 0 }); campo.focus();
  assert.ok(leerPagina(60000).campo);
  campo.focus = function () { f2.doc.activeElement = null; };
  assert.equal(escribirEnCampo('hola', 'reemplazar').codigo, 'cambio');
  assert.equal(campo.value, '');
});
