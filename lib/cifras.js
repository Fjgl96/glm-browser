// Cifras: cada número se lee como VALOR, con su formato regional y su escala, y se compara por valor.
// «1,2 millones», «1.2 millones» y «1.200.000» son la misma cifra; «2,500» y «25», o «10 %» y «1 %», no.
// Es la misma regla de Yupana para Word (acciones.mjs). tests/test-compartidos.mjs comprueba que den lo mismo
// cuando glm-word está en la carpeta de al lado. Candidato a core/ cuando exista.

const ESCALAS = [
  [/^mil\s+millones\b/i, 1e9], [/^(?:millones|mill[oó]n)\b/i, 1e6], [/^(?:MM|M)(?![\p{L}\d])/u, 1e6],
  [/^(?:miles|mil)\b/i, 1e3], [/^[kK](?![\p{L}\d])/u, 1e3], [/^bn\b/i, 1e9],
];
const NUMERO = /\d+(?:[.,\u00a0]\d+)*/g;

// Valor de una secuencia de dígitos con separadores. Con los dos separadores, el último es el decimal. Con uno solo:
// si se repite o lo siguen exactamente 3 dígitos es de miles (1.200 o 1,200 = 1200); si no, es el decimal (1,25 = 1.25).
export function valorNumero(s) {
  const t = String(s).replace(/\u00a0/g, ' ');
  const seps = t.match(/[.,]/g) || [];
  let entero = t, decimal = '';
  if (seps.length) {
    const ultimo = Math.max(t.lastIndexOf('.'), t.lastIndexOf(','));
    const unico = new Set(seps).size === 1;
    const miles = unico && (seps.length > 1 || /^\d{3}$/.test(t.slice(ultimo + 1)));
    if (!miles) { entero = t.slice(0, ultimo); decimal = t.slice(ultimo + 1); }
  }
  return Number(entero.replace(/\D/g, '') + (decimal ? '.' + decimal.replace(/\D/g, '') : ''));
}

// Lista de cifras del texto: { texto, valor, base }, sin repetir valores.
export function numeros(t) {
  const s = String(t || ''), out = [], vistos = new Set();
  for (const m of s.matchAll(NUMERO)) {
    // «2026 100» son dos cifras: solo el espacio duro (\u00a0) separa miles.
    const crudo = m[0].replace(/[.,\u00a0]+$/, '');
    const resto = s.slice(m.index + crudo.length).replace(/^[\s\u00a0]+/, '');
    const base = valorNumero(crudo);
    let valor = base, texto = crudo;
    for (const [re, factor] of ESCALAS) {
      const e = re.exec(resto);
      if (e) { valor *= factor; texto += ' ' + e[0]; break; }
    }
    if (!Number.isFinite(valor)) continue;
    const clave = Number(valor.toPrecision(12));
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    out.push({ texto, valor: clave, base: Number(base.toPrecision(12)) });
  }
  return out;
}

export function cifras(t) { return numeros(t).map(n => n.texto); }

// Cifras de «origen» cuyo valor no aparece en «destino».
export function faltantes(origen, destino) {
  const hay = new Set(numeros(destino).map(n => n.valor));
  return numeros(origen).filter(n => !hay.has(n.valor)).map(n => n.texto);
}
