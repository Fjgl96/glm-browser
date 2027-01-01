// Decisiones del panel, sin DOM ni chrome.*: qué texto se manda al modelo en cada acción y dónde se puede escribir
// el resultado. Así se prueban en Node (tests/test-flujo.mjs) y el panel solo dibuja.

// lectura: lo que devuelve leerPagina() en la pestaña.
// opciones: { pedido, tono, formato, usarSeleccion, usarPagina }
export function armarSolicitud(accion, lectura, opciones = {}) {
  const l = lectura || {};
  const campo = l.campo || null;
  const sel = (l.seleccion || '').trim();
  const base = { accion, pedido: opciones.pedido || '', tono: opciones.tono, formato: opciones.formato, titulo: l.titulo || '' };
  if (accion === 'resumir' || accion === 'preguntar') {
    const usarSel = opciones.usarSeleccion !== false && sel.length >= 40 && !(campo && campo.conSeleccion);
    return { ...base, texto: usarSel ? sel : l.texto || '', fuente: usarSel ? 'seleccion' : 'pagina' };
  }
  if (accion === 'reescribir') {
    if (campo && !campo.vacio) return { ...base, texto: campo.conSeleccion ? sel : campo.texto, fuente: campo.conSeleccion ? 'seleccion_campo' : 'campo' };
    return { ...base, texto: sel, fuente: 'seleccion' };
  }
  // redactar: el texto del campo es el borrador que la persona empezó; la página, el contexto (por ejemplo, el correo que responde).
  const contexto = opciones.usarPagina === false ? '' : (sel.length >= 40 && !(campo && campo.conSeleccion) ? sel : l.texto || '');
  return { ...base, texto: campo ? (campo.conSeleccion ? sel : campo.texto) : '', contexto, fuente: campo ? 'campo' : 'sin_campo' };
}

// Dónde se puede escribir el resultado de esta acción. null = solo copiar.
export function destinoEscritura(accion, lectura) {
  const campo = lectura && lectura.campo;
  if (!campo || (accion !== 'redactar' && accion !== 'reescribir')) return null;
  if (accion === 'reescribir' && campo.vacio) return null;
  if (campo.conSeleccion) return { modo: 'cursor', etiqueta: 'Reemplazar la selección' };
  if (campo.vacio) return { modo: 'reemplazar', etiqueta: 'Insertar en el campo' };
  return { modo: 'reemplazar', etiqueta: 'Reemplazar el texto del campo' };
}

// Texto para copiar o escribir a partir del resultado.
export function textoResultado(accion, resultado) {
  if (!resultado) return '';
  if (accion === 'resumir') return resultado.bloques.map(b => (b.tipo === 'vineta' ? '• ' : '') + b.texto).join('\n');
  if (accion === 'preguntar') return resultado.respuesta;
  return resultado.texto;
}

// Páginas donde Chrome y Edge no dejan que ninguna extensión lea (y no se intenta).
export function paginaProhibida(url) {
  const u = String(url || '');
  if (!u) return false;
  return /^(chrome|edge|about|chrome-extension|extension|devtools|view-source|brave|opera):/i.test(u) ||
    /^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore|microsoftedge\.microsoft\.com\/addons)/i.test(u);
}

// Mensaje claro cuando executeScript falla.
export function explicarFalloLectura(error) {
  const m = String(error && error.message || error || '');
  if (/Cannot access|cannot be scripted|permission|Missing host permission|activeTab/i.test(m)) return { codigo: 'permiso', mensaje: 'Necesito tu permiso para leer esta página.' };
  if (/No tab|tab was closed|No frame/i.test(m)) return { codigo: 'sin_pestana', mensaje: 'No encuentro la pestaña. Vuelve a la página y prueba otra vez.' };
  return { codigo: 'otro', mensaje: 'No pude leer esta página.' };
}
