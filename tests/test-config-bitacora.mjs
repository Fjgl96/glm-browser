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
  assert.throws(() => validarConfig({ baseUrl: 'https://api.z.ai:8443/api/paas/v4', model: 'x', apiKey: '' }, anterior), /key/, 'otro puerto: otro proveedor');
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

test('bitácora: guarda solo los campos de su tipo de evento, con su tipo de valor; las métricas de tokens sí quedan', async () => {
  const a = almacen();
  const bit = crearBitacora({ almacen: a, version: '0.1.1' });
  await bit.escribir({ tipo: 'llamada_modelo', ok: true, tokens_entrada: 120, tokens_salida: 45, status: 200, avisos: ['cifras', { k: 1 }],
    apiKey: 'sk-oculta', access_token: 't', detalle: { apiKey: 'sk-oculta' }, error: { mensaje: 'sk-oculta' }, campo_nuevo: 'texto de la página' });
  await bit.escribir({ tipo: 'config', proveedor: 'api.z.ai', hay_key: true, modelo: 'glm-5.4' });
  await bit.escribir({ tipo: 'desconocido', clave: 'sk-oculta', n: 1 });
  const [llamada, config, otro] = await bit.eventos();
  assert.equal(llamada.tokens_entrada, 120); assert.equal(llamada.tokens_salida, 45); assert.equal(llamada.status, 200);
  assert.deepEqual(llamada.avisos, ['cifras']);
  for (const k of ['apiKey', 'access_token', 'detalle', 'error', 'campo_nuevo']) assert.equal(llamada[k], undefined, k);
  assert.equal(config.hay_key, true); assert.equal(config.proveedor, 'api.z.ai');
  assert.deepEqual(Object.keys(otro).filter(k => !['ts', 'app', 'version', 'sesion', 'origen'].includes(k)).sort(), ['nivel', 'tipo']);
  assert.ok(!JSON.stringify(await bit.eventos()).includes('sk-oculta'));
});

test('bitácora: cada tipo de evento que escribe la extensión está en la lista de campos', async () => {
  const fs = await import('node:fs');
  const { CAMPOS } = await import('../lib/bitacora.js');
  const codigo = ['panel.js', 'lib/proveedor.js'].map(f => fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8')).join('\n');
  const tipos = [...codigo.matchAll(/escribir\(\{ tipo: '([a-z_]+)'/g)].map(m => m[1]);
  assert.ok(tipos.length >= 8);
  for (const t of tipos) assert.ok(CAMPOS[t], `falta ${t} en CAMPOS`);
});

test('bitácora: cada campo que la extensión escribe en cada evento está en su lista (contrato por evento)', async () => {
  const fs = await import('node:fs');
  const { CAMPOS } = await import('../lib/bitacora.js');
  const comunes = ['tipo', 'nivel'];
  let revisados = 0;
  for (const f of ['panel.js', 'lib/proveedor.js']) {
    const codigo = fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8');
    for (const m of codigo.matchAll(/escribir\(\{/g)) {
      // El objeto literal completo, contando llaves y saltando textos entre comillas.
      let i = m.index + m[0].length, prof = 1, cuerpo = '', comilla = '';
      for (; i < codigo.length && prof > 0; i++) {
        const c = codigo[i];
        if (comilla) { if (c === comilla && codigo[i - 1] !== '\\') comilla = ''; cuerpo += ' '; continue; }
        if (c === "'" || c === '"' || c === '`') { comilla = c; cuerpo += ' '; continue; }
        if (c === '{' || c === '(' || c === '[') prof++;
        if (c === '}' || c === ')' || c === ']') prof--;
        cuerpo += prof === 1 ? c : ' ';
      }
      const tipo = (codigo.slice(m.index, i).match(/tipo: '([a-z_]+)'/) || [])[1];
      if (!tipo) continue;
      const claves = [...cuerpo.matchAll(/(?:^|,)\s*([a-z_]+)\s*(?=:|,|$)/g)].map(x => x[1]);
      for (const k of claves) assert.ok(comunes.includes(k) || Object.prototype.hasOwnProperty.call(CAMPOS[tipo], k), `${f}: el evento ${tipo} escribe «${k}», que no está en su lista`);
      revisados++;
    }
  }
  assert.ok(revisados >= 10, 'revisó los eventos: ' + revisados);
});
