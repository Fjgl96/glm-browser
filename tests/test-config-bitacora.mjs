import test from 'node:test';
import assert from 'node:assert/strict';
import { validarConfig, patronPermiso, leerConfig, guardarConfig, borrarConfig, resumenConfig, proveedorDeUrl, CLAVE } from '../lib/config.js';
import { crearBitacora, MAX_EVENTOS, CLAVE_LOG } from '../lib/bitacora.js';

// chrome.storage.local falso
function almacen() {
  const d = {};
  return { d, get: async k => (k in d ? { [k]: structuredClone(d[k]) } : {}), set: async o => { for (const [k, v] of Object.entries(o)) d[k] = structuredClone(v); }, remove: async k => { delete d[k]; } };
}

test('valida la configuración y mantiene la key solo para el mismo proveedor', () => {
  assert.throws(() => validarConfig({ baseUrl: 'api.z.ai', model: 'm', apiKey: 'k' }), /no es válida/);
  assert.throws(() => validarConfig({ baseUrl: 'http://api.z.ai/v4', model: 'm', apiKey: 'k' }), /https/);
  assert.throws(() => validarConfig({ baseUrl: 'https://u:p@api.z.ai/v4', model: 'm', apiKey: 'k' }), /usuario/);
  assert.throws(() => validarConfig({ baseUrl: 'https://api.z.ai/v4', model: '', apiKey: 'k' }), /modelo/);
  assert.throws(() => validarConfig({ baseUrl: 'https://api.z.ai/v4', model: 'm', apiKey: '' }), /key/);
  assert.deepEqual(validarConfig({ baseUrl: 'https://api.z.ai/api/paas/v4/chat/completions', model: ' glm-5.4 ', apiKey: ' k ' }), { baseUrl: 'https://api.z.ai/api/paas/v4', model: 'glm-5.4', apiKey: 'k' });
  const anterior = { baseUrl: 'https://api.z.ai/api/paas/v4', model: 'glm-5.4', apiKey: 'vieja' };
  assert.equal(validarConfig({ baseUrl: 'https://api.z.ai/api/paas/v4', model: 'glm-5.5', apiKey: '' }, anterior).apiKey, 'vieja');
  assert.throws(() => validarConfig({ baseUrl: 'https://otro.pe/v1', model: 'x', apiKey: '' }, anterior), /key/, 'la key de un proveedor no viaja a otro');
  assert.equal(validarConfig({ baseUrl: 'http://localhost:11434/v1', model: 'qwen', apiKey: '' }).apiKey, '');
});

test('permiso del proveedor sin puerto, y proveedor conocido por su URL', () => {
  assert.equal(patronPermiso('http://localhost:11434/v1'), 'http://localhost/*');
  assert.equal(patronPermiso('https://api.z.ai/api/paas/v4'), 'https://api.z.ai/*');
  assert.equal(proveedorDeUrl('https://api.deepseek.com/v1/').id, 'deepseek');
  assert.equal(proveedorDeUrl('https://mi-universidad.edu.pe/v1').id, 'otro');
});

test('guarda en storage.local y el resumen nunca trae la key', async () => {
  const a = almacen();
  assert.deepEqual(await leerConfig(a), { baseUrl: '', model: '', apiKey: '' });
  await guardarConfig(a, { baseUrl: 'https://x.pe/v1', model: 'm', apiKey: 'sk-1', extra: 'no' });
  assert.deepEqual(a.d[CLAVE], { baseUrl: 'https://x.pe/v1', model: 'm', apiKey: 'sk-1' });
  const r = resumenConfig(await leerConfig(a));
  assert.deepEqual(r, { proveedor: 'x.pe', modelo: 'm', hayKey: true, baseUrl: 'https://x.pe/v1' });
  assert.ok(!JSON.stringify(r).includes('sk-1'));
  await borrarConfig(a);
  assert.equal(a.d[CLAVE], undefined);
});

test('bitácora: formato común, sin datos sensibles y con tope de eventos', async () => {
  const a = almacen();
  const bit = crearBitacora({ almacen: a, version: '0.1.0', ahora: () => new Date('2027-01-01T12:00:00Z') });
  await bit.escribir({ tipo: 'accion', accion: 'resumir', ok: true, apiKey: 'sk', texto: 'página privada', pedido: 'p', url: 'https://banco.pe' });
  const [e] = await bit.eventos();
  assert.deepEqual(Object.keys(e).sort(), ['accion', 'app', 'nivel', 'ok', 'origen', 'sesion', 'tipo', 'ts', 'version'].sort());
  assert.equal(e.app, 'glm-browser'); assert.equal(e.ts, '2027-01-01T12:00:00.000Z'); assert.equal(e.origen, 'panel');
  for (let i = 0; i < MAX_EVENTOS + 5; i++) bit.escribir({ tipo: 'x', i });
  await bit.esperar();
  assert.equal(a.d[CLAVE_LOG].length, MAX_EVENTOS);
  assert.equal((await bit.jsonl()).trim().split('\n').length, MAX_EVENTOS);
  await bit.vaciar();
  assert.equal((await bit.eventos()).length, 0);
  const off = crearBitacora({ almacen: a, nivel: 'off' }); off.escribir({ tipo: 'x' });
  assert.equal(a.d[CLAVE_LOG], undefined);
});

test('bitácora: descarta objetos anidados y nombres que suenan a secreto', async () => {
  const a = almacen();
  const bit = crearBitacora({ almacen: a, version: '0.1.1' });
  await bit.escribir({ tipo: 'x', detalle: { apiKey: 'sk-oculta' }, access_token: 't', clientSecret: 's', avisos: ['cifras', { k: 1 }], n: 3, ok: false });
  const [e] = await bit.eventos();
  assert.equal(e.detalle, undefined); assert.equal(e.access_token, undefined); assert.equal(e.clientSecret, undefined);
  assert.deepEqual(e.avisos, ['cifras']); assert.equal(e.n, 3); assert.equal(e.ok, false);
  assert.ok(!JSON.stringify(e).includes('sk-oculta'));
});
