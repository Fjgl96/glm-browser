// Configuración del modelo: proveedor, URL, modelo y key. Se guarda en chrome.storage.local (solo en este
// navegador, nunca en la cuenta sincronizada) y nunca se muestra de vuelta en el panel.
// La lista de proveedores es la misma de la pantalla «Conecta tu modelo» de Yupana para Excel.

import { origenProveedor } from '../core/proveedor.js';

export const CLAVE = 'yupana.config';

export const PROVEEDORES = [
  { id: 'zai', nombre: 'Z.ai (GLM)', url: 'https://api.z.ai/api/paas/v4', modelo: 'glm-5.4',
    nota: 'Usa la API general de pago por uso de Z.ai, no el GLM Coding Plan: su política no permite usarlo aquí.' },
  { id: 'deepseek', nombre: 'DeepSeek', url: 'https://api.deepseek.com/v1', modelo: 'deepseek-chat', nota: '' },
  { id: 'openrouter', nombre: 'OpenRouter', url: 'https://openrouter.ai/api/v1', modelo: 'z-ai/glm-4.6', nota: 'Con OpenRouter eliges entre muchos modelos.' },
  { id: 'ollama', nombre: 'Ollama en tu PC', url: 'http://localhost:11434/v1', modelo: 'qwen2.5:14b',
    nota: 'No necesita key. Inicia Ollama con la variable OLLAMA_ORIGINS=chrome-extension://* para que acepte a la extensión.' },
  { id: 'otro', nombre: 'Otro compatible con OpenAI', url: '', modelo: '', nota: 'Cualquier proveedor con /chat/completions. Tu institución puede usar su propio servidor.' },
];

export function proveedorDeUrl(url) {
  const u = String(url || '').replace(/\/+$/, '');
  return PROVEEDORES.find(p => p.url && p.url === u) || (/localhost:11434/.test(u) ? PROVEEDORES[3] : PROVEEDORES[4]);
}

// Normaliza lo que escribe la persona. Lanza un error legible si algo no sirve.
export function validarConfig({ baseUrl, model, apiKey } = {}, anterior = {}) {
  const url = String(baseUrl || '').trim().replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
  let u;
  try { u = new URL(url); } catch { throw Error('La URL de la API no es válida. Debe empezar con https://'); }
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(u.hostname);
  if (u.protocol !== 'https:' && !(local && u.protocol === 'http:')) throw Error('La URL tiene que usar https:// (solo un modelo en tu PC puede usar http://localhost).');
  if (u.username || u.password) throw Error('La URL no puede llevar usuario ni contraseña.');
  const modelo = String(model || '').trim();
  if (!modelo) throw Error('Escribe el nombre del modelo.');
  let key = String(apiKey || '').trim();
  // Campo vacío = mantener la key guardada, pero solo si es para el mismo proveedor.
  // La key guardada se mantiene solo con el mismo proveedor: mismo origen (protocolo, host y puerto), la regla del core.
  if (!key && anterior.apiKey && origenProveedor(anterior.baseUrl) && origenProveedor(anterior.baseUrl) === origenProveedor(u.href)) key = anterior.apiKey;
  if (!key && !local) throw Error('Pega tu API key.');
  if (/\s/.test(key)) throw Error('La key no puede tener espacios.');
  return { baseUrl: url, model: modelo, apiKey: key };
}

// Patrón de permiso para el proveedor (sin puerto: Chrome los ignora en los patrones).
export function patronPermiso(url) {
  const u = new URL(url);
  return u.protocol + '//' + u.hostname + '/*';
}

export async function leerConfig(almacen) {
  const r = await almacen.get(CLAVE);
  const c = r && r[CLAVE];
  return c && typeof c === 'object' ? { baseUrl: c.baseUrl || '', model: c.model || '', apiKey: c.apiKey || '' } : { baseUrl: '', model: '', apiKey: '' };
}
export async function guardarConfig(almacen, cfg) { await almacen.set({ [CLAVE]: { baseUrl: cfg.baseUrl, model: cfg.model, apiKey: cfg.apiKey } }); }
export async function borrarConfig(almacen) { await almacen.remove(CLAVE); }

// Lo que el panel puede mostrar: nunca la key.
export function resumenConfig(cfg) {
  let host = ''; try { host = new URL(cfg.baseUrl).host; } catch { /* sin URL */ }
  return { proveedor: host, modelo: cfg.model || '', hayKey: !!cfg.apiKey, baseUrl: cfg.baseUrl || '' };
}
