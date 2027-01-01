// Panel lateral de Yupana para el navegador. Dibuja la interfaz y conecta las piezas de lib/:
// leer la página (solo al hacer clic) → pedir al modelo → mostrar el borrador → escribir solo con otro clic.
import { MAX_TEXTO, leerSolicitud } from './lib/acciones.js';
import { ejecutarAccion, probarConexion, listo, ESPERA_MAX_MS } from './lib/proveedor.js';
import { PROVEEDORES, proveedorDeUrl, validarConfig, patronPermiso, leerConfig, guardarConfig, borrarConfig, resumenConfig } from './lib/config.js';
import { crearBitacora } from './lib/bitacora.js';
import { armarSolicitud, destinoEscritura, textoResultado, paginaProhibida, explicarFalloLectura } from './lib/flujo.js';
import { leerPagina, escribirEnCampo, irACita } from './lib/pagina.js';

const VERSION = chrome.runtime.getManifest().version;
const almacen = chrome.storage.local;
const bit = crearBitacora({ almacen, version: VERSION });
const $ = id => document.getElementById(id);
const tabFijo = Number(new URLSearchParams(location.search).get('tab')) || null;

const TEXTOS = {
  resumir: { ayuda: 'Resume la página abierta. Si seleccionas un texto antes, resume solo esa parte.', etiqueta: 'Indicaciones (opcional)', placeholder: 'Por ejemplo: enfócate en las cifras y los plazos', boton: 'Resumir la página', pedido: true, tono: false, formato: true, pagina: false },
  preguntar: { ayuda: 'Pregunta algo sobre la página. La respuesta trae citas que puedes ubicar en la página.', etiqueta: 'Pregunta', placeholder: '¿Cuál es el plazo para postular?', boton: 'Preguntar', pedido: true, tono: false, formato: false, pagina: false },
  redactar: { ayuda: 'Haz clic en el campo o el correo donde vas a escribir y luego aquí. Yupana prepara un borrador y nada se escribe en la página hasta que hagas clic.', etiqueta: 'Qué quieres escribir', placeholder: 'Responde agradeciendo y propone reunirnos el jueves', boton: 'Redactar borrador', pedido: true, tono: true, formato: false, pagina: true },
  reescribir: { ayuda: 'Haz clic en el campo, o selecciona el texto, que quieres cambiar y luego aquí. Se conservan las cifras.', etiqueta: 'Indicaciones (opcional)', placeholder: 'Por ejemplo: más corto', boton: 'Reescribir', pedido: true, tono: true, formato: false, pagina: false },
};

const estado = { accion: 'resumir', cfg: { baseUrl: '', model: '', apiKey: '' }, lectura: null, resultado: null, destino: null, control: null, ocupado: false };

// ---------- Estado general ----------
function status(texto, clase = '') { const s = $('status'); s.textContent = texto; s.className = clase; }
function pintarEstado() {
  const r = resumenConfig(estado.cfg), e = $('estado');
  if (listo(estado.cfg)) { e.textContent = r.modelo + ' · ' + r.proveedor; e.className = 'estado ok'; }
  else { e.textContent = 'Conecta tu modelo para empezar'; e.className = 'estado mal'; }
}

// ---------- Pestañas de acción ----------
function elegirAccion(accion) {
  estado.accion = accion;
  for (const b of document.querySelectorAll('.pestanas button')) b.setAttribute('aria-selected', String(b.dataset.accion === accion));
  const t = TEXTOS[accion];
  $('ayuda').textContent = t.ayuda;
  $('etqPedido').textContent = t.etiqueta;
  $('pedido').placeholder = t.placeholder;
  $('grupoPedido').hidden = !t.pedido;
  $('grupoTono').hidden = !t.tono;
  $('grupoFormato').hidden = !t.formato;
  $('grupoUsarPagina').hidden = !t.pagina;
  $('btnEjecutar').textContent = t.boton;
}

// ---------- Leer la pestaña ----------
async function pestanaActual() {
  if (tabFijo) return chrome.tabs.get(tabFijo);
  const [t] = await chrome.tabs.query({ active: true, currentWindow: true });
  return t;
}
async function leer(tab) {
  const [r] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: leerPagina, args: [MAX_TEXTO] });
  if (!r || !r.result) throw Error('No frame');
  return { ...r.result, tabId: tab.id };
}

function describirLectura(l, sol) {
  const partes = [];
  const n = (sol.texto.length + (sol.contexto || '').length).toLocaleString('es-PE');
  const fuentes = { pagina: 'la página', seleccion: 'el texto seleccionado', campo: 'el campo activo', seleccion_campo: 'la selección del campo', sin_campo: 'la página' };
  partes.push('Leí ' + fuentes[sol.fuente] + ' (' + n + ' caracteres)' + (l.recortado && sol.fuente === 'pagina' ? ', solo la primera parte porque la página es muy larga' : '') + '.');
  if (l.campo && (sol.accion === 'redactar' || sol.accion === 'reescribir')) partes.push('Campo: ' + (l.campo.etiqueta || l.campo.tipo) + (l.campo.vacio ? ' (vacío).' : '.'));
  return partes.join(' ');
}

// ---------- Ejecutar una acción ----------
async function ejecutar(ev) {
  ev.preventDefault();
  if (estado.ocupado) return;
  limpiarResultado();
  $('permiso').hidden = true;
  if (!listo(estado.cfg)) { abrirConfig(); status('Primero conecta tu modelo.', 'mal'); return; }
  const accion = estado.accion;
  const t0 = Date.now();
  let tab;
  try { tab = await pestanaActual(); } catch { tab = null; }
  if (!tab) { status('No encuentro la pestaña. Vuelve a la página y prueba otra vez.', 'mal'); return; }
  if (paginaProhibida(tab.url)) { status('El navegador no deja que las extensiones lean esta página.', 'mal'); return; }

  ocupado(true);
  status('Leyendo la página…', 'trabajando');
  let lectura;
  try { lectura = await leer(tab); }
  catch (error) {
    ocupado(false);
    const f = explicarFalloLectura(error);
    if (f.codigo === 'permiso') { status(''); $('permiso').hidden = false; }
    else status(f.mensaje, 'mal');
    bit.escribir({ tipo: 'accion', nivel: 'aviso', accion, ok: false, error: 'lectura: ' + f.codigo });
    return;
  }
  estado.lectura = lectura;

  const bruto = armarSolicitud(accion, lectura, { pedido: $('pedido').value, tono: $('tono').value, formato: $('formato').value, usarPagina: $('usarPagina').checked });
  const fuente = bruto.fuente;
  let sol;
  try { sol = leerSolicitud(bruto); }
  catch (error) {
    ocupado(false);
    const extra = lectura.motivo === 'protegido' ? ' El cursor está en un campo de contraseña o de pago: Yupana no lo lee.' : lectura.marco ? ' El editor de esta página está dentro de un marco que Yupana todavía no lee.' : '';
    status(error.message + extra, 'mal');
    return;
  }
  $('lectura').textContent = describirLectura(lectura, { ...sol, fuente });

  const permisoProveedor = await chrome.permissions.contains({ origins: [patronPermiso(estado.cfg.baseUrl)] }).catch(() => false);
  if (!permisoProveedor) { ocupado(false); status('Falta el permiso para conectarte con tu proveedor: abre «Modelo» y vuelve a guardar.', 'mal'); abrirConfig(); return; }

  status('Pensando con ' + estado.cfg.model + '…', 'trabajando');
  estado.control = new AbortController();
  const senal = AbortSignal.any ? AbortSignal.any([estado.control.signal, AbortSignal.timeout(ESPERA_MAX_MS)]) : estado.control.signal;
  const r = await ejecutarAccion(sol, estado.cfg, globalThis.fetch.bind(globalThis), bit, { senal });
  estado.control = null;
  ocupado(false);
  bit.escribir({ tipo: 'accion', accion, fuente, ok: r.ok, ms: Date.now() - t0, caracteres: sol.texto.length, recortado: sol.recortado || undefined,
    avisos: r.ok && r.avisos.length ? r.avisos.map(a => a.tipo) : undefined, cancelado: r.regla === 'cancelado' || undefined, error: r.ok ? undefined : r.error });
  if (!r.ok) { status(r.error, r.regla === 'cancelado' ? '' : 'mal'); return; }
  status('');
  mostrarResultado(accion, r.resultado, r.avisos, lectura);
}

function ocupado(si) {
  estado.ocupado = si;
  $('btnEjecutar').disabled = si;
  $('btnCancelar').hidden = !si;
}

// ---------- Resultado ----------
function limpiarResultado() {
  estado.resultado = null; estado.destino = null;
  $('resultado').hidden = true; $('salida').replaceChildren(); $('avisos').replaceChildren(); $('lectura').textContent = '';
  $('borrador').hidden = true; $('notaBorrador').hidden = true; $('btnEscribir').hidden = true;
}

function mostrarResultado(accion, resultado, avisos, lectura) {
  estado.resultado = { accion, resultado };
  const caja = $('avisos');
  for (const a of avisos) {
    const d = document.createElement('p');
    d.className = 'aviso';
    d.textContent = a.mensaje + (a.cifras ? ' (' + a.cifras.join(', ') + ')' : '');
    caja.append(d);
  }
  const salida = $('salida');
  if (accion === 'resumir') {
    let lista = null;
    for (const b of resultado.bloques) {
      if (b.tipo === 'vineta') {
        if (!lista) { lista = document.createElement('ul'); salida.append(lista); }
        const li = document.createElement('li'); li.textContent = b.texto; lista.append(li);
      } else { lista = null; const p = document.createElement('p'); p.textContent = b.texto; salida.append(p); }
    }
  } else if (accion === 'preguntar') {
    const p = document.createElement('p'); p.textContent = resultado.respuesta; salida.append(p);
    for (const c of resultado.citas) {
      const d = document.createElement('div'); d.className = 'cita';
      const q = document.createElement('div'); q.textContent = '«' + c + '»';
      const b = document.createElement('button'); b.type = 'button'; b.className = 'secundario mini'; b.textContent = 'Ir a la cita';
      b.addEventListener('click', () => irA(c, lectura.tabId));
      d.append(q, b); salida.append(d);
    }
  } else {
    $('borrador').value = resultado.texto;
    $('borrador').hidden = false;
    $('notaBorrador').hidden = false;
    estado.destino = destinoEscritura(accion, lectura);
    if (estado.destino) { $('btnEscribir').textContent = estado.destino.etiqueta; $('btnEscribir').hidden = false; }
    else if (accion === 'redactar') {
      const d = document.createElement('p'); d.className = 'aviso';
      d.textContent = 'No había un campo activo, así que el borrador queda para copiar. Para insertarlo, haz clic en el campo de la página y vuelve a redactar.';
      caja.append(d);
    }
  }
  $('resultado').hidden = false;
}

async function irA(cita, tabId) {
  try {
    const [r] = await chrome.scripting.executeScript({ target: { tabId }, func: irACita, args: [cita] });
    if (!r || !r.result || !r.result.ok) status('No encontré esa cita en la página (puede estar en una parte que no está a la vista).', 'mal');
  } catch { status('No pude ir a la cita: vuelve a leer la página.', 'mal'); }
}

async function escribir() {
  if (!estado.destino || !estado.lectura || !estado.resultado) return;
  const texto = $('borrador').value;
  const t0 = Date.now();
  $('btnEscribir').disabled = true;
  let r;
  try {
    const [x] = await chrome.scripting.executeScript({ target: { tabId: estado.lectura.tabId }, func: escribirEnCampo, args: [texto, estado.destino.modo] });
    r = x && x.result ? x.result : { ok: false, codigo: 'sin_resultado', error: 'No pude escribir en la página.' };
  } catch { r = { ok: false, codigo: 'sin_pestana', error: 'No pude escribir: la página cambió. Vuelve a leerla.' }; }
  $('btnEscribir').disabled = false;
  bit.escribir({ tipo: 'insertar', accion: estado.resultado.accion, donde: estado.destino.modo, ok: r.ok, ms: Date.now() - t0, codigo: r.codigo, editado: texto !== estado.resultado.resultado.texto || undefined });
  if (!r.ok) { status(r.error, 'mal'); return; }
  $('btnEscribir').hidden = true;
  status('Listo, lo escribí en el campo. Si no te gusta, Ctrl+Z en la página lo deshace.', 'ok');
}

async function copiar() {
  if (!estado.resultado) return;
  const { accion, resultado } = estado.resultado;
  const t = accion === 'redactar' || accion === 'reescribir' ? $('borrador').value : textoResultado(accion, resultado);
  try { await navigator.clipboard.writeText(t); status('Copiado.', 'ok'); } catch { status('No pude copiar. Selecciona el texto y usa Ctrl+C.', 'mal'); }
}

// ---------- Configuración del modelo ----------
function abrirConfig() { $('config').hidden = false; $('btnModelo').setAttribute('aria-expanded', 'true'); llenarConfig(); }
function cerrarConfig() { $('config').hidden = true; $('btnModelo').setAttribute('aria-expanded', 'false'); }
function resultadoCf(texto, clase = '') { const r = $('cfResultado'); r.textContent = texto; r.className = 'resultado-cf ' + clase; }
function aplicarProveedor(id, rellenar) {
  const p = PROVEEDORES.find(x => x.id === id) || PROVEEDORES[4];
  $('cfNota').textContent = p.nota; $('cfNota').hidden = !p.nota;
  if (rellenar) { $('cfUrl').value = p.url; $('cfModelo').value = p.modelo; }
  placeholderKey();
}
function placeholderKey() {
  let host = ''; try { host = new URL($('cfUrl').value.trim()).host; } catch { /* incompleta */ }
  const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host);
  const r = resumenConfig(estado.cfg);
  $('cfKey').placeholder = local ? 'No hace falta para un modelo en tu PC' : r.hayKey && host === r.proveedor ? 'Ya hay una key guardada; déjalo vacío para mantenerla' : 'Pega aquí tu API key';
}
function llenarConfig() {
  const p = estado.cfg.baseUrl ? proveedorDeUrl(estado.cfg.baseUrl) : PROVEEDORES[0];
  $('cfProveedor').value = p.id;
  aplicarProveedor(p.id, !estado.cfg.baseUrl);
  if (estado.cfg.baseUrl) { $('cfUrl').value = estado.cfg.baseUrl; $('cfModelo').value = estado.cfg.model; }
  $('cfKey').value = '';
  placeholderKey();
  resultadoCf('');
}
function leerFormularioCf() { return validarConfig({ baseUrl: $('cfUrl').value, model: $('cfModelo').value, apiKey: $('cfKey').value }, estado.cfg); }

// chrome.permissions.request tiene que ser lo primero que espera el clic, para que el navegador lo vea como gesto.
async function guardarCf(ev) {
  ev.preventDefault();
  let nueva;
  try { nueva = leerFormularioCf(); } catch (e) { resultadoCf(e.message, 'mal'); return; }
  let concedido = false;
  try { concedido = await chrome.permissions.request({ origins: [patronPermiso(nueva.baseUrl)] }); } catch { concedido = false; }
  if (!concedido) { resultadoCf('Sin ese permiso Yupana no puede conectarse con tu proveedor.', 'mal'); return; }
  await guardarConfig(almacen, nueva);
  estado.cfg = nueva;
  $('cfKey').value = '';
  pintarEstado(); placeholderKey();
  resultadoCf('Guardado. Ya puedes usar Yupana.', 'ok');
  bit.escribir({ tipo: 'config', proveedor: resumenConfig(nueva).proveedor, modelo: nueva.model, hay_key: !!nueva.apiKey });
}
async function probarCf() {
  let nueva;
  try { nueva = leerFormularioCf(); } catch (e) { resultadoCf(e.message, 'mal'); return; }
  let concedido = false;
  try { concedido = await chrome.permissions.request({ origins: [patronPermiso(nueva.baseUrl)] }); } catch { concedido = false; }
  if (!concedido) { resultadoCf('Sin ese permiso Yupana no puede conectarse con tu proveedor.', 'mal'); return; }
  $('cfProbar').disabled = true;
  resultadoCf('Probando con una pregunta corta…');
  const r = await probarConexion(nueva, globalThis.fetch.bind(globalThis));
  $('cfProbar').disabled = false;
  resultadoCf(r.ok ? 'Conexión correcta con ' + r.modelo + '. Falta guardar.' : r.error, r.ok ? 'ok' : 'mal');
  bit.escribir({ tipo: 'prueba_conexion', nivel: r.ok ? 'info' : 'aviso', proveedor: resumenConfig(nueva).proveedor, modelo: nueva.model, ok: r.ok, error: r.ok ? undefined : r.error });
}
async function borrarCf() {
  await borrarConfig(almacen);
  estado.cfg = { baseUrl: '', model: '', apiKey: '' };
  pintarEstado(); llenarConfig();
  resultadoCf('Borré la configuración de este navegador.', 'ok');
}

// ---------- Bitácora ----------
async function exportar() {
  const blob = new Blob([await bit.jsonl()], { type: 'application/x-ndjson' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'glm-browser-' + new Date().toISOString().slice(0, 10) + '.jsonl';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function vaciar() { await bit.vaciar(); status('Vacié la bitácora.', 'ok'); }

// ---------- Permiso de lectura ----------
async function permitirTodas() {
  let ok = false;
  try { ok = await chrome.permissions.request({ origins: ['<all_urls>'] }); } catch { ok = false; }
  if (ok) { $('permiso').hidden = true; status('Listo. Vuelve a hacer clic en la acción.', 'ok'); }
  bit.escribir({ tipo: 'permiso', que: 'todas_las_paginas', ok });
}

// ---------- Inicio ----------
function iniciar() {
  $('cfProveedor').replaceChildren(...PROVEEDORES.map(p => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.nombre; return o; }));
  for (const b of document.querySelectorAll('.pestanas button')) b.addEventListener('click', () => { elegirAccion(b.dataset.accion); limpiarResultado(); status(''); });
  $('form').addEventListener('submit', ejecutar);
  $('btnCancelar').addEventListener('click', () => { if (estado.control) estado.control.abort(); });
  $('btnEscribir').addEventListener('click', escribir);
  $('btnCopiar').addEventListener('click', copiar);
  $('btnDescartar').addEventListener('click', () => { limpiarResultado(); status(''); });
  $('btnModelo').addEventListener('click', () => ($('config').hidden ? abrirConfig() : cerrarConfig()));
  $('cfCerrar').addEventListener('click', cerrarConfig);
  $('cfProveedor').addEventListener('change', e => aplicarProveedor(e.target.value, true));
  $('cfUrl').addEventListener('input', placeholderKey);
  $('cfForm').addEventListener('submit', guardarCf);
  $('cfProbar').addEventListener('click', probarCf);
  $('cfBorrar').addEventListener('click', borrarCf);
  $('btnPermisoTodas').addEventListener('click', permitirTodas);
  $('btnExportar').addEventListener('click', exportar);
  $('btnVaciar').addEventListener('click', vaciar);
  chrome.runtime.onMessage.addListener(m => { if (m && m.tipo === 'pagina_activa') { $('permiso').hidden = true; status(''); } });
  elegirAccion('resumir');
  leerConfig(almacen).then(cfg => {
    estado.cfg = cfg;
    pintarEstado();
    if (!listo(cfg)) abrirConfig();
  });
  const ua = navigator.userAgentData;
  const marca = ua && ua.brands ? (ua.brands.find(b => /Edge|Chrome|Opera|Brave/.test(b.brand)) || {}) : {};
  bit.escribir({ tipo: 'panel_abierto', navegador: marca.brand || '', version_navegador: marca.version || '', plataforma: ua ? ua.platform : '', panel: tabFijo ? 'ventana' : 'lateral' });
}

iniciar();
