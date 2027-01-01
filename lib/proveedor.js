// Conexión con el proveedor OpenAI-compatible (GLM, DeepSeek, OpenRouter, Ollama…), sin servidor en el medio:
// el panel de la extensión llama directo a <baseUrl>/chat/completions con la key de la persona.
// El reintento ante 429/5xx, las utilidades de URL y los mensajes de error vienen de yupana-core (core/).

import { mensajes, leerRespuesta, notaReintento, reintentable } from './acciones.js';
import { REINTENTABLES, pedirConReintento } from '../core/reintento.js';
import { errorDiagnostico } from '../core/errores.js';
import { urlChat as urlDe, hostDe, esHostLocal, cabeceras as cabecerasCore, mensajeHttp, normalizarFin } from '../core/proveedor.js';

export const SALIDA = 8192;
export const ESPERA_MAX_MS = 180000;
export { REINTENTABLES, pedirConReintento, hostDe };

export const urlChat = cfg => urlDe(cfg.baseUrl);
export const esLocal = url => esHostLocal(hostDe(url));
export const listo = cfg => !!(cfg && cfg.baseUrl && cfg.model && (cfg.apiKey || esLocal(cfg.baseUrl)));

const cabeceras = cfg => cabecerasCore(cfg.apiKey);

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
      }), { esperar: cfg.esperar, signal: senal, alReintentar: x => bit.escribir({ tipo: 'reintento_proveedor', nivel: 'aviso', accion: sol.accion, intento: x.intento, motivo: x.motivo }) });
      status = response.status;
      if (!response.ok) { const e = Error(mensajeHttp(status)); throw e; }
      validar = true;
      const j = await response.json();
      usage = j.usage;
      fin = normalizarFin(j.choices?.[0]?.finish_reason);   // a la bitácora solo van motivos conocidos
      if (fin === 'length') { const e = Error('La respuesta se cortó por el límite de salida.'); e.regla = 'cortada'; throw e; }
      const { resultado, avisos } = leerRespuesta(sol, j.choices?.[0]?.message?.content);
      bit.escribir({ tipo: 'llamada_modelo', modelo: cfg.model, ms: Date.now() - t0, status, ok: true, intento, accion: sol.accion,
        tokens_entrada: usage?.prompt_tokens, tokens_salida: usage?.completion_tokens, fin, caracteres_texto: sol.texto.length,
        avisos: avisos.length ? avisos.map(a => a.tipo) : undefined });
      if (intento === 1 && reintentable(avisos)) { mejor = { resultado, avisos }; nota = notaReintento(null, avisos); continue; }
      return { ok: true, resultado, avisos };
    } catch (error) {
      const cancelado = error?.name === 'AbortError' && senal?.aborted && senal.reason?.name !== 'TimeoutError';
      const regla = validar ? error.regla || 'otra' : undefined;
      const reintenta = validar && intento === 1;
      if (regla === 'cortada') limite = Math.min(limite * 2, 65536);
      bit.escribir({ tipo: 'llamada_modelo', nivel: reintenta || mejor || cancelado ? 'aviso' : 'error', modelo: cfg.model, ms: Date.now() - t0, status, ok: false, intento,
        accion: sol.accion, regla, fin, cancelado: cancelado || undefined,
        error: validar ? 'Respuesta fuera del contrato' : errorDiagnostico(error, { secretos: cfg.apiKey, stack: false, largo: 200 }),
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
