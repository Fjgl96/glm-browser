// Funciones que se inyectan en la pestaña con chrome.scripting.executeScript({ func }), solo cuando la persona
// hace clic. Cada una tiene que ser autónoma: Chrome serializa la función, así que no puede usar nada de afuera.
// Corren en el «mundo aislado» de la extensión: la página no ve sus variables, pero sí persisten entre llamadas
// en el mismo documento. Ahí se guarda el campo que se leyó, para escribir solo en ese y solo si no cambió.
//
// Reglas (cada una con su prueba en tests/test-pagina.mjs):
//   - nunca se leen contraseñas, códigos de un solo uso ni datos de tarjeta;
//   - escribir exige que el campo siga siendo el mismo y tenga el mismo texto que cuando se leyó;
//   - se escribe con insertText para que la página registre el cambio y Ctrl+Z lo deshaga.

export function leerPagina(maxTexto) {
  var max = maxTexto || 60000;
  var doc = document, win = window;
  function textoDe(el) { return el ? String(el.innerText || el.textContent || '') : ''; }
  function limpio(s) { return String(s || '').replace(/\r\n?/g, '\n').replace(/[ \t\u00a0]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); }
  function protegido(el) {
    var tipo = String(el.type || '').toLowerCase();
    var auto = String(el.autocomplete || (el.getAttribute && el.getAttribute('autocomplete')) || '').toLowerCase();
    return tipo === 'password' || tipo === 'hidden' || /cc-|one-time-code|current-password|new-password/.test(auto);
  }
  function tipoCampo(el) {
    if (!el || el === doc.body || el === doc.documentElement) return '';
    var tag = String(el.tagName || '').toUpperCase();
    if (tag === 'TEXTAREA') return 'textarea';
    if (tag === 'INPUT') {
      var t = String(el.type || 'text').toLowerCase();
      return t === 'text' || t === 'search' || t === '' ? 'input' : '';
    }
    if (el.isContentEditable) return 'editable';
    return '';
  }

  // Campo activo (donde está el cursor). Si el foco está dentro de un editor enriquecido, se sube hasta la raíz editable.
  var activo = doc.activeElement;
  var marco = !!activo && String(activo.tagName || '').toUpperCase() === 'IFRAME';
  while (activo && activo.isContentEditable && activo.parentElement && activo.parentElement.isContentEditable) activo = activo.parentElement;
  var campo = null, motivo = '';
  var tipo = tipoCampo(activo);
  var tagActivo = activo ? String(activo.tagName || '').toUpperCase() : '';
  if ((tagActivo === 'INPUT' || tagActivo === 'TEXTAREA') && protegido(activo)) motivo = 'protegido';
  else if (tipo) {
    var original = tipo === 'editable' ? textoDe(activo) : String(activo.value || '');
    var guardado = { el: activo, tipo: tipo, original: original, rango: null, inicio: null, fin: null };
    if (tipo === 'editable') {
      var s = win.getSelection && win.getSelection();
      if (s && s.rangeCount) guardado.rango = s.getRangeAt(0).cloneRange();
    } else {
      guardado.inicio = typeof activo.selectionStart === 'number' ? activo.selectionStart : original.length;
      guardado.fin = typeof activo.selectionEnd === 'number' ? activo.selectionEnd : original.length;
    }
    win.__yupana = guardado;
    var etiqueta = activo.getAttribute && (activo.getAttribute('aria-label') || activo.getAttribute('placeholder') || activo.getAttribute('name')) || '';
    var conSeleccion = tipo === 'editable'
      ? !!(guardado.rango && !guardado.rango.collapsed && activo.contains && activo.contains(guardado.rango.commonAncestorContainer))
      : guardado.fin > guardado.inicio;
    campo = { tipo: tipo, texto: original.slice(0, max), vacio: !original.trim(), conSeleccion: conSeleccion, etiqueta: String(etiqueta).slice(0, 80) };
  } else {
    win.__yupana = null;
  }

  // Selección: dentro de un campo de texto, getSelection no la ve; se toma de selectionStart/End.
  var seleccion = '';
  if (campo && tipo !== 'editable' && win.__yupana.fin > win.__yupana.inicio) seleccion = win.__yupana.original.slice(win.__yupana.inicio, win.__yupana.fin);
  else if (win.getSelection) seleccion = String(win.getSelection().toString() || '');

  // Texto de la página: el artículo o el contenido principal si tiene sustancia; si no, todo el body.
  var fuente = 'pagina', base = doc.body;
  var candidatos = ['article', 'main', '[role="main"]'];
  for (var i = 0; i < candidatos.length; i++) {
    var c = doc.querySelector(candidatos[i]);
    if (c && textoDe(c).trim().length >= 400) { base = c; fuente = 'principal'; break; }
  }
  var texto = limpio(textoDe(base));
  var largo = texto.length;
  return {
    titulo: String(doc.title || '').slice(0, 300),
    texto: texto.slice(0, max), largo: largo, recortado: largo > max, fuente: fuente,
    seleccion: limpio(seleccion).slice(0, max),
    campo: campo, motivo: motivo, marco: marco,
  };
}

// Escribe en el campo que se leyó. modo: 'reemplazar' (todo el contenido) o 'cursor' (donde estaba el cursor
// o la selección). Devuelve { ok } o { ok: false, codigo, error }.
export function escribirEnCampo(texto, modo) {
  var doc = document, win = window;
  var g = win.__yupana;
  if (!g || !g.el) return { ok: false, codigo: 'sin_campo', error: 'No hay un campo leído. Haz clic en el campo y vuelve a leer la página.' };
  var el = g.el;
  if (!el.isConnected) return { ok: false, codigo: 'desaparecio', error: 'El campo ya no está en la página. Vuelve a leer la página.' };
  var tag = String(el.tagName || '').toUpperCase();
  // La misma revisión que al leer, repetida justo antes de escribir y otra vez después de darle el foco: una página
  // puede cambiar el tipo o el autocompletado del campo entre la lectura y la escritura, o al recibir el foco (y
  // convertirlo en uno de contraseña, código o tarjeta). Vale para input y textarea.
  function sensible() {
    var tipoAhora = String(el.type || '').toLowerCase();
    var autoAhora = String(el.autocomplete || (el.getAttribute && el.getAttribute('autocomplete')) || '').toLowerCase();
    if ((tag === 'INPUT' || tag === 'TEXTAREA') && (tipoAhora === 'password' || tipoAhora === 'hidden' || /cc-|one-time-code|current-password|new-password/.test(autoAhora))) return { ok: false, codigo: 'protegido', error: 'Yupana no escribe en campos de contraseña, códigos ni datos de tarjeta.' };
    if (tag === 'INPUT' && g.tipo === 'input' && !(tipoAhora === 'text' || tipoAhora === 'search' || tipoAhora === '')) return { ok: false, codigo: 'cambio', error: 'El campo cambió desde que lo leí. Vuelve a leer la página.' };
    return null;
  }
  var problema = sensible();
  if (problema) return problema;
  var actual = g.tipo === 'editable' ? String(el.innerText || el.textContent || '') : String(el.value || '');
  if (actual !== g.original) return { ok: false, codigo: 'cambio', error: 'El campo cambió desde que lo leí. Vuelve a leer la página para no pisar lo que escribiste.' };
  var t = String(texto || '');
  if (tag === 'INPUT') t = t.replace(/\s*\n+\s*/g, ' ');

  el.focus && el.focus();
  // Después del foco, y justo antes de escribir, se repiten las cuatro condiciones: la página pudo reaccionar al foco.
  //   1) el campo sigue en la página; 2) el foco quedó en él (no en otro, ni en ninguno);
  //   3) sigue sin ser de contraseña, código o tarjeta; 4) su texto es exactamente el que se leyó.
  if (!el.isConnected) return { ok: false, codigo: 'desaparecio', error: 'El campo ya no está en la página. Vuelve a leer la página.' };
  var enFoco = doc.activeElement;
  if (!enFoco || (enFoco !== el && !(g.tipo === 'editable' && el.contains && el.contains(enFoco)))) return { ok: false, codigo: 'cambio', error: 'El foco no quedó en el campo que elegiste. Vuelve a leer la página.' };
  problema = sensible();
  if (problema) return problema;
  actual = g.tipo === 'editable' ? String(el.innerText || el.textContent || '') : String(el.value || '');
  if (actual !== g.original) return { ok: false, codigo: 'cambio', error: 'El campo cambió desde que lo leí. Vuelve a leer la página para no pisar lo que escribiste.' };
  var ok = false;
  if (g.tipo === 'editable') {
    var sel = win.getSelection && win.getSelection();
    if (sel) {
      var r;
      if (modo === 'cursor' && g.rango) r = g.rango;
      else { r = doc.createRange(); r.selectNodeContents(el); }
      sel.removeAllRanges(); sel.addRange(r);
    }
    ok = !!(doc.execCommand && doc.execCommand('insertText', false, t));
    if (!ok) {
      // Sin insertText (algunos editores lo bloquean, o la pestaña no tiene el foco): se reemplaza el texto y se avisa a la página.
      if (modo === 'cursor') return { ok: false, codigo: 'no_admite', error: 'Este editor no acepta texto insertado. Usa «Copiar» y pégalo tú.' };
      el.innerText = t;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      ok = true;
    }
  } else {
    var ini = modo === 'cursor' ? g.inicio : 0, fin = modo === 'cursor' ? g.fin : actual.length;
    if (el.setSelectionRange) el.setSelectionRange(ini, fin);
    ok = !!(doc.execCommand && doc.execCommand('insertText', false, t));
    if (!ok) {
      var nuevo = actual.slice(0, ini) + t + actual.slice(fin);
      var proto = tag === 'TEXTAREA' ? win.HTMLTextAreaElement && win.HTMLTextAreaElement.prototype : win.HTMLInputElement && win.HTMLInputElement.prototype;
      var desc = proto && Object.getOwnPropertyDescriptor(proto, 'value');
      // El setter nativo hace que React y otros frameworks noten el cambio.
      if (desc && desc.set) desc.set.call(el, nuevo); else el.value = nuevo;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      ok = true;
    }
  }
  // Un borrador se escribe una sola vez: para volver a escribir hay que leer la página de nuevo.
  win.__yupana = null;
  return { ok: ok };
}

// Lleva la vista a una cita y la selecciona. window.find busca también a través de varios nodos de texto.
export function irACita(cita) {
  var win = window;
  var s = String(cita || '');
  if (!s) return { ok: false };
  if (win.getSelection) win.getSelection().removeAllRanges();
  var hallada = !!(win.find && (win.find(s, false, false, true) || win.find(s.slice(0, 80), false, false, true)));
  return { ok: hallada };
}
