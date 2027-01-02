import test from 'node:test';
import assert from 'node:assert/strict';
import { pedirConReintento, ejecutarAccion, probarConexion, listo, urlChat } from '../lib/proveedor.js';
import { leerSolicitud } from '../lib/acciones.js';

const cfg = { baseUrl: 'https://api.ejemplo.pe/v1/', model: 'glm-5.4', apiKey: 'sk-secreta-123', esperar: async () => {} };
const resp = (status, j, headers = {}) => ({ status, ok: status >= 200 && status < 300, headers: { get: k => headers[k.toLowerCase()] }, json: async () => j });
const chat = (content, extra = {}) => resp(200, { choices: [{ message: { content }, finish_reason: extra.fin || 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 5 } });
const bitacora = () => { const ev = []; return { ev, escribir: e => ev.push(e) }; };

test('la URL y la key van solo al proveedor configurado', async () => {
  const llamadas = [];
  const f = async (url, op) => { llamadas.push({ url, op }); return chat('{"texto":"Hola"}'); };
  const sol = leerSolicitud({ accion: 'redactar', pedido: 'Saluda' });
  const b = bitacora();
  const r = await ejecutarAccion(sol, cfg, f, b);
  assert.equal(r.ok, true);
  assert.equal(llamadas.length, 1);
  assert.equal(llamadas[0].url, 'https://api.ejemplo.pe/v1/chat/completions');
  assert.equal(llamadas[0].op.headers.Authorization, 'Bearer sk-secreta-123');
  assert.ok(!JSON.stringify(b.ev).includes('sk-secreta'), 'la key no va a la bitácora');
  assert.ok(!JSON.stringify(b.ev).includes('Saluda'), 'el pedido no va a la bitácora');
});

test('reintenta ante 429 y 5xx respetando Retry-After, y no ante 401', async () => {
  const esperas = [];
  let n = 0;
  const r = await pedirConReintento(async () => (++n < 3 ? resp(n === 1 ? 429 : 503, {}, { 'retry-after': '2' }) : resp(200, {})), { esperar: async ms => esperas.push(ms) });
  assert.equal(r.status, 200); assert.deepEqual(esperas, [2000, 2000]);
  n = 0;
  const r401 = await pedirConReintento(async () => { n++; return resp(401, {}); }, { esperar: async () => {} });
  assert.equal(r401.status, 401); assert.equal(n, 1);
});

test('segundo intento con nota cuando el JSON no cumple; si vuelve a fallar, error claro', async () => {
  const cuerpos = [];
  const f = async (_u, op) => { cuerpos.push(JSON.parse(op.body)); return chat('sin json'); };
  const r = await ejecutarAccion(leerSolicitud({ accion: 'resumir', texto: 'Página' }), cfg, f, bitacora());
  assert.equal(r.ok, false); assert.match(r.error, /formato esperado/);
  assert.equal(cuerpos.length, 2); assert.match(cuerpos[1].messages[0].content, /Corrección del intento anterior/);
});

test('respuesta cortada: reintenta con el doble de salida', async () => {
  const limites = [];
  let n = 0;
  const f = async (_u, op) => { limites.push(JSON.parse(op.body).max_tokens); return ++n === 1 ? chat('{"texto":"a', { fin: 'length' }) : chat('{"texto":"listo"}'); };
  const r = await ejecutarAccion(leerSolicitud({ accion: 'reescribir', texto: 'hola' }), { ...cfg, salida: 4096 }, f, bitacora());
  assert.equal(r.ok, true); assert.deepEqual(limites, [4096, 8192]);
});

test('con cifras inventadas reintenta una vez y, si el segundo es peor, entrega el primero con su aviso', async () => {
  let n = 0;
  const f = async () => (++n === 1 ? chat('{"texto":"Costo 2,500 y 7 %"}') : chat('no json'));
  const r = await ejecutarAccion(leerSolicitud({ accion: 'reescribir', texto: 'Costo 2,500' }), cfg, f, bitacora());
  assert.equal(n, 2); assert.equal(r.ok, true); assert.equal(r.resultado.texto, 'Costo 2,500 y 7 %');
  assert.deepEqual(r.avisos.map(a => a.tipo), ['cifras_nuevas']);
});

test('mensajes legibles para key rechazada, red caída y cancelación', async () => {
  const s = leerSolicitud({ accion: 'resumir', texto: 'x' });
  assert.match((await ejecutarAccion(s, cfg, async () => resp(401, {}), bitacora())).error, /rechazó la key/);
  const red = await ejecutarAccion(s, cfg, async () => { throw TypeError('Failed to fetch'); }, bitacora());
  assert.match(red.error, /No se pudo conectar/);
  const local = await ejecutarAccion(s, { ...cfg, baseUrl: 'http://localhost:11434/v1' }, async () => { throw TypeError('x'); }, bitacora());
  assert.match(local.error, /OLLAMA_ORIGINS/);
  const ctrl = new AbortController(); ctrl.abort();
  const cancelado = await ejecutarAccion(s, cfg, async () => { throw new DOMException('abortado', 'AbortError'); }, bitacora(), { senal: ctrl.signal });
  assert.equal(cancelado.regla, 'cancelado');
});

test('probar conexión y «listo»', async () => {
  assert.equal((await probarConexion(cfg, async () => resp(200, { choices: [{}], model: 'glm-5.4' }))).ok, true);
  assert.match((await probarConexion(cfg, async () => resp(200, { hola: 1 }))).error, /compatible con OpenAI/);
  assert.equal(listo({ baseUrl: 'http://localhost:11434/v1', model: 'q', apiKey: '' }), true, 'un modelo local no necesita key');
  assert.equal(listo({ baseUrl: 'https://x.pe/v1', model: 'q', apiKey: '' }), false);
  assert.equal(urlChat({ baseUrl: 'https://x.pe/v1///' }), 'https://x.pe/v1/chat/completions');
});

test('Detener durante la espera de un reintento corta en el acto, sin otro intento', async () => {
  const s = leerSolicitud({ accion: 'resumir', texto: 'x' });
  const ctrl = new AbortController();
  let n = 0;
  const f = async () => { n++; return resp(503, {}); };
  // La espera real (dormir del core) escucha la señal: se usa esa, y se cancela a los 20 ms.
  const sinEsperaFalsa = { ...cfg, esperar: undefined };
  setTimeout(() => ctrl.abort(), 20);
  const t0 = Date.now();
  const r = await ejecutarAccion(s, sinEsperaFalsa, f, bitacora(), { senal: ctrl.signal });
  assert.equal(r.regla, 'cancelado');
  assert.equal(n, 1, 'no hizo otro intento');
  assert.ok(Date.now() - t0 < 1500, 'no esperó los segundos del reintento');
});

test('un fallo de red que repite la key no la deja en la bitácora', async () => {
  const s = leerSolicitud({ accion: 'resumir', texto: 'x' });
  const b = bitacora();
  await ejecutarAccion(s, cfg, async () => { throw TypeError('Failed to fetch Bearer sk-secreta-123'); }, b);
  const todo = JSON.stringify(b.ev);
  assert.ok(todo.includes('Failed to fetch'));
  assert.ok(!todo.includes('sk-secreta-123'), todo);
});

test('un tiempo agotado durante la espera de un reintento dice que el proveedor tardó, no que se canceló ni que no hay conexión', async () => {
  const s = leerSolicitud({ accion: 'resumir', texto: 'x' });
  let n = 0;
  const r = await ejecutarAccion(s, { ...cfg, esperar: undefined }, async () => { n++; return resp(503, {}); }, bitacora(), { senal: AbortSignal.timeout(30) });
  assert.equal(n, 1);
  assert.notEqual(r.regla, 'cancelado');
  assert.match(r.error, /tardó demasiado/);
});

test('un finish_reason inventado por el proveedor se guarda como «otro»', async () => {
  const s = leerSolicitud({ accion: 'redactar', pedido: 'Saluda' });
  const b = bitacora();
  const r = await ejecutarAccion(s, cfg, async () => resp(200, { choices: [{ message: { content: '{"texto":"Hola"}' }, finish_reason: 'marcador-confidencial-fin' }] }), b);
  assert.equal(r.ok, true);
  assert.ok(!JSON.stringify(b.ev).includes('marcador-confidencial-fin'));
  assert.equal(b.ev.find(e => e.tipo === 'llamada_modelo').fin, 'otro');
});
