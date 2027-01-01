// Bitácora del navegador: el mismo formato de eventos que Yupana para Excel, PowerPoint y Word
// (ts, app, version, sesion, origen, tipo, nivel…), guardada solo en este navegador (chrome.storage.local),
// con un máximo de eventos. La persona la puede exportar como JSONL desde el panel. Nada se envía a ningún lado.
// Nunca guarda la key, el texto de la página, el pedido ni lo que escribe el modelo.

export const CLAVE_LOG = 'yupana.bitacora';
export const MAX_EVENTOS = 1000;
const PROHIBIDOS = new Set(['apiKey', 'key', 'authorization', 'texto', 'pedido', 'contexto', 'contenido', 'respuesta', 'url']);

export function crearBitacora({ almacen, version = '', nivel = 'info', ahora = () => new Date() } = {}) {
  const sesion = Math.random().toString(36).slice(2, 10);
  let cola = Promise.resolve();
  const apagada = nivel === 'off';
  // Solo viajan valores simples (texto, número, sí/no) o listas cortas de textos: un objeto anidado podría traer
  // cualquier cosa. Los nombres que suenan a secreto se descartan aunque no estén en la lista.
  function simple(v) { return typeof v === 'string' ? v.slice(0, 300) : (typeof v === 'number' || typeof v === 'boolean') ? v : undefined; }
  function limpiar(ev) {
    const out = {};
    for (const [k, v] of Object.entries(ev || {})) {
      if (v === undefined || PROHIBIDOS.has(k) || /key|token|secret|password|authori/i.test(k)) continue;
      const valor = Array.isArray(v) ? v.slice(0, 20).map(simple).filter(x => typeof x === 'string') : simple(v);
      if (valor !== undefined) out[k] = valor;
    }
    return out;
  }
  function escribir(ev) {
    if (apagada || !almacen) return;
    const linea = { ts: ahora().toISOString(), app: 'glm-browser', version, sesion, origen: 'panel', nivel: 'info', ...limpiar(ev) };
    cola = cola.then(async () => {
      const r = await almacen.get(CLAVE_LOG);
      const lista = Array.isArray(r && r[CLAVE_LOG]) ? r[CLAVE_LOG] : [];
      lista.push(linea);
      await almacen.set({ [CLAVE_LOG]: lista.slice(-MAX_EVENTOS) });
    }).catch(() => { /* la bitácora nunca rompe el panel */ });
    return cola;
  }
  async function eventos() { await cola; const r = await almacen.get(CLAVE_LOG); return Array.isArray(r && r[CLAVE_LOG]) ? r[CLAVE_LOG] : []; }
  async function jsonl() { return (await eventos()).map(e => JSON.stringify(e)).join('\n') + '\n'; }
  async function vaciar() { await cola; await almacen.remove(CLAVE_LOG); }
  return { sesion, escribir, eventos, jsonl, vaciar, esperar: () => cola };
}
