// Conexión con el proveedor OpenAI-compatible (GLM, DeepSeek, OpenRouter, Ollama…), sin servidor en el medio:
// el panel de la extensión llama directo a <baseUrl>/chat/completions con la key de la persona.
// Misma lógica que el servidor de Yupana para Word (reintento ante 429/5xx, segundo intento con nota). Candidato a core/.

import { mensajes, leerRespuesta, notaReintento, reintentable } from './acciones.js';

export const SALIDA = 8192;
export const ESPERA_MAX_MS = 180000;
export const REINTENTABLES = new Set([429, 500, 502, 503, 504]);

// 429 y 5xx, o un fallo de red, se reintentan hasta 2 veces más, esperando lo que pida Retry-After (máximo 20 s)
// o 1 s y luego 3 s. Un 4xx distinto de 429 no se reintenta: no se arregla solo.
export async function pedirConReintento(pedir, { esperar = ms => new Promise(r => setTimeout(r, ms)), intentos = 3, alReintentar } = {}) {
  for (let i = 1; ; i++) {
    let r;
    try { r = await pedir(); }
    catch (error) {
      if (i >= intentos || error?.name === 'AbortError' || error?.name === 'TimeoutError') throw error;
      if (alReintentar) alReintentar({ intento: i, motivo: 'red' });
      await esperar(i === 1 ? 1000 : 3000);
      continue;
    }
    if (!REINTENTABLES.has(r.status) || i >= intentos) return r;
    const pide = Number(r.headers?.get?.('retry-after'));
    if (alReintentar) alReintentar({ intento: i, motivo: 'http ' + r.status });
    await esperar(Number.isFinite(pide) && pide > 0 ? Math.min(pide, 20) * 1000 : i === 1 ? 1000 : 3000);
  }
}

export const urlChat = cfg => String(cfg.baseUrl || '').replace(/\/+$/, '') + '/chat/completions';
export const hostDe = url => { try { return new URL(url).host; } catch { return ''; } };
export const esLocal = url => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(hostDe(url));
export const listo = cfg => !!(cfg && cfg.baseUrl && cfg.model && (cfg.apiKey || esLocal(cfg.baseUrl)));

function cabeceras(cfg) {
  const h = { 'Content-Type': 'application/json' };
  if (cfg.apiKey) h.Authorization = 'Bearer ' + cfg.apiKey;
  return h;
}

function mensajeHttp(status) {
  if (status === 401 || status === 403) return 'El proveedor rechazó la key (HTTP ' + status + '). Revísala en «Modelo».';
  if (status === 404) return 'El proveedor no encontró la URL o el modelo (HTTP 404). Revisa la URL de la API y el nombre del modelo.';
  if (status === 429) return 'El proveedor está limitando las llamadas o tu saldo se acabó (HTTP 429). Espera un momento o revisa tu cuenta.';
  return 'El proveedor respondió con HTTP ' + status + '.';
}

// Pide una acción con dos intentos: el segundo recibe una nota con lo que falló (formato o cifras) y el doble de
// espacio si la respuesta se cortó. Devuelve { ok, resultado, avisos } o { ok: false, error, regla }.
// La bitácora recibe solo metadatos: nunca la key ni el texto de la página.
export async function ejecutarAccion(sol, cfg, fetchImpl, bit = { escribir() {} }, { senal } = {}) {
  let limite = cfg.salida || SALIDA;
  let nota = '';
  let mejor = null;
  for (let intento = 1; intento <= 2; intento++) {
    const t0 = Date.now();
    let status = 0, usage, fin, validar = false;
    try {
      const cuerpo = { model: cfg.model, messages: mensajes(sol, nota), max_tokens: limite };
      if (Number.isFinite(cfg.temperatura)) cuerpo.temperature = cfg.temperatura;
      const response = await pedirConReintento(() => fetchImpl(urlChat(cfg), {
        method: 'POST', signal: senal || AbortSignal.timeout(ESPERA_MAX_MS), headers: cabeceras(cfg), body: JSON.stringify(cuerpo),
      }), { esperar: cfg.esperar, alReintentar: x => bit.escribir({ tipo: 'reintento_proveedor', nivel: 'aviso', accion: sol.accion, intento: x.intento, motivo: x.motivo }) });
      status = response.status;
      if (!response.ok) { const e = Error(mensajeHttp(status)); throw e; }
      validar = true;
      const j = await response.json();
      usage = j.usage;
      fin = j.choices?.[0]?.finish_reason;
      if (fin === 'length') { const e = Error('La respuesta se cortó por el límite de salida.'); e.regla = 'cortada'; throw e; }
      const { resultado, avisos } = leerRespuesta(sol, j.choices?.[0]?.message?.content);
      bit.escribir({ tipo: 'llamada_modelo', modelo: cfg.model, ms: Date.now() - t0, status, ok: true, intento, accion: sol.accion,
        tokens_entrada: usage?.prompt_tokens, tokens_salida: usage?.completion_tokens, fin, caracteres_texto: sol.texto.length,
        avisos: avisos.length ? avisos.map(a => a.tipo) : undefined });
      if (intento === 1 && reintentable(avisos)) { mejor = { resultado, avisos }; nota = notaReintento(null, avisos); continue; }
      return { ok: true, resultado, avisos };
    } catch (error) {
      const cancelado = error?.name === 'AbortError' && senal?.aborted;
      const regla = validar ? error.regla || 'otra' : undefined;
      const reintenta = validar && intento === 1;
      if (regla === 'cortada') limite = Math.min(limite * 2, 65536);
      bit.escribir({ tipo: 'llamada_modelo', nivel: reintenta || mejor || cancelado ? 'aviso' : 'error', modelo: cfg.model, ms: Date.now() - t0, status, ok: false, intento,
        accion: sol.accion, regla, fin, cancelado: cancelado || undefined,
        error: validar ? 'Respuesta fuera del contrato' : String(error.message).slice(0, 200),
        tokens_entrada: usage?.prompt_tokens, tokens_salida: usage?.completion_tokens });
      if (cancelado) return { ok: false, error: 'Cancelado.', regla: 'cancelado' };
      if (reintenta) { nota = notaReintento(error); continue; }
      if (mejor) return { ok: true, ...mejor };
      const detalle = regla === 'cortada' ? 'La respuesta del modelo se cortó por largo. Prueba con menos texto (selecciona una parte).'
        : validar ? 'El modelo no devolvió el formato esperado. Vuelve a intentar o prueba otro modelo.'
        : status ? error.message
        : error?.name === 'TimeoutError' ? 'El proveedor tardó demasiado en responder.'
        : 'No se pudo conectar con el proveedor. Revisa la URL de la API y tu conexión.' + (esLocal(cfg.baseUrl) ? ' Con Ollama, inícialo con OLLAMA_ORIGINS=chrome-extension://* para que acepte a la extensión.' : '');
      return { ok: false, error: detalle, regla };
    }
  }
  return { ok: true, ...mejor };
}

// Pregunta corta para «Probar conexión». No se registra el contenido.
export async function probarConexion(cfg, fetchImpl) {
  try {
    const r = await fetchImpl(urlChat(cfg), {
      method: 'POST', signal: AbortSignal.timeout(30000), headers: cabeceras(cfg),
      body: JSON.stringify({ model: cfg.model, messages: [{ role: 'user', content: 'Responde solo: ok' }], max_tokens: 64 }),
    });
    if (!r.ok) return { ok: false, error: mensajeHttp(r.status) };
    const j = await r.json().catch(() => null);
    if (!j || !Array.isArray(j.choices)) return { ok: false, error: 'La URL respondió, pero no como una API compatible con OpenAI.' };
    return { ok: true, modelo: j.model || cfg.model };
  } catch (error) {
    return { ok: false, error: error?.name === 'TimeoutError' ? 'El proveedor tardó demasiado en responder.' : 'No se pudo conectar con el proveedor. Revisa la URL de la API.' + (esLocal(cfg.baseUrl) ? ' Con Ollama, inícialo con OLLAMA_ORIGINS=chrome-extension://*.' : '') };
  }
}
