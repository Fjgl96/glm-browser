// Bitácora del navegador: el mismo formato de eventos que Yupana para Excel, PowerPoint y Word
// (ts, app, version, sesion, origen, tipo, nivel…), guardada solo en este navegador (chrome.storage.local),
// con un máximo de eventos. La persona la puede exportar como JSONL desde el panel. Nada se envía a ningún lado.
// Nunca guarda la key, el texto de la página, el pedido ni lo que escribe el modelo.

export const CLAVE_LOG = 'yupana.bitacora';
export const MAX_EVENTOS = 1000;
// Lista de campos permitidos por tipo de evento (la misma tabla de AGENTS.md), con el tipo de valor que acepta cada uno:
// texto (recortado), número, sí/no, o lista de textos. Lo que no está en la lista, o no tiene el tipo esperado, no se
// guarda: así una key o un texto de la página no pueden colarse por un campo nuevo o un objeto anidado. Un tipo de
// evento desconocido guarda solo tipo y nivel.
const T = 'texto', N = 'numero', B = 'si_no', L = 'lista';
const COMUNES = { tipo: T, nivel: T };
export const CAMPOS = {
  panel_abierto: { navegador: T, version_navegador: T, plataforma: T, panel: T },
  accion: { accion: T, fuente: T, ok: B, ms: N, caracteres: N, recortado: B, avisos: L, cancelado: B, error: T },
  llamada_modelo: { accion: T, modelo: T, ms: N, status: N, ok: B, intento: N, tokens_entrada: N, tokens_salida: N, fin: T, caracteres_texto: N, avisos: L, regla: T, cancelado: B, error: T },
  reintento_proveedor: { accion: T, intento: N, motivo: T },
  insertar: { accion: T, donde: T, ok: B, ms: N, codigo: T, editado: B },
  config: { proveedor: T, modelo: T, hay_key: B, ok: B, error: T },
  prueba_conexion: { proveedor: T, modelo: T, hay_key: B, ok: B, error: T },
  permiso: { que: T, ok: B },
};
function valor(tipo, v) {
  if (tipo === T) return typeof v === 'string' ? v.slice(0, 300) : undefined;
  if (tipo === N) return typeof v === 'number' && Number.isFinite(v) ? v : undefined;
  if (tipo === B) return typeof v === 'boolean' ? v : undefined;
  if (tipo === L) return Array.isArray(v) ? v.slice(0, 20).filter(x => typeof x === 'string').map(x => x.slice(0, 60)) : undefined;
  return undefined;
}

export function crearBitacora({ almacen, version = '', nivel = 'info', ahora = () => new Date() } = {}) {
  const sesion = Math.random().toString(36).slice(2, 10);
  let cola = Promise.resolve();
  const apagada = nivel === 'off';
  function limpiar(ev) {
    const out = {};
    const permitidos = { ...COMUNES, ...(CAMPOS[ev && ev.tipo] || {}) };
    for (const [k, v] of Object.entries(ev || {})) {
      if (!Object.prototype.hasOwnProperty.call(permitidos, k)) continue;
      const x = valor(permitidos[k], v);
      if (x !== undefined) out[k] = x;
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
